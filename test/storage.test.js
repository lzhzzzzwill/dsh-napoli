import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWorkStore, reconcileOpenWork } from '../src/host/storage.js';
import { apply } from '../src/index.js';

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'napoli-work-store-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const makeTicket = (id, childId, rest = {}) => ({ id, childId, status: 'working', real: true, ...rest });

test('recovery distinguishes active, absent, handed-off, and closed work', () => {
  const tickets = {
    active: makeTicket('active', 'a', { endedAt: 1 }),
    absent: makeTicket('absent', 'gone'),
    handed: makeTicket('handed', 'old', { assignedTo: 'b' }),
    closed: makeTicket('closed', 'c', { status: 'done', note: 'keep' }),
    one: makeTicket('one', 'multi'), two: makeTicket('two', 'multi'),
  };
  const world = { tickets, live: { agents: {
    a: { status: 'running' }, b: { status: 'running' }, multi: { status: 'running' },
  } } };
  assert.equal(reconcileOpenWork(world), true);
  assert.equal(tickets.active.status, 'working');
  assert.equal(tickets.active.endedAt, undefined);
  assert.match(tickets.absent.note, /未查到负责人/);
  assert.equal(tickets.absent.status, 'idle');
  assert.equal(tickets.handed.status, 'idle');
  assert.match(tickets.handed.note, /回执/);
  assert.equal(tickets.one.status, 'idle');
  assert.equal(tickets.two.status, 'idle');
  assert.equal(tickets.closed.note, 'keep');
  assert.equal(reconcileOpenWork(world), false);
});

test('store coalesces changes, flushes latest state at dispose, and replaces atomically', async t => {
  const dir = await temp(t);
  let count = 0;
  const store = createWorkStore(dir, () => ({ count }));
  await store.load(() => false);
  assert.equal(store.status.warning, null);
  store.schedule();
  count = 1;
  await store.flush();
  count = 2;
  store.schedule();
  await store.close();
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'live.json'), 'utf8')), { count: 2 });
  assert.deepEqual(await readdir(dir), ['live.json']);
});

test('storage warns on failure and clears the warning after the next successful save', async t => {
  const parent = await temp(t);
  const dir = join(parent, 'not-a-directory');
  let writes = 0;
  const store = createWorkStore(dir, () => ({ number: ++writes }));
  await writeFile(dir, 'blocked', 'utf8');
  store.schedule();
  await store.flush();
  assert.match(store.status.warning, /未保存/);
  await rm(dir);
  store.schedule();
  await store.close();
  assert.equal(store.status.warning, null);
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'live.json'), 'utf8')), { number: 2 });
});

test('corrupt storage is not overwritten and appears as a side panel snapshot warning', async t => {
  const dir = await temp(t);
  const path = join(dir, 'live.json');
  await writeFile(path, '{ broken', 'utf8');
  const routes = new Map();
  const handlers = new Map();
  const ctx = {
    get() {},
    tools: { register() {} },
    webServer: { register(route) { routes.set(route.path, route); } },
    on(event, handler) { if (event === 'dispose') handlers.set(event, handler); },
  };
  await apply(ctx, {storeDir: dir});
  let snap;
  await routes.get('/api/dsh-napoli/state').handler({ method: 'GET', url: '/api/dsh-napoli/state' },
    { writeHead() {}, end(text) { snap = JSON.parse(text); } });
  assert.match(snap.storage.warning, /已暂停保存/);
  await handlers.get('dispose')();
  assert.equal(await readFile(path, 'utf8'), '{ broken');
});

test('plugin startup restores a persisted ticket against the live DSH roster', async t => {
  const dir = await temp(t);
  const routes = new Map();
  const handlers = new Map();
  await writeFile(join(dir, 'live.json'), JSON.stringify({
    version: 1, ticketSeq: 2,
    tickets: {
      T001: makeTicket('T001', 'active', { title: 'Running task' }),
      T002: makeTicket('T002', 'missing', { title: 'Missing task' }),
    },
  }));
  const ctx = {
    get(name) { return name === 'agents' ? { list: () => [{ id: 'active', status: 'running' }] } : undefined; },
    tools: { register() {} },
    webServer: { register(route) { routes.set(route.path, route); } },
    on(event, handler) { if (event === 'dispose') handlers.set(event, handler); },
  };
  await apply(ctx, {storeDir: dir});
  let snap;
  await routes.get('/api/dsh-napoli/state').handler({ method: 'GET', url: '/api/dsh-napoli/state' },
    { writeHead() {}, end(text) { snap = JSON.parse(text); } });
  assert.equal(snap.tickets.find(x => x.id === 'T001').status, 'working');
  assert.match(snap.tickets.find(x => x.id === 'T002').note, /未查到负责人/);
  await handlers.get('dispose')();
  assert.equal(JSON.parse(await readFile(join(dir, 'live.json'), 'utf8')).tickets.T002.status, 'idle');
});
