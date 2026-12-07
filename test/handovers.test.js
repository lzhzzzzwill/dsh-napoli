import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld } from '../src/core/world.js';
import { mountBridge } from '../src/host/bridge.js';
import { handoverTicket } from '../src/host/talk.js';

function setup(send) {
  const sessions = { get: id => ({ header: { id, cwd: '/p', origin: 'subagent', parentSession: 'root' } }) };
  const members = ['root', 'a', 'b', 'c'].map(id => ({ id }));
  const sent = [];
  const services = {
    sessions,
    agents: { get: id => members.find(a => a.id === id), list: () => members, currentInitiator: () => members[0] },
    subagents: { sendMessage: async (_sender, to, content) => {
      const marker = content[0].text.split('\n').at(-1);
      sent.push({ to, marker });
      return send?.(to, marker);
    } },
  };
  const handlers = new Map();
  const ctx = { get: key => services[key], on: (key, handler) => handlers.set(key, handler) };
  const world = createWorld();
  mountBridge(ctx, world);
  const fire = (name, ...args) => handlers.get(name)?.(...args);
  const start = id => {
    fire('subagent/start', { id, parentSessionId: 'root', name: id, prompt: { text: '复核任务' } });
    return Object.values(world.tickets).at(-1);
  };
  const receipt = (id, marker) => fire('session/event', { id }, { type: 'assistant/message', data: {
    content: [{ type: 'text', text: '已核对并交付' }, { type: 'text', text: marker }],
  } });
  const move = (ticket, target) => handoverTicket(ctx, world, { ticketId: ticket.id, target, workspace: '/p' });
  return { fire, sent, start, receipt, move, world };
}

test('接手人凭当前工单回执结单，原执行人退出不影响，接手人的自有工单不被误关', async () => {
  const h = setup();
  const ticket = h.start('a');
  const unrelated = h.start('b');
  assert.equal((await h.move(ticket, 'b')).ok, true);
  const marker = h.sent[0].marker;
  assert.match(marker, /^\[napoli:complete:T001:[a-f0-9]{16}\]$/);
  h.receipt('a', marker);
  h.fire('agent/disposed', { agent: { id: 'a' } });
  h.fire('subagent/end', { id: 'a' });
  assert.equal(ticket.status, 'working');
  assert.equal(ticket.childId, 'a');
  h.receipt('b', '普通工作结果，没有结单回执');
  assert.equal(ticket.status, 'working');
  h.receipt('b', marker);
  h.receipt('b', marker);
  assert.equal(ticket.status, 'review');
  assert.equal(ticket.completionSummary, '已核对并交付');
  assert.equal(unrelated.status, 'working');
  assert.deepEqual(ticket.history.slice(-2).map(x => x.action), ['handover', 'submit']);
  h.fire('subagent/end', { id: 'b', stopReason: 'completed' });
  assert.equal(unrelated.status, 'idle');
  assert.match(unrelated.note, /尚未确认/);
});

test('接手人普通结束只收自己的工单，转手后旧回执失效', async () => {
  const h = setup();
  const ticket = h.start('a');
  const unrelated = h.start('b');
  await h.move(ticket, 'b');
  const stale = h.sent[0].marker;
  await h.move(ticket, 'c');
  await h.move(ticket, 'b');
  h.receipt('b', stale);
  assert.equal(ticket.status, 'working');
  h.fire('subagent/end', { id: 'b', stopReason: 'completed' });
  assert.equal(unrelated.status, 'review');
  assert.equal(ticket.status, 'idle');
  assert.match(ticket.note, /尚未收到/);
  h.fire('subagent/end', { id: 'b', lastAssistantMessage: [{ type: 'text', text: h.sent.at(-1).marker }] });
  assert.equal(ticket.status, 'review');
});

test('投递回调返回前接手人已交付：只在成功投递后记移交和结单', async () => {
  const h = setup((to, marker) => h.receipt(to, marker));
  const ticket = h.start('a');
  assert.equal((await h.move(ticket, 'b')).ok, true);
  assert.equal(ticket.status, 'review');
  assert.deepEqual(ticket.history.slice(-2).map(x => x.action), ['handover', 'submit']);
});
