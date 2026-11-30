import type { ApiEdge, ApiNode } from '../../api/client';

export type ClaimStatus = 'supported' | 'disputed' | 'untested' | 'stale';
export type BuildingIcon = 'check' | 'cross' | 'dot' | 'clock';

export interface CityDistrict {
  key: string;
  label: string;
  cluster: number | null;
  claimCount: number;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface CityBuilding {
  id: string;
  node: ApiNode;
  districtKey: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  color: string;
  status: ClaimStatus | string;
  icon: BuildingIcon;
  confidence: number | null;
  evidenceStrength: number | null;
  simulated: boolean;
}

export interface CityLayout {
  districts: CityDistrict[];
  buildings: CityBuilding[];
}

const STATUS_COLORS: Record<ClaimStatus, string> = {
  supported: '#5fbf8a',
  disputed: '#e5645c',
  stale: '#e8a33d',
  untested: '#8b93a0',
};

const TYPE_COLORS: Record<string, string> = {
  paper: '#6aa7e8',
  experiment: '#b392e8',
  scar: '#2b1e24',
  success: '#5fbf8a',
  note: '#8b93a0',
  dataset: '#4fc3c3',
  code: '#c3b24f',
};

const TYPE_ORDER: Record<string, number> = {
  paper: 0,
  claim: 1,
  experiment: 2,
  scar: 3,
  success: 4,
  dataset: 5,
  code: 6,
  note: 7,
};

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function getClaimStatus(node: ApiNode, edges: ApiEdge[]): ClaimStatus {
  const meta = node.metadata ?? {};
  if (meta.stale === true || meta.status === 'stale') return 'stale';
  const conf = num(meta.confidence);
  const rels = edges.filter(
    (e) => e.target === node.id && e.status !== 'rejected' && (e.relation === 'supports' || e.relation === 'contradicts'),
  );
  const hasSup = rels.some((e) => e.relation === 'supports');
  const hasCon = rels.some((e) => e.relation === 'contradicts');
  if (hasCon || (conf !== null && conf <= 0.4)) return 'disputed';
  if (hasSup || (conf !== null && conf >= 0.65)) return 'supported';
  return 'untested';
}

function iconForStatus(status: ClaimStatus): BuildingIcon {
  switch (status) {
    case 'supported':
      return 'check';
    case 'disputed':
      return 'cross';
    case 'stale':
      return 'clock';
    default:
      return 'dot';
  }
}

function resolveClusterMap(nodes: ApiNode[], edges: ApiEdge[]): Map<string, number | null> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const clusterOf = new Map<string, number | null>();

  for (const n of nodes) {
    const c = n.metadata?.cluster;
    clusterOf.set(n.id, typeof c === 'number' ? c : null);
  }

  // Propagate cluster from source paper/claim to derived nodes that lack a cluster
  for (let pass = 0; pass < 3; pass++) {
    for (const n of nodes) {
      if (clusterOf.get(n.id) !== null) continue;
      const srcId =
        typeof n.metadata?.source === 'string'
          ? n.metadata.source
          : typeof n.metadata?.claim === 'string'
            ? n.metadata.claim
            : null;
      if (srcId && clusterOf.get(srcId) !== null && clusterOf.get(srcId) !== undefined) {
        clusterOf.set(n.id, clusterOf.get(srcId)!);
        continue;
      }
      const linked = edges.find(
        (e) =>
          (e.source === n.id || e.target === n.id) &&
          e.status !== 'rejected' &&
          (e.relation === 'derived-from' || e.relation === 'failed-because' || e.relation === 'failed_because' || e.relation === 'fixed_by'),
      );
      if (linked) {
        const other = linked.source === n.id ? linked.target : linked.source;
        const otherCluster = clusterOf.get(other);
        if (otherCluster !== null && otherCluster !== undefined && byId.has(other)) {
          clusterOf.set(n.id, otherCluster);
        }
      }
    }
  }
  return clusterOf;
}

