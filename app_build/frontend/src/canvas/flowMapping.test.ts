import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiEdge, ApiNode } from '../api/client.ts';
import { computeFlowEdges, computeFlowNodes, filterVisibleNodes } from './flowMapping.ts';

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

test('computeFlowNodes falls back from timestamp-corrupted or invalid positions and coerces ids', () => {
  const nodes: ApiNode[] = [
    makeNode({ id: 123 as unknown as string, type: 'paper', title: 'Paper A', x: null, y: 1796041708.28 }),
    makeNode({ id: 'n_2', type: 'claim', title: 'Claim B', x: Number.NaN, y: 50 }),
    makeNode({ id: 'n_3', type: 'unknown_type', title: 'Custom', x: 250, y: 300 }),
  ];

  const mapped = computeFlowNodes(nodes);
  assert.equal(mapped.length, 3);

  assert.equal(mapped[0].id, '123');
  assert.equal(mapped[0].type, 'paper');
  assert.deepEqual(mapped[0].position, { x: 40, y: 40 });

  assert.equal(mapped[1].id, 'n_2');
  assert.equal(mapped[1].type, 'claim');
  assert.deepEqual(mapped[1].position, { x: 340, y: 40 });

  assert.equal(mapped[2].type, 'note');
  assert.deepEqual(mapped[2].position, { x: 250, y: 300 });
});

test('computeFlowEdges skips rejected edges and missing endpoints, and falls back unknown relation', () => {
  const visible = new Set(['1', '2']);
  const edges: ApiEdge[] = [
    { id: 10 as unknown as string, workspace_id: 'ws_1', branch_id: 'ws_1-main', source: 1 as unknown as string, target: 2 as unknown as string, relation: 'supports', reason: '', confidence: 0.9, status: 'accepted', created: 1000 },
    { id: 'e2', workspace_id: 'ws_1', branch_id: 'ws_1-main', source: '1', target: 'missing', relation: 'supports', reason: '', confidence: 0.5, status: 'accepted', created: 1001 },
    { id: 'e3', workspace_id: 'ws_1', branch_id: 'ws_1-main', source: '1', target: '2', relation: 'contradicts', reason: '', confidence: 0.5, status: 'rejected', created: 1002 },
    { id: 'e4', workspace_id: 'ws_1', branch_id: 'ws_1-main', source: '1', target: '2', relation: 'mystery', reason: '', confidence: 0.5, status: 'suggested', created: 1003 },
  ];

  const mapped = computeFlowEdges(edges, visible);
  assert.equal(mapped.length, 2);
  assert.equal(mapped[0].id, '10');
  assert.equal(mapped[0].source, '1');
  assert.equal(mapped[0].target, '2');
  assert.equal(mapped[1].type, 'related');
});

test('filterVisibleNodes keeps nodes when created is non-numeric or within cutoff', () => {
  const nodes: ApiNode[] = [
    makeNode({ id: 'n1', type: 'paper', title: 'Empty created', created: '' as unknown as number }),
    makeNode({ id: 'n2', type: 'claim', title: 'Early', created: 100 }),
    makeNode({ id: 'n3', type: 'claim', title: 'Late', created: 500 }),
  ];

  const visible = filterVisibleNodes(nodes, 200);
  assert.deepEqual(visible.map((n) => n.id), ['n1', 'n2']);
});
