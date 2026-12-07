import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/core/world.js';
import { dispatchWork } from '../src/host/dispatch.js';
import { liveSnapshot } from '../src/host/roster.js';
import { bindSeat, hydrateWork, rememberSeat, seatMemory, seatOf, serializeWork } from '../src/host/work.js';

function makeWorld() {
  const world = createWorld();
  world.live = { available: true, agents: {}, seq: 0 };
  return world;
}

test('岗位记忆和绑定按工作区保留，旧版无范围记录不会被使用', () => {
  const world = makeWorld();
  hydrateWork(world, {
    version: 1,
    tickets: {},
    seats: { qa: { childId: 'legacy', memory: [{ title: 'unattributed' }] } },
  });
  bindSeat(world, 'qa', 'a', 'A 测试', '/example/a');
  bindSeat(world, 'qa', 'b', 'B 测试', '/example/b');
  rememberSeat(world, 'qa', { title: 'A 项目摘要' }, '/example/a/');
  rememberSeat(world, 'qa', { title: 'B 项目摘要' }, '/example/b');
  rememberSeat(world, 'qa', { title: '未知项目摘要' });
  const restored = makeWorld();
  assert.equal(hydrateWork(restored, JSON.parse(JSON.stringify(serializeWork(world)))), true);
  assert.equal(seatOf(restored, 'qa', '/example/a/').childId, 'a');
  assert.equal(seatOf(restored, 'qa', '/example/b').childId, 'b');
  assert.deepEqual(seatMemory(restored, 'qa', '/example/a').map(m => m.title), ['A 项目摘要']);
  assert.deepEqual(seatMemory(restored, 'qa', '/example/b').map(m => m.title), ['B 项目摘要']);
  assert.deepEqual(seatMemory(restored, 'qa'), []);
  assert.equal(serializeWork(restored).seats.qa.childId, 'legacy');
  assert.deepEqual(liveSnapshot(restored, '/example/b').seats.map(s => s.memory[0].title), ['B 项目摘要']);
  assert.deepEqual(liveSnapshot(restored, null).seats, []);
});

test('同一岗位切到 B 项目不复用 A 的会话和摘要，A 内仍可复用', async () => {
  const world = makeWorld();
  const a = '/example/a', b = '/example/b';
  world.live.agents['a-child'] = { id: 'a-child', cwd: a };
  bindSeat(world, 'qa', 'a-child', 'A 测试', a);
  rememberSeat(world, 'qa', { title: 'A-SECRET', result: 'completed' }, a);
  const parentCwd = new Map([['a-root', a], ['b-root', b]]);
  const agents = { list: () => [{ id: 'a-root' }, { id: 'b-root' }] };
  const sessions = { get: id => ({ header: { cwd: parentCwd.get(id) } }) };
  const spawned = [], prompted = [];
  const subagents = {
    getProvider: () => ({ name: 'spawn' }),
    startActivation: async spec => {
      spawned.push(spec);
      return { childId: 'spawn-' + spawned.length };
    },
    prompt: async spec => { prompted.push(spec); },
  };
  const ctx = { get: key => ({ agents, sessions, subagents })[key] };
  const inB = await dispatchWork(ctx, world, { role: 'qa', prompt: '在 B 验收', workspace: b + '/' });
  assert.equal(inB.ok, true);
  assert.equal(spawned[0].parent.id, 'b-root');
  assert.doesNotMatch(spawned[0].prompt[0].text, /A-SECRET/);
  assert.equal(prompted.length, 0);
  const inA = await dispatchWork(ctx, world, { role: 'qa', prompt: '在 A 验收', workspace: a });
  assert.equal(inA.reused, true);
  assert.equal(prompted[0].childSessionId, 'a-child');
  assert.match(prompted[0].content[0].text, /A-SECRET/);
  const all = await dispatchWork(ctx, world, { role: 'qa', prompt: '全部工作区未锁定', workspace: null });
  assert.equal(all.ok, true);
  assert.equal(spawned.length, 2);
  assert.doesNotMatch(spawned[1].prompt[0].text, /A-SECRET/);
});