export function buildCityLayout(nodes: ApiNode[], edges: ApiEdge[]): CityLayout {
  if (nodes.length === 0) return { districts: [], buildings: [] };

  const clusterOf = resolveClusterMap(nodes, edges);
  const grouped = new Map<string, { cluster: number | null; label: string; nodes: ApiNode[] }>();

  for (const n of nodes) {
    const c = clusterOf.get(n.id) ?? null;
    const key = c === null ? 'unsorted' : `cluster-${c}`;
    const label = c === null ? 'Unsorted' : `Topic ${c + 1}`;
    const entry = grouped.get(key) ?? { cluster: c, label, nodes: [] };
    entry.nodes.push(n);
    grouped.set(key, entry);
  }

  const orderedGroups = [...grouped.entries()].sort(([, a], [, b]) => {
    if (a.cluster === null && b.cluster === null) return 0;
    if (a.cluster === null) return 1;
    if (b.cluster === null) return -1;
    return a.cluster - b.cluster;
  });

  const cols = Math.max(1, Math.ceil(Math.sqrt(orderedGroups.length)));
  const rows = Math.ceil(orderedGroups.length / cols);
  const DISTRICT_STRIDE = 18;
  const DISTRICT_SIZE = 14;

  const districts: CityDistrict[] = [];
  const buildings: CityBuilding[] = [];

  orderedGroups.forEach(([key, grp], idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const dx = (col - (cols - 1) / 2) * DISTRICT_STRIDE;
    const dz = (row - (rows - 1) / 2) * DISTRICT_STRIDE;

    districts.push({
      key,
      label: grp.label,
      cluster: grp.cluster,
      claimCount: grp.nodes.filter((n) => n.type === 'claim').length,
      x: dx,
      z: dz,
      width: DISTRICT_SIZE,
      depth: DISTRICT_SIZE,
    });

    const sorted = [...grp.nodes].sort((a, b) => {
      const ta = TYPE_ORDER[a.type] ?? 99;
      const tb = TYPE_ORDER[b.type] ?? 99;
      if (ta !== tb) return ta - tb;
      if (a.created !== b.created) return a.created - b.created;
      return a.id.localeCompare(b.id);
    });

    const papers = sorted.filter((n) => n.type === 'paper');
    const others = sorted.filter((n) => n.type !== 'paper');

    // Place paper landmarks at center of the district
    papers.forEach((p, pi) => {
      const offsetX = papers.length > 1 ? (pi - (papers.length - 1) / 2) * 3.2 : 0;
      buildings.push({
        id: p.id,
        node: p,
        districtKey: key,
        x: dx + offsetX,
        y: 0.35,
        z: dz,
        width: 2.6,
        height: 0.7,
        depth: 2.0,
        color: TYPE_COLORS.paper,
        status: 'paper',
        icon: 'dot',
        confidence: null,
        evidenceStrength: null,
        simulated: Boolean(p.metadata?.simulated),
      });
    });

    // Generate deterministic non-overlapping ring slots around the center landmark
    const ringSlots: Array<[number, number]> = [];
    const ringStep = 2.4;
    for (let r = 1; ringSlots.length < others.length + 4; r++) {
      const dist = papers.length > 0 ? 2.4 + (r - 1) * ringStep : (r - 1) * ringStep;
      if (dist === 0) {
        ringSlots.push([0, 0]);
        continue;
      }
      const perRing = Math.max(8, Math.floor((2 * Math.PI * dist) / 2.3));
      for (let k = 0; k < perRing; k++) {
        const angle = (2 * Math.PI * k) / perRing;
        ringSlots.push([
          Number((Math.cos(angle) * dist).toFixed(3)),
          Number((Math.sin(angle) * dist).toFixed(3)),
        ]);
      }
    }

    let slotIdx = 0;
    const placedPos = new Map<string, [number, number]>();
    const isFree = (x: number, z: number) =>
      [...placedPos.values()].every(([px, pz]) => Math.hypot(x - px, z - pz) >= 1.35);

    for (const n of others) {
      let sx = 0;
      let sz = 0;
      let found = false;

      // Place success node next to the scar it fixed if linked and clear
      if (n.type === 'success') {
        const scarLink = edges.find(
          (e) =>
            (e.source === n.id || e.target === n.id) &&
            e.status !== 'rejected' &&
            (e.relation === 'derived-from' || e.relation === 'fixed_by'),
        );
        const scarId = scarLink ? (scarLink.source === n.id ? scarLink.target : scarLink.source) : null;
        const scarPos = scarId ? placedPos.get(scarId) : undefined;
        if (scarPos) {
          const len = Math.hypot(scarPos[0], scarPos[1]) || 1;
          const cx = Number((scarPos[0] + (scarPos[0] / len) * 1.55).toFixed(3));
          const cz = Number((scarPos[1] + (scarPos[1] / len) * 1.55).toFixed(3));
          if (isFree(cx, cz)) {
            sx = cx;
            sz = cz;
            found = true;
          }
        }
      }

      while (!found) {
        const slot = ringSlots[slotIdx] ?? [slotIdx * 2.2, 0];
        slotIdx += 1;
        if (isFree(slot[0], slot[1])) {
          sx = slot[0];
          sz = slot[1];
          found = true;
        }
      }

      const bx = dx + sx;
      const bz = dz + sz;
      placedPos.set(n.id, [sx, sz]);

      if (n.type === 'claim') {
        const conf = num(n.metadata?.confidence);
        const ev = num(n.metadata?.evidence_strength);
        const st = getClaimStatus(n, edges);
        const height = Math.min(4.0, Math.max(0.6, 0.6 + (conf ?? 0.5) * 3.4));
        buildings.push({
          id: n.id,
          node: n,
          districtKey: key,
          x: bx,
          y: height / 2,
          z: bz,
          width: 1.2,
          height,
          depth: 1.2,
          color: STATUS_COLORS[st],
          status: st,
          icon: iconForStatus(st),
          confidence: conf,
          evidenceStrength: ev,
          simulated: Boolean(n.metadata?.simulated),
        });
      } else if (n.type === 'scar') {
        const height = 1.4;
        buildings.push({
          id: n.id,
          node: n,
          districtKey: key,
          x: bx,
          y: height / 2,
          z: bz,
          width: 1.15,
          height,
          depth: 1.15,
          color: TYPE_COLORS.scar,
          status: 'scar',
          icon: 'cross',
          confidence: null,
          evidenceStrength: null,
          simulated: Boolean(n.metadata?.simulated),
        });
      } else if (n.type === 'success') {
        const height = 1.1;
        buildings.push({
          id: n.id,
          node: n,
          districtKey: key,
          x: bx,
          y: height / 2,
          z: bz,
          width: 0.95,
          height,
          depth: 0.95,
          color: TYPE_COLORS.success,
          status: 'success',
          icon: 'check',
          confidence: null,
          evidenceStrength: null,
          simulated: Boolean(n.metadata?.simulated),
        });
      } else if (n.type === 'experiment') {
        const height = 0.25;
        buildings.push({
          id: n.id,
          node: n,
          districtKey: key,
          x: bx,
          y: height / 2,
          z: bz,
          width: 1.35,
          height,
          depth: 1.35,
          color: TYPE_COLORS.experiment,
          status: 'experiment',
          icon: 'dot',
          confidence: null,
          evidenceStrength: null,
          simulated: Boolean(n.metadata?.simulated),
        });
      } else {
        const height = 0.65;
        buildings.push({
          id: n.id,
          node: n,
          districtKey: key,
          x: bx,
          y: height / 2,
          z: bz,
          width: 0.95,
          height,
          depth: 0.95,
          color: TYPE_COLORS[n.type] ?? TYPE_COLORS.note,
          status: n.type,
          icon: 'dot',
          confidence: null,
          evidenceStrength: null,
          simulated: Boolean(n.metadata?.simulated),
        });
      }
    }
  });

  return { districts, buildings };
}
