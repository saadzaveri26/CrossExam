import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, HelpCircle, List, RotateCcw } from 'lucide-react';
import { SimulatedTag } from '../components/SimulatedTag';
import { useWorkspace } from '../store/useWorkspace';
import { CityScene } from './city/CityScene';
import { buildCityLayout, type CityBuilding } from './city/layout';

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

class CityErrorBoundary extends Component<
  { children: ReactNode; onBackToGraph: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center p-6">
          <div className="max-w-sm rounded-xl border border-[#e5645c] bg-[#171d25] p-5 text-center text-sm text-[#e7e2d6]">
            <p className="font-medium">3D City view encountered a rendering error.</p>
            <p className="mt-1 text-xs text-[#8b93a0]">
              Your research graph is safe. Switch back to Graph or List view.
            </p>
            <button
              type="button"
              onClick={this.props.onBackToGraph}
              className="mt-3 rounded-lg bg-[#e8a33d] px-3 py-1.5 text-xs font-semibold text-[#111]"
            >
              Back to Graph view
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function CityView() {
  const nodes = useWorkspace((s) => s.nodes);
  const edges = useWorkspace((s) => s.edges);
  const timelineCutoff = useWorkspace((s) => s.timelineCutoff);
  const selectedNodeId = useWorkspace((s) => s.selectedNodeId);
  const theme = useWorkspace((s) => s.theme);
  const selectNode = useWorkspace((s) => s.selectNode);
  const setViewMode = useWorkspace((s) => s.setViewMode);

  const [hovered, setHovered] = useState<CityBuilding | null>(null);
  const [showLegend, setShowLegend] = useState(true);
  const [resetTick, setResetTick] = useState(0);
  const [pulsingIds, setPulsingIds] = useState<Set<string>>(new Set());
  const prevEdgeIdsRef = useRef<Set<string>>(new Set());

  const webglOk = useMemo(() => detectWebGL(), []);
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const visibleNodes = useMemo(
    () => (timelineCutoff === null ? nodes : nodes.filter((n) => n.created <= timelineCutoff)),
    [nodes, timelineCutoff],
  );

  const layout = useMemo(() => buildCityLayout(visibleNodes, edges), [edges, visibleNodes]);
  const claimBuildings = useMemo(
    () => layout.buildings.filter((b) => b.node.type === 'claim'),
    [layout.buildings],
  );

  // Brief pulse when new supports/contradicts edges arrive (non-looping)
  useEffect(() => {
    const newTargets = new Set<string>();
    const currentIds = new Set<string>();
    for (const e of edges) {
      currentIds.add(e.id);
      if (
        prevEdgeIdsRef.current.size > 0 &&
        !prevEdgeIdsRef.current.has(e.id) &&
        (e.relation === 'supports' || e.relation === 'contradicts')
      ) {
        newTargets.add(e.target);
      }
    }
    prevEdgeIdsRef.current = currentIds;
    if (newTargets.size === 0 || reducedMotion) return;
    setPulsingIds(newTargets);
    const t = window.setTimeout(() => setPulsingIds(new Set()), 900);
    return () => window.clearTimeout(t);
  }, [edges, reducedMotion]);

  if (!webglOk) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm rounded-xl border border-[#2a323d] bg-[#171d25] p-5 text-center text-sm text-[#e7e2d6]">
          <p className="font-medium">WebGL is unavailable on this device</p>
          <p className="mt-1 text-xs text-[#8b93a0]">
            The 3D Research City requires WebGL. You can use Graph, Topic, or List view instead.
          </p>
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className="mt-3 rounded-lg bg-[#e8a33d] px-3 py-1.5 text-xs font-semibold text-[#111]"
          >
            Back to Graph view
          </button>
        </div>
      </div>
    );
  }

  if (layout.buildings.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm rounded-xl border border-[#2a323d] bg-[#171d25] p-5 text-center text-sm text-[#e7e2d6]">
          <p className="font-medium">Empty Research City</p>
          <p className="mt-1 text-xs text-[#8b93a0]">
            Load demo papers or add nodes in the sidebar to populate districts and buildings.
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              className="rounded-lg bg-[#e8a33d] px-3 py-1.5 text-xs font-semibold text-[#111]"
            >
              Back to Graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="rounded-lg border border-[#2a323d] bg-[#222b36] px-3 py-1.5 text-xs"
            >
              Show as list
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stepClaim = (dir: -1 | 1) => {
    if (claimBuildings.length === 0) return;
    const idx = claimBuildings.findIndex((b) => b.id === selectedNodeId);
    const nextIdx =
      idx === -1 ? 0 : (idx + dir + claimBuildings.length) % claimBuildings.length;
    selectNode(claimBuildings[nextIdx].id);
  };

  return (
    <CityErrorBoundary onBackToGraph={() => setViewMode('graph')}>
      <div className="relative h-full w-full">
        <CityScene
          districts={layout.districts}
          buildings={layout.buildings}
          selectedNodeId={selectedNodeId}
          hovered={hovered}
          pulsingIds={pulsingIds}
          resetTick={resetTick}
          isDark={theme === 'dark'}
          reducedMotion={reducedMotion}
          onSelect={selectNode}
          onHover={setHovered}
        />

        {/* Keyboard-accessible controls */}
        <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              selectNode(null);
              setResetTick((t) => t + 1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2.5 py-1 text-xs text-[#e7e2d6] hover:border-[#e8a33d]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset view
          </button>

          <button
            type="button"
            disabled={claimBuildings.length === 0}
            onClick={() => stepClaim(-1)}
            className="inline-flex items-center gap-0.5 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2 py-1 text-xs text-[#e7e2d6] hover:border-[#e8a33d] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev claim
          </button>

          <button
            type="button"
            disabled={claimBuildings.length === 0}
            onClick={() => stepClaim(1)}
            className="inline-flex items-center gap-0.5 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2 py-1 text-xs text-[#e7e2d6] hover:border-[#e8a33d] disabled:opacity-40"
          >
            Next claim
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2.5 py-1 text-xs text-[#e7e2d6] hover:border-[#e8a33d]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Legend
          </button>

          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2.5 py-1 text-xs text-[#e7e2d6] hover:border-[#e8a33d]"
          >
            <List className="h-3.5 w-3.5" />
            Show as list
          </button>
        </div>

        {/* Hover tooltip */}
        {hovered && (
          <div className="pointer-events-none absolute right-3 top-3 z-10 w-64 rounded-xl border border-[#2a323d] bg-[#171d25]/95 p-3 text-xs text-[#e7e2d6] shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold uppercase text-[#e8a33d]">{hovered.node.type}</span>
              {hovered.simulated && <SimulatedTag />}
            </div>
            <p className="mt-1 font-medium leading-snug">{hovered.node.title}</p>
            <p className="mt-1 text-[#8b93a0]">Status: {hovered.status}</p>
            {hovered.confidence !== null && (
              <p className="text-[#8b93a0]">
                Confidence: {Math.round(hovered.confidence * 100)}%
                {hovered.evidenceStrength !== null &&
                  ` · Evidence: ${Math.round(hovered.evidenceStrength * 100)}%`}
              </p>
            )}
          </div>
        )}

        {/* Legend card */}
        {showLegend && (
          <div className="absolute bottom-3 left-3 z-10 rounded-xl border border-[#2a323d] bg-[#171d25]/92 p-3 text-[11px] text-[#e7e2d6] shadow-lg">
            <p className="mb-1.5 font-semibold uppercase tracking-wider text-[#e8a33d]">
              Research City Legend
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[#8b93a0]">
              <span><b className="text-[#5fbf8a]">✓ Green</b> Supported claim</span>
              <span><b className="text-[#e5645c]">✕ Red</b> Disputed claim</span>
              <span><b className="text-[#e8a33d]">◔ Amber</b> Stale claim</span>
              <span><b className="text-[#8b93a0]">● Grey</b> Untested claim</span>
              <span><b className="text-[#6aa7e8]">■ Blue</b> Paper landmark</span>
              <span><b className="text-[#b392e8]">⚡ Crack</b> Scar / Experiment</span>
            </div>
          </div>
        )}
      </div>
    </CityErrorBoundary>
  );
}
