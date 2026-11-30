import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiEdge, ApiNode } from '../../api/client.ts';
import { buildCityLayout } from './layout.ts';

function makeNode(partial: Partial<ApiNode> & Pick<ApiNode, 'id' | 'type' | 'title'>): ApiNode {
  return {
    workspace_id: 'ws_1',
    branch_id: 'ws_1-main',
    link: '',
    preview: '',
    metadata: {},
    tags: '',
    note: '',
    x: null,
    y: null,
    created: 1000,
    ...partial,
  };
}

test('buildCityLayout is deterministic and places buildings without overlapping', () => {
  const nodes: ApiNode[] = [
    makeNode({ id: 'p1', type: 'paper', title: 'Paper 1', metadata: { cluster: 0 } }),
    makeNode({ id: 'c1', type: 'claim', title: 'Claim 1', metadata: { confidence: 0.85, evidence_strength: 0.8, source: 'p1' } }),
    makeNode({ id: 'c2', type: 'claim', title: 'Claim 2', metadata: { confidence: 0.05, source: 'p1' } }),
    makeNode({ id: 'e1', type: 'experiment', title: 'Exp 1', metadata: { claim: 'c1' } }),
    makeNode({ id: 's1', type: 'scar', title: 'Scar 1', metadata: { claim: 'c1' } }),
    makeNode({ id: 'ok1', type: 'success', title: 'Success 1', metadata: { claim: 'c1' } }),
    makeNode({ id: 'u1', type: 'note', title: 'Unsorted Note' }),
  ];

  const edges: ApiEdge[] = [
    { id: 'ed1', workspace_id: 'ws_1', branch_id: 'ws_1-main', source: 'p1', target: 'c1', relation: 'supports', reason: 'ok', confidence: 0.9, status: 'accepted', created: 1001 },
    { id: 'ed2', workspace_id: 'ws_1', branch_id: 'ws_1-main', source: 'ok1', target: 's1', relation: 'derived-from', reason: 'fixed', confidence: 1, status: 'accepted', created: 1002 },
  ];

  const first = buildCityLayout(nodes, edges);
  const second = buildCityLayout(nodes, edges);

  assert.deepEqual(first, second);
  assert.equal(first.districts.length, 2);
  assert.equal(first.buildings.length, nodes.length);

  // Min height visible even at 0.05 confidence
  const c2 = first.buildings.find((b) => b.id === 'c2')!;
  assert.ok(c2.height >= 0.6 && c2.height <= 4.0);

  // No two buildings occupy the exact same footprint
  for (let i = 0; i < first.buildings.length; i++) {
    for (let j = i + 1; j < first.buildings.length; j++) {
      const a = first.buildings[i];
      const b = first.buildings[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(dist > 1.0, `Buildings ${a.id} and ${b.id} overlap (dist=${dist})`);
    }
  }
});

test('buildCityLayout handles 2, 12, and 60 claims without overlaps', () => {
  for (const count of [2, 12, 60]) {
    const nodes: ApiNode[] = [];
    for (let i = 0; i < 3; i++) {
      nodes.push(makeNode({ id: `p_${i}`, type: 'paper', title: `Paper ${i}`, metadata: { cluster: i } }));
    }
    for (let i = 0; i < count; i++) {
      nodes.push(
        makeNode({
          id: `c_${i}`,
          type: 'claim',
          title: `Claim ${i}`,
          metadata: { cluster: i % 3, confidence: (i % 10) / 10 },
        }),
      );
    }
    const layout = buildCityLayout(nodes, []);
    assert.equal(layout.buildings.length, nodes.length);
    for (let i = 0; i < layout.buildings.length; i++) {
      for (let j = i + 1; j < layout.buildings.length; j++) {
        const a = layout.buildings[i];
        const b = layout.buildings[j];
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        assert.ok(dist > 1.0, `Overlap at count=${count}: ${a.id} and ${b.id} (dist=${dist})`);
      }
    }
  }
});
