import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, HelpCircle, List, RotateCcw, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { ConfidenceMeter } from '../components/ConfidenceMeter';
import { EvidenceMeter } from '../components/EvidenceMeter';
import { SimulatedTag } from '../components/SimulatedTag';
import { useWorkspace } from '../store/useWorkspace';
import { CITY_THEMES } from './city/cityTheme';
import { CityScene, type CityQuality } from './city/CityScene';
import { buildCityLayout, type CityBuilding } from './city/layout';

const QUALITY_KEY = 'crossexam.cityQuality';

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
  const activeWorkspaceId = useWorkspace((s) => s.activeWorkspaceId);
  const activeBranchId = useWorkspace((s) => s.activeBranchId);
  const nodes = useWorkspace((s) => s.nodes);
  const edges = useWorkspace((s) => s.edges);
  const timelineCutoff = useWorkspace((s) => s.timelineCutoff);
  const selectedNodeId = useWorkspace((s) => s.selectedNodeId);
  const theme = useWorkspace((s) => s.theme);
  const selectNode = useWorkspace((s) => s.selectNode);
  const setViewMode = useWorkspace((s) => s.setViewMode);
  const refreshGraph = useWorkspace((s) => s.refreshGraph);

  const [hovered, setHovered] = useState<CityBuilding | null>(null);
  const [showLegend, setShowLegend] = useState(true);
  const [resetTick, setResetTick] = useState(0);
  const [seeding, setSeeding] = useState(false);
  const [qualityNotice, setQualityNotice] = useState<string | null>(null);
  const [quality, setQuality] = useState<CityQuality>(() => {
    try {
      return localStorage.getItem(QUALITY_KEY) === 'low' ? 'low' : 'high';
    } catch {
      return 'high';
    }
  });
  const [pulsingIds, setPulsingIds] = useState<Set<string>>(new Set());
  const prevEdgeIdsRef = useRef<Set<string>>(new Set());

  const webglOk = useMemo(() => detectWebGL(), []);
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const updateQuality = useCallback((next: CityQuality) => {
    setQuality(next);
    try {
      localStorage.setItem(QUALITY_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSlowFrame = useCallback(() => {
    if (quality === 'high') {
      updateQuality('low');
      setQualityNotice('Switched City quality to Low for smoother orbiting.');
    }
  }, [quality, updateQuality]);

  const visibleNodes = useMemo(
    () => (timelineCutoff === null ? nodes : nodes.filter((n) => n.created <= timelineCutoff)),
    [nodes, timelineCutoff],
  );

  const layout = useMemo(() => buildCityLayout(visibleNodes, edges), [edges, visibleNodes]);
  const claimBuildings = useMemo(
    () => layout.buildings.filter((b) => b.node.type === 'claim'),
    [layout.buildings],
  );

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

  const loadCityDemo = async () => {
    if (!activeWorkspaceId || seeding) return;
    setSeeding(true);
    try {
      const br = activeBranchId;
      const p1 = await api.addNode(activeWorkspaceId, {
        type: 'paper',
        title: 'Linear Baselines on Digits',
        preview: 'SGD logistic regression on CPU reaches 96% accuracy.',
        branch: br,
      });
      const p2 = await api.addNode(activeWorkspaceId, {
        type: 'paper',
        title: 'Seed Sensitivity in Small Models',
        preview: 'Variance across random seeds drops accuracy to 88%.',
        branch: br,
      });
      const p3 = await api.addNode(activeWorkspaceId, {
        type: 'paper',
        title: 'Optimizer Stability Benchmarks',
        preview: 'Learning rate schedules and convergence bounds.',
        branch: br,
      });

      const specs: Array<{
        title: string;
        paper: string;
        cluster: number;
        conf: number;
        ev: number;
        rel: 'supports' | 'contradicts' | null;
        stale?: boolean;
        sim?: boolean;
      }> = [
        { title: 'SGD reaches 96% on digits', paper: p1.id, cluster: 0, conf: 0.85, ev: 0.8, rel: 'supports' },
        { title: 'CPU training finishes under 2s', paper: p1.id, cluster: 0, conf: 0.78, ev: 0.6, rel: 'supports' },
        { title: 'Normalization improves convergence', paper: p1.id, cluster: 0, conf: 0.72, ev: 0.6, rel: 'supports' },
        { title: 'L2 regularization hurts small sets', paper: p1.id, cluster: 0, conf: 0.52, ev: 0.2, rel: null },
        { title: 'Seed variance causes 8pt drop', paper: p2.id, cluster: 1, conf: 0.35, ev: 0.6, rel: 'contradicts' },
        { title: 'Batch size 32 beats full-batch', paper: p2.id, cluster: 1, conf: 0.74, ev: 0.6, rel: 'supports' },
        { title: 'Default lr=0.01 generalizes best', paper: p2.id, cluster: 1, conf: 0.3, ev: 0.4, rel: 'contradicts' },
        { title: 'Legacy benchmark still holds', paper: p2.id, cluster: 1, conf: 0.55, ev: 0.4, rel: null, stale: true },
        { title: 'High lr=0.1 overshoots minimum', paper: p3.id, cluster: 2, conf: 0.82, ev: 0.8, rel: 'supports' },
        { title: 'Warmup stabilizes early epochs', paper: p3.id, cluster: 2, conf: 0.68, ev: 0.4, rel: 'supports' },
        { title: 'Cosine decay outperforms constant', paper: p3.id, cluster: 2, conf: 0.5, ev: 0.2, rel: null, sim: true },
        { title: 'Momentum 0.9 reduces variance', paper: p3.id, cluster: 2, conf: 0.76, ev: 0.6, rel: 'supports' },
      ];

      await fetch(`/api/nodes/${p1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta: { cluster: 0, reproducibility_score: 0.85 } }),
      });
      await fetch(`/api/nodes/${p2.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta: { cluster: 1, reproducibility_score: 0.5 } }),
      });
      await fetch(`/api/nodes/${p3.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta: { cluster: 2, reproducibility_score: 0.9 } }),
      });

      const claimIds: string[] = [];
      for (const s of specs) {
        const c = await api.addNode(activeWorkspaceId, {
          type: 'claim',
          title: s.title,
          preview: s.title,
          branch: br,
        });
        claimIds.push(c.id);
        await fetch(`/api/nodes/${c.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            meta: {
              cluster: s.cluster,
              source: s.paper,
              confidence: s.conf,
              evidence_strength: s.ev,
              stale: Boolean(s.stale),
              simulated: Boolean(s.sim),
            },
          }),
        });
        if (s.rel) {
          await api.addEdge(activeWorkspaceId, {
            source: s.paper,
            target: c.id,
            relation: s.rel,
            reason: `Demo evidence from paper`,
            branch: br,
          });
        }
      }

      const scar = await api.addNode(activeWorkspaceId, {
        type: 'scar',
        title: 'Scar: config error (digit typo)',
        preview: 'KeyError on dataset name fixed by Autopsy.',
        branch: br,
      });
      await fetch(`/api/nodes/${scar.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta: { cluster: 0, cause: 'config error', time_lost: 32 } }),
      });
      await api.addEdge(activeWorkspaceId, {
        source: claimIds[0],
        target: scar.id,
        relation: 'failed_because',
        reason: 'Initial run failed before auto-fix',
        branch: br,
      });

      const ok = await api.addNode(activeWorkspaceId, {
        type: 'success',
        title: 'Reproduced: 95.8% (paper 96%)',
        preview: 'Auto-fixed run succeeded.',
        branch: br,
      });
      await fetch(`/api/nodes/${ok.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta: { cluster: 0, gap: 0.2 } }),
      });
      await api.addEdge(activeWorkspaceId, {
        source: ok.id,
        target: scar.id,
        relation: 'fixed_by',
        reason: 'Autopsy patch applied',
        branch: br,
      });

      await refreshGraph();
    } finally {
      setSeeding(false);
    }
  };

  const palette = CITY_THEMES[theme];
  const bgGradient = `linear-gradient(180deg, ${palette.bgTop} 0%, ${palette.bgBottom} 100%)`;

  if (!webglOk) {
    return (
      <div className="flex h-full items-center justify-center p-6" style={{ background: bgGradient }}>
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
      <div className="flex h-full items-center justify-center p-6" style={{ background: bgGradient }}>
        <div className="max-w-sm rounded-2xl border border-[#2a323d] bg-[#171d25]/90 p-6 text-center text-sm text-[#e7e2d6] backdrop-blur-md">
          {/* Simple skyline illustration */}
          <div className="mx-auto mb-3 flex h-12 w-28 items-end justify-center gap-1.5">
            <div className="h-6 w-4 rounded-t bg-[#a5b4fc]/70" />
            <div className="h-10 w-5 rounded-t bg-[#34d399]/80" />
            <div className="h-8 w-4 rounded-t bg-[#7c3aed]/80" />
            <div className="h-11 w-5 rounded-t bg-[#fbbf24]/80" />
            <div className="h-5 w-4 rounded-t bg-[#38bdf8]/80" />
          </div>
          <p className="font-medium">Add papers to grow your city</p>
          <p className="mt-1 text-xs text-[#8b93a0]">
            Each topic becomes a district and each claim rises by its confidence.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={seeding || !activeWorkspaceId}
              onClick={() => void loadCityDemo()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#e8a33d] px-3 py-1.5 text-xs font-semibold text-[#111] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {seeding ? 'Building city...' : 'Load city demo'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              className="rounded-lg border border-[#2a323d] bg-[#222b36] px-3 py-1.5 text-xs"
            >
              Back to Graph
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
      <div className="relative h-full w-full overflow-hidden" style={{ background: bgGradient }}>
        <CityScene
          districts={layout.districts}
          buildings={layout.buildings}
          selectedNodeId={selectedNodeId}
          pulsingIds={pulsingIds}
          resetTick={resetTick}
          isDark={theme === 'dark'}
          quality={quality}
          reducedMotion={reducedMotion}
          onSelect={selectNode}
          onHover={setHovered}
          onSlowFrame={handleSlowFrame}
        />

        {/* Subtle corner vignette */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle at center, transparent 58%, rgba(6, 9, 20, 0.55) 100%)'
                : 'radial-gradient(circle at center, transparent 62%, rgba(148, 163, 184, 0.25) 100%)',
          }}
        />

        {/* Keyboard-accessible controls */}
        <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              selectNode(null);
              setResetTick((t) => t + 1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2.5 py-1 text-xs text-[#e7e2d6] backdrop-blur hover:border-[#e8a33d]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset view
          </button>

          <button
            type="button"
            disabled={claimBuildings.length === 0}
            onClick={() => stepClaim(-1)}
            className="inline-flex items-center gap-0.5 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2 py-1 text-xs text-[#e7e2d6] backdrop-blur hover:border-[#e8a33d] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev claim
          </button>

          <button
            type="button"
            disabled={claimBuildings.length === 0}
            onClick={() => stepClaim(1)}
            className="inline-flex items-center gap-0.5 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2 py-1 text-xs text-[#e7e2d6] backdrop-blur hover:border-[#e8a33d] disabled:opacity-40"
          >
            Next claim
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2.5 py-1 text-xs text-[#e7e2d6] backdrop-blur hover:border-[#e8a33d]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Legend
          </button>

          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2.5 py-1 text-xs text-[#e7e2d6] backdrop-blur hover:border-[#e8a33d]"
          >
            <List className="h-3.5 w-3.5" />
            Show as list
          </button>

          <button
            type="button"
            onClick={() => updateQuality(quality === 'high' ? 'low' : 'high')}
            className="rounded-lg border border-[#2a323d] bg-[#171d25]/90 px-2.5 py-1 text-xs text-[#e7e2d6] backdrop-blur hover:border-[#e8a33d]"
            title="Toggle 3D rendering quality"
          >
            Quality: {quality === 'high' ? 'High' : 'Low'}
          </button>

          {layout.buildings.length < 6 && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void loadCityDemo()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#e8a33d] bg-[#2a2412]/90 px-2.5 py-1 text-xs text-[#e8a33d] backdrop-blur hover:bg-[#e8a33d] hover:text-[#111] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {seeding ? 'Seeding...' : 'Load city demo'}
            </button>
          )}
        </div>

        {qualityNotice && (
          <div className="absolute left-3 top-12 z-10 rounded-lg border border-[#e8a33d] bg-[#2a2412]/90 px-3 py-1 text-xs text-[#e8a33d]">
            {qualityNotice}
          </div>
        )}

        {/* Glass hover tooltip */}
        {hovered && (
          <div className="pointer-events-none absolute right-3 top-3 z-10 w-64 rounded-xl border border-[#3b4682]/60 bg-[#0b1020]/80 p-3 text-xs text-[#e7e2d6] shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-[#3b4682] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#a5b4fc]">
                {hovered.status}
              </span>
              {hovered.simulated && <SimulatedTag />}
            </div>
            <p className="mt-1.5 font-medium leading-snug">{hovered.node.title}</p>
            {hovered.node.type === 'claim' && (
              <div className="mt-2 space-y-1.5">
                <ConfidenceMeter value={hovered.confidence} compact />
                <EvidenceMeter value={hovered.evidenceStrength} compact />
              </div>
            )}
          </div>
        )}

        {/* Collapsible glass legend card */}
        {showLegend && (
          <div className="absolute bottom-3 left-3 z-10 rounded-xl border border-[#3b4682]/50 bg-[#0b1020]/75 p-3 text-[11px] text-[#e7e2d6] shadow-lg backdrop-blur-md">
            <p className="mb-1.5 font-semibold uppercase tracking-wider text-[#a5b4fc]">
              City Legend
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[#cbd5e1]">
              <span><b className="text-[#34d399]">✓ Mint</b> = supported</span>
              <span><b className="text-[#fb7185]">✕ Rose</b> = disputed</span>
              <span><b className="text-[#94a3b8]">● Slate</b> = untested</span>
              <span><b className="text-[#fbbf24]">◔ Amber</b> = stale</span>
              <span><b className="text-[#a5b4fc]">■ Periwinkle</b> = paper</span>
              <span><b className="text-[#e879f9]">⚡ Violet crack</b> = scar</span>
              <span><b className="text-[#38bdf8]">▭ Sky</b> = experiment</span>
              <span><b className="text-[#6ee7b7]">✓ Cap</b> = success</span>
            </div>
          </div>
        )}
      </div>
    </CityErrorBoundary>
  );
}
