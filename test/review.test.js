import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createWorld } from '../src/core/world.js';
import { mountBridge } from '../src/host/bridge.js';
import { handoverTicket, reviewTicket } from '../src/host/talk.js';
import { reviewSnapshot } from '../src/host/review.js';
import { reconcileOpenWork } from '../src/host/storage.js';

const cwd = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

function setup(send = async () => {}) {
  const roster = [{ id: 'root' }, { id: 'worker' }, { id: 'peer' }];
  const handlers = new Map();
  const services = {
    agents: { list: () => roster, get: id => roster.find(a => a.id === id), currentInitiator: () => roster[0] },
    sessions: { get: id => ({ header: { id, cwd, origin: 'subagent', parentSession: 'root' } }) },
    subagents: { sendMessage: send },
  };
  const ctx = { get: key => services[key], on: (key, handler) => handlers.set(key, handler) };
  const world = createWorld();
  mountBridge(ctx, world);
  const fire = (name, ...args) => handlers.get(name)?.(...args);
  const start = (id = 'worker') => {
    fire('subagent/start', { id, parentSessionId: 'root', name: id, prompt: { text: '复核说明' } });
    return Object.values(world.tickets).at(-1);
  };
  const end = (id, stopReason, content) => fire('subagent/end', { id, stopReason, lastAssistantMessage: content });
  const decide = (ticket, decision, reason, extra = {}) => reviewTicket(ctx, world, {
    ticketId: ticket.id, reviewVersion: ticket.reviewVersion, workspace: cwd, decision, reason, ...extra,
  });
  return { ctx, world, start, end, decide, fire };
}

test('成功执行后交付待验收，链接、路径和提交都必须来自真实回报和安全范围', async () => {
  const h = setup();
  const ticket = h.start();
  h.end('worker', 'completed', [
    { type: 'text', text: '已经复核\n[文档](https://example.com/a) [脚本](javascript:alert(1)) [外部文件](file:///etc/passwd)' },
    { type: 'text', text: '文件：`README.md`\n文件：`/etc/passwd`\nCommit：`e67e2d3`' },
  ]);
  assert.equal(ticket.status, 'review');
  assert.equal(ticket.endedAt, undefined);
  const snap = reviewSnapshot(ticket);
  assert.ok(snap.reviewVersion);
  assert.equal(snap.delivery.sessionId, 'worker');
  assert.match(snap.delivery.summary, /已经复核/);
  assert.deepEqual(snap.delivery.artifacts, [
    { label: '文档', url: 'https://example.com/a' },
    { label: 'README.md', path: cwd + '/README.md' },
    { label: 'Commit e67e2d3', commit: 'e67e2d3' },
  ]);
  assert.equal((await h.decide(ticket, 'approve', '', { workspace: '/wrong/workspace' })).error, 'no-such-ticket');
  assert.equal((await h.decide(ticket, 'approve', '', { reviewVersion: 'stale' })).error, 'stale-review');
  assert.equal((await h.decide(ticket, 'approve')).status, 'done');
  assert.deepEqual(ticket.history.map(e => e.action), ['create', 'submit', 'approve']);
  assert.equal((await h.decide(ticket, 'approve')).error, 'stale-review');
});

test('取消和未知结局不伪装成可验收交付', () => {
  const h = setup();
  const ticket = h.start();
  h.end('worker', 'cancelled', '进行到一半');
  assert.equal(ticket.status, 'aborted');
  assert.equal(ticket.delivery, undefined);
  const unknown = h.start('peer');
  h.end('peer', undefined, '没有完成证明');
  assert.equal(unknown.status, 'idle');
  assert.equal(unknown.delivery, undefined);
});

test('返工必须说明原因，成功通知后才继续，旧版本和旧回复不能关单', async () => {
  let body;
  const h = setup(async (_sender, target, content) => {
    assert.equal(target, 'worker');
    body = content[0].text;
  });
  const ticket = h.start();
  h.end('worker', 'completed', '初稿');
  const initialVersion = ticket.reviewVersion;
  assert.equal((await h.decide(ticket, 'return', '  ')).error, 'invalid-review-reason');
  assert.equal(ticket.status, 'review');
  assert.equal((await h.decide(ticket, 'return', '请加验收说明')).dispatched, true);
  assert.equal(ticket.status, 'working');
  assert.match(body, /请加验收说明/);
  h.end('worker', 'completed', '普通结论');
  assert.notEqual(ticket.status, 'review');
  h.end('worker', 'completed', '修改稿\n' + body.split('\n').at(-1));
  assert.equal(ticket.status, 'review');
  assert.notEqual(ticket.reviewVersion, initialVersion);
  assert.equal((await h.decide(ticket, 'approve', '', { reviewVersion: initialVersion })).error, 'stale-review');
  assert.deepEqual(ticket.history.map(e => e.action), ['create', 'submit', 'return', 'submit']);
});

test('接手人下线时保持退回待分派，恢复不覆盖状态，移交时携带返工原因', async () => {
  const sent = [];
  const h = setup(async (_sender, id, content) => sent.push({ id, text: content[0].text }));
  const ticket = h.start();
  h.end('worker', 'completed', '初稿');
  h.fire('agent/disposed', { agent: { id: 'worker' } });
  assert.equal(ticket.status, 'review');
  const returned = await h.decide(ticket, 'return', '请重新核对数值');
  assert.equal(returned.status, 'returned');
  assert.equal(returned.dispatched, false);
  assert.equal(reconcileOpenWork(h.world), false);
  assert.equal(sent.length, 0);
  assert.equal((await handoverTicket(h.ctx, h.world, { workspace: cwd, ticketId: ticket.id, target: 'peer' })).ok, true);
  assert.equal(ticket.status, 'working');
  assert.match(sent[0].text, /验收退回原因：请重新核对数值/);
});
