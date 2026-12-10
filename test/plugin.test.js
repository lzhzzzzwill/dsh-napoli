/**
 * 插件接线层测试：不需要真的 DSH，用一个假的 ctx 跑 apply()。
 *
 * 覆盖三件事：
 *   1. 4 个工具注册成功，参数是 registry 认的 JSON Schema；
 *   2. 侧边栏页面用的 /state 路由能返回快照；
 *   3. /act 的 step 与 ticket 两种操作真的改了世界。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../src/index.js';
import { readSessionContext } from '../src/host/context.js';

function makeCtx({ services = {} } = {}) {
  const tools = [];
  const routes = new Map();
  const handlers = new Map();
  const ctx = {
    logger: { info() {}, warn() {} },
    effect(run) {
      run();
    },
    get(name) {
      return services[name];
    },
    on(name, handler) {
      const list = handlers.get(name) ?? [];
      list.push(handler);
      handlers.set(name, list);
      return () => {
        handlers.set(name, (handlers.get(name) ?? []).filter((fn) => fn !== handler));
      };
    },
    tools: {
      register(definition) {
        tools.push(definition);
        return () => {};
      },
    },
    webServer: {
      register(route) {
        routes.set(route.path, route);
        return () => {};
      },
    },
  };
  return { ctx, tools, routes, handlers };
}

/** 用最小的请求/响应替身调用一条路由。 */
function callRoute(route, { method = 'GET', body, url } = {}) {
  return new Promise((resolve) => {
    const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body))];
    const req = {
      method,
      url: url ?? route.path,
      on(event, handler) {
        if (event === 'data') chunks.forEach((chunk) => handler(chunk));
        if (event === 'end') handler();
        return req;
      },
      destroy() {},
    };
    let status = 0;
    const res = {
      writeHead(code) {
        status = code;
      },
      end(payload) {
        resolve({ status, json: payload ? JSON.parse(payload) : null });
      },
    };
    route.handler(req, res);
  });
}

test('只注册真实可用的工具，模拟工具已下线', async () => {
  const { ctx, tools } = makeCtx();
  await apply(ctx, { seed: 1, storeDir: null });

  assert.deepEqual(tools.map((t) => t.name).sort(), ['office_dispatch', 'office_status', 'office_talk']);
  const status = tools.find((t) => t.name === 'office_status');
  assert.deepEqual(status.parameters.properties, {});
  const dispatch = tools.find((t) => t.name === 'office_dispatch');
  assert.deepEqual(dispatch.parameters.required, ['prompt']);
  assert.ok(!tools.some((t) => t.name === 'office_act' || t.name === 'office_step'));
});

test('技能库按工作区读取 DSH 摘要，只记录成功加载的技能', async () => {
  const lookedUp = [];
  const { ctx, routes, handlers } = makeCtx({ services: {
    sessions: { get: id => ({ header: { id, cwd: id === 'a' ? '/projects/a' : '/projects/b' } }) },
    skills: { async snapshot({ cwd }) {
      lookedUp.push(cwd);
      return { complete: cwd !== '/projects/b', skills: [{
        name: 'code-review', description: '检查变更', source: 'project-agents', provider: 'local',
        invocation: { modelInvocable: true, userInvocable: false }, content: 'not browser data', path: '/private/file',
      }] };
    } },
  } });
  await apply(ctx, { storeDir: null });
  const fire = (name, ...args) => handlers.get(name).forEach(fn => fn(...args));
  const route = routes.get('/api/dsh-napoli/skills');
  const read = async (cwd) => (await callRoute(route, { url: route.path + '?workspace=' + encodeURIComponent(cwd) })).json;
  for (const id of ['a','b']) fire('agent/created', { agent: { id } });
  for (const id of ['a','b']) {
    fire('session/event', { id }, { type: 'tool/call', data: { name: 'skill', callId: '1', arguments: '{"name":"code-review"}' } });
    fire('session/event', { id }, { type: 'tool/result', data: { message: { isError: id === 'b', source: { callId: '1' } } } });
  }
  const a = await read('/projects/a');
  const b = await read('/projects/b');
  assert.equal(a.status, 'ready');
  assert.equal(b.status, 'partial');
  assert.ok(Number.isFinite(a.items[0].lastUsedAt));
  assert.equal(a.recentAt, a.items[0].lastUsedAt);
  assert.equal(a.items[0].model, true);
  assert.equal(a.items[0].user, false);
  assert.equal(b.items[0].lastUsedAt, null);
  assert.equal('content' in a.items[0] || 'path' in a.items[0], false);
  assert.equal((await read('/unlisted/path')).status, 'unknown-scope');
  assert.deepEqual(lookedUp, ['/projects/a','/projects/b']);
});

test('/state 返回可直接渲染的快照', async () => {
  const { ctx, routes } = makeCtx();
  await apply(ctx, { seed: 7, storeDir: null });

  const state = routes.get('/api/dsh-napoli/state');
  assert.ok(state, 'state 路由已注册');
  assert.equal(state.kind, 'exact');

  const { status, json } = await callRoute(state);
  assert.equal(status, 200);
  assert.equal(json.ok, true);
  assert.equal(json.employees.length, 5);
  assert.equal(json.meta.day, 1);
  assert.equal(json.meta.clock, '09:00');
  assert.ok(Array.isArray(json.tickets));
  assert.ok(Array.isArray(json.events));
  // 工位几何是页面画平面图的唯一来源：缺了它，视觉只能退回一排卡片
  assert.equal(json.stations.length, 8);
  for (const station of json.stations) {
    assert.equal(typeof station.id, 'string');
    assert.equal(station.grid.length, 2);
    assert.ok(Number.isInteger(station.grid[0]) && Number.isInteger(station.grid[1]));
    assert.ok(Array.isArray(station.props));
  }
  for (const emp of json.employees) assert.equal(typeof emp.station, 'string');
  for (const emp of json.employees) {
    assert.equal(typeof emp.name, 'string');
    assert.ok(emp.mood >= 0 && emp.mood <= 100);
    assert.ok(emp.stamina >= 0 && emp.stamina <= 100);
  }
});

test('/act 的模拟入口已下线（410），不再捏造工单', async () => {
  const { ctx, routes } = makeCtx();
  await apply(ctx, { seed: 7, storeDir: null });
  const act = routes.get('/api/dsh-napoli/act');

  const { status, json } = await callRoute(act, { method: 'POST', body: { kind: 'ticket', title: '假工单' } });
  assert.equal(status, 410);
  assert.equal(json.error, 'simulation-retired');

  const state = await callRoute(routes.get('/api/dsh-napoli/state'));
  assert.equal(state.json.tickets.length, 0, '页面不能再凭空造工单');
});

test('真实 agent 事件会进名册、进化办公室事件流', async () => {
  const sessions = {
    get(id) {
      if (id === 'sess-root') return { header: { id, createdAt: 1 } };
      if (id === 'sess-child') {
        return { header: { id, createdAt: 2, origin: 'subagent', parentSession: 'sess-root', agentPreset: 'reviewer' } };
      }
      return undefined;
    },
  };
  const { ctx, routes, handlers } = makeCtx({ services: { sessions } });
  await apply(ctx, { seed: 5, storeDir: null });

  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));

  fire('agent/created', { agent: { id: 'sess-root' }, source: 'startup' });
  fire('agent/created', { agent: { id: 'sess-child' }, source: 'startup' });
  fire('subagent/start', {
    childSessionId: 'sess-child',
    parentSessionId: 'sess-root',
    prompt: { content: [{ type: 'text', text: '看看这段 diff' }] },
  });
  fire('agent/status', { agent: { id: 'sess-child' }, status: 'running' });
  fire('agent/inbox/inserted', {
    agent: { id: 'sess-child' },
    message: { content: [{ type: 'text', text: '顺手把测试也补上' }] },
  });

  const state = routes.get('/api/dsh-napoli/state');
  const { json } = await callRoute(state);

  assert.equal(json.live.available, true);
  assert.equal(json.live.agents.length, 2);
  const root = json.live.agents.find((a) => a.id === 'sess-root');
  const child = json.live.agents.find((a) => a.id === 'sess-child');
  assert.equal(root.realName, '主智能体');
  assert.notEqual(root.name, root.realName);
  assert.ok(['S1', 'S2', 'S3', 'S5', 'S6'].includes(root.station), '老板桌空着时员工坐员工桌');
  assert.equal(child.name, 'reviewer', '会话头的 agentPreset 就是工牌上的名字');
  assert.ok(['S1', 'S2', 'S3', 'S5', 'S6'].includes(child.station));
  assert.notEqual(root.station, child.station, '两个人不会坐同一张桌子');
  assert.equal(child.status, 'running');
  assert.equal(child.parent, 'sess-root');

  const texts = json.events.map((e) => e.text).join('\n');
  assert.ok(texts.includes('reviewer 上工了'), texts);
  assert.ok(texts.includes('把活放进 reviewer 的文件筐'), texts);
  assert.ok(texts.includes('收到一张便签'), texts);

  // 下班：名册移除，工位释放
  fire('agent/disposed', { agent: { id: 'sess-child' } });
  fire('agent/created', { agent: { id: 'sess-next' }, source: 'startup' });
  const after = await callRoute(state);
  const ids = after.json.live.agents.map((a) => a.id);
  assert.deepEqual(ids.sort(), ['sess-next', 'sess-root']);
  const next = after.json.live.agents.find((a) => a.id === 'sess-next');
  assert.ok(['S1', 'S2', 'S3', 'S5', 'S6'].includes(next.station), '空出来的工位会被下一个智能体占用');
});

test('动作层：工具调用会改工位上的动作，关键动作冒气泡', async () => {
  const sessions = {
    get(id) {
      if (id === 'sess-child') return { header: { id, origin: 'subagent', parentSession: 'sess-root', agentPreset: 'writer' } };
      return undefined;
    },
  };
  const { ctx, routes, handlers } = makeCtx({ services: { sessions } });
  await apply(ctx, { seed: 9, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  const state = routes.get('/api/dsh-napoli/state');
  const staffOf = async () => {
    const { json } = await callRoute(state);
    return json.live.agents.find((a) => a.id === 'sess-child');
  };

  fire('agent/created', { agent: { id: 'sess-child' }, source: 'startup' });

  // 写文件 → 打字，普通动作不冒泡
  fire('session/event', { id: 'sess-child' }, { type: 'tool/call', data: { name: 'edit' } });
  let staff = await staffOf();
  assert.equal(staff.action, '打字');
  assert.equal(staff.tool, 'edit');
  assert.equal(staff.bubble, null);

  // 命令行 → 敲命令
  fire('session/event', { id: 'sess-child' }, { type: 'tool/call', data: { name: 'bash' } });
  staff = await staffOf();
  assert.equal(staff.action, '敲命令');

  // 问用户 → 举牌等人，而且要冒气泡
  fire('session/event', { id: 'sess-child' }, { type: 'tool/call', data: { name: 'ask_user' } });
  staff = await staffOf();
  assert.equal(staff.action, '举牌等人');
  assert.equal(staff.bubble.text, '在等人回答', '气泡要说人话，不是工具名');

  // 收工：状态回 idle，动作清空，气泡留一句"做完了"
  fire('session/event', { id: 'sess-child' }, { type: 'turn/end', data: {} });
  staff = await staffOf();
  assert.equal(staff.status, 'idle');
  assert.equal(staff.action, '');
  assert.equal(staff.bubble.text, '做完了');
});

test('工位灯跟踪并行调用，交接使用真实父子会话，岗位与工具契约沿用办公室', async () => {
  const { ctx, routes, handlers, tools } = makeCtx();
  await apply(ctx, { storeDir: null });
  const fire = (type, ...args) => handlers.get(type).forEach(fn => fn(...args));
  const state = async () => (await callRoute(routes.get('/api/dsh-napoli/state'))).json;
  fire('agent/created', { agent: { id: 'lead' } });
  fire('agent/created', { agent: { id: 'kid' } });
  const event = (type, data) => fire('session/event', { id: 'kid' }, { type, data });
  const active = async () => (await state()).live.agents.find(a => a.id === 'kid').deviceActive;
  event('tool/call', { name: 'edit', callId: 'a' });
  event('tool/ptc-dispatch-start', { name: 'read', subCallId: 'b' });
  event('tool/result', { message: { source: { callId: 'a' } } });
  assert.equal(await active(), true);
  event('tool/ptc-dispatch', { subCallId: 'b' });
  assert.equal(await active(), false);
  event('tool/call', { name: 'bash', callId: 'c' });
  event('turn/end', {});
  assert.equal(await active(), false);
  fire('subagent/start', { childSessionId: 'kid', parentSessionId: 'lead', name: 'reviewer' });
  fire('subagent/end', { childSessionId: 'kid', stopReason: 'completed' });
  const transfers = (await state()).events.filter(e => e.type === 'handover');
  assert.deepEqual(transfers.map(e => [e.from, e.to]), [['lead', 'kid'], ['kid', 'lead']]);
  assert.ok(transfers.every(e => e.at > 0));
  const dispatch = tools.find(t => t.name === 'office_dispatch');
  assert.deepEqual(dispatch.parameters.properties.role.enum, ['secretary', 'planner', 'dev', 'tester', 'janitor', 'lead', 'product', 'design', 'frontend', 'backend', 'qa', 'growth', 'finance']);
});

test('动作层：插件加载时就活着的 agent 会被收编进名册', async () => {
  // 模拟"插件晚于 agent 创建才加载"：created 事件早就过去了
  const agents = { list: () => [{ id: 'sess-old' }] };
  const sessions = { get: (id) => (id === 'sess-old' ? { header: { id, agentPreset: 'old-timer' } } : undefined) };
  const { ctx, routes } = makeCtx({ services: { sessions, agents } });
  await apply(ctx, { seed: 3, storeDir: null });

  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  const staff = json.live.agents.find((a) => a.id === 'sess-old');
  assert.ok(staff, '已存在的 agent 应该在名册里');
  assert.equal(staff.name, 'old-timer');
  assert.equal(staff.station, 'S1', '老板桌空着时，第一个员工坐 S1');
});

test('按工作区过滤：只看当前工作区，坐不下的站过道', async () => {
  const cwdOf = {
    a1: '/w/proj-a', a2: '/w/proj-a', a3: '/w/proj-a',
    a4: '/w/proj-a', a5: '/w/proj-a', a6: '/w/proj-a', a7: '/w/proj-a',
    b1: '/w/proj-b',
  };
  const sessions = { get: (id) => (cwdOf[id] ? { header: { id, cwd: cwdOf[id] } } : undefined) };
  // currentInitiator 模拟"正在跟你对话的就是 a1"：工具一调用，boss 座位和工作区范围都会跟着它走
  const agents = { list: () => Object.keys(cwdOf).map((id) => ({ id })), currentInitiator: () => ({ id: 'a1' }) };
  const titles = { a1:'MOF知识图谱与大模型规划', a7:'DSH 插件下一步工作' };
  const sessionTitle = { get:session => ({ title:titles[session.id] }) };
  const { ctx, tools, routes } = makeCtx({ services: { sessions, agents, sessionTitle } });
  await apply(ctx, { seed: 4, storeDir: null });

  const state = routes.get('/api/dsh-napoli/state');

  // 还没人跟办公室说话：看全部，8 个 agent，5 张员工桌 + 3 个过道
  let { json } = await callRoute(state);
  assert.equal(json.live.scoped, false);
  assert.equal(json.live.agents.length, 5);
  assert.equal(json.live.aisle.length, 3);
  assert.equal(json.live.workspaces.length, 2);
  const names = new Map([...json.live.agents, ...json.live.aisle].map(a => [a.id, a.name]));

  // 调一次办公工具：a1 坐老板桌，范围收到 proj-a
  await tools.find((t) => t.name === 'office_status').execute({});

  ({ json } = await callRoute(state));
  assert.equal(json.live.scoped, true);
  assert.equal(json.live.scope, '/w/proj-a');
  const all = [...json.live.agents, ...json.live.aisle];
  for (const [id,title] of Object.entries(titles)) {
    const member = all.find(a => a.id === id);
    assert.equal(member.name, names.get(id));
    assert.notEqual(member.name, title);
    assert.equal(member.realName, title);
    assert.equal(member.role, null);
  }
  assert.ok(json.live.agents.some((a) => a.station === 'S0' && a.id === 'a1'), '对话中的 agent 坐老板桌');
  assert.equal(all.length, 7, 'proj-b 的人被过滤掉了');
  assert.ok(!all.some((a) => a.id === 'b1'), '另一个工作区的人不该出现');
  assert.equal(json.live.agents.filter((a) => a.station !== 'S0').length, 5, '5 张员工桌坐满');
  assert.equal(json.live.aisle.length, 1, '多出来的一个站过道');

  // 显式切换工作区：?workspace= 覆盖，?all=1 看全部
  const other = await callRoute(state, { url: '/api/dsh-napoli/state?workspace=/w/proj-b' });
  assert.equal(other.json.live.scope, '/w/proj-b');
  assert.deepEqual([...other.json.live.agents, ...other.json.live.aisle].map((a) => a.id), ['b1']);
  const everything = await callRoute(state, { url: '/api/dsh-napoli/state?all=1' });
  assert.equal(everything.json.live.scoped, false);
  assert.equal((await callRoute(state)).json.live.scope, '/w/proj-a', '查看其它工作区后仍能跟随当前会话');
});

test('办公室素材通过插件路由提供，图集尺寸与帧索引一致', async () => {
  const { ctx, routes } = makeCtx();
  await apply(ctx, { storeDir: null });
  for (const [name, width, height] of [['room', 480, 246], ['napoli-office', 600, 360], ['desks', 76 * 7, 46], ['characters', 160, 5760], ['characters-v2', 40 * 4 * 8, 40 * 9 * 3]]) {
    const route = routes.get('/api/dsh-napoli/art/' + name + '.png');
    route.handler({ method: 'GET' }, {
      writeHead(code, headers) {
        assert.equal(code, 200);
        assert.equal(headers['content-type'], 'image/png');
      },
      end(image) {
        assert.equal(image.toString('ascii', 1, 4), 'PNG');
        assert.equal(image.readUInt32BE(16), width);
        assert.equal(image.readUInt32BE(20), height);
      },
    });
  }
});

test('派活 = 真工单：子智能体生命周期驱动工单状态', async () => {
  const sessions = {
    get: (id) => ({ header: { id, origin: 'subagent', parentSession: 'root', cwd: '/w/proj' } }),
  };
  const { ctx, routes, handlers } = makeCtx({ services: { sessions } });
  await apply(ctx, { seed: 2, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  const state = routes.get('/api/dsh-napoli/state');

  fire('agent/created', { agent: { id: 'root' } });
  fire('agent/created', { agent: { id: 'kid1' } });
  fire('subagent/start', {
    childSessionId: 'kid1',
    parentSessionId: 'root',
    name: 'reviewer',
    prompt: { content: [{ type: 'text', text: '检查 client.js 的渲染' }] },
  });

  let { json } = await callRoute(state);
  assert.equal(json.tickets.length, 1, '派一次活就有一张真工单');
  let t = json.tickets[0];
  assert.equal(t.real, true);
  assert.equal(t.status, 'working');
  assert.equal(t.role, 'tester', '名字/正文里的 review 推断成测试岗');
  assert.equal(t.title, '检查 client.js 的渲染', `工单标题写任务，不写人名：${t.title}`);
  assert.equal(t.owner, 'kid1', '工单挂在真实的子会话上');

  // 子智能体干活：最近动作写进工单，收工后状态变 idle
  fire('session/event', { id: 'kid1' }, { type: 'tool/call', data: { name: 'grep' } });
  fire('session/event', { id: 'kid1' }, { type: 'turn/end', data: {} });
  ({ json } = await callRoute(state));
  t = json.tickets[0];
  assert.equal(t.lastAction, 'grep');
  assert.equal(t.status, 'idle');

  // 交回结果：工单等待用户验收
  fire('subagent/end', { childSessionId: 'kid1', status: 'completed' });
  ({ json } = await callRoute(state));
  t = json.tickets[0];
  assert.equal(t.status, 'review');
  assert.equal(t.progress, 100);
  assert.ok(t.delivery.submittedAt >= t.startedAt);
  assert.equal(t.endedAt, null);
  const act = routes.get('/api/dsh-napoli/act');
  const approve = version => callRoute(act, {
    method: 'POST', body: { kind: 'review', ticketId: t.id, decision: 'approve', reviewVersion: version, workspace: '/w/proj' },
  });
  assert.equal((await approve('old-version')).status, 409);
  const accepted = await approve(t.reviewVersion);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json.state.tickets[0].status, 'done');
  assert.equal((await approve(t.reviewVersion)).status, 409);
});

test('/act 只保留清空操作，其余写操作仍是 410', async () => {
  const sessions = { get: (id) => ({ header: { id, origin: 'subagent', parentSession: 'root', cwd: '/w/p' } }) };
  const { ctx, routes, handlers } = makeCtx({ services: { sessions } });
  await apply(ctx, { seed: 6, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  const act = routes.get('/api/dsh-napoli/act');
  const state = routes.get('/api/dsh-napoli/state');

  fire('agent/created', { agent: { id: 'kid' } });
  fire('subagent/start', { childSessionId: 'kid', parentSessionId: 'root', name: 'dev-fix', prompt: { content: [{ type: 'text', text: '修复登录页的错别字' }] } });
  assert.equal((await callRoute(state)).json.tickets.length, 1);

  const reset = await callRoute(act, { method: 'POST', body: { kind: 'reset' } });
  assert.equal(reset.status, 200);
  assert.equal((await callRoute(state)).json.tickets.length, 0, '清空是真清空');

  const rejected = await callRoute(act, { method: 'POST', body: { kind: 'step', turns: 1 } });
  assert.equal(rejected.status, 410);
});

test('派活走 subagent 服务：认 provider、挑父 agent、生成真工单', async () => {
  const started = [];
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/proj-a', origin: 'subagent', parentSession: 'root' } }) };
  const agents = {
    list: () => [{ id: 'agent-root' }],
    get: (id) => (id === 'agent-root' ? { id } : undefined),
    currentInitiator: () => ({ id: 'agent-root' }),
  };
  const subagents = {
    // 前两个候选名不存在，第三个才有 —— 验证候选表逻辑
    getProvider: (name) => (name === 'process' ? { name: 'process' } : undefined),
    startActivation: async (spec) => {
      started.push(spec);
      // 真 provider 会在这里发 subagent/start；测试里手动补发
      return { childId: 'kid-42', name: 'kid', result: Promise.resolve({}) };
    },
  };
  const { ctx, tools, routes, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 8, storeDir: null });

  const dispatch = tools.find((t) => t.name === 'office_dispatch');
  const out = await dispatch.execute({ prompt: '统计 src 行数', name: 'counter' });
  assert.match(out.text, /派出去了/);

  assert.equal(started.length, 1);
  const spec = started[0];
  assert.equal(spec.provider, 'process', '候选表里第一个存在的 provider');
  assert.equal(spec.parent.id, 'agent-root', '父 agent 取当前对话的那个');
  assert.equal(spec.delivery, 'parent');
  assert.match(spec.prompt[0].text, /统计 src 行数$/, '任务正文原样在末尾');
  assert.equal(spec.name, 'counter');

  // 真 provider 会发 subagent/start：这里补发，工单应该出现
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  fire('agent/created', { agent: { id: 'kid-42' } });
  fire('subagent/start', { childSessionId: 'kid-42', parentSessionId: 'agent-root', name: 'counter', prompt: { content: [{ type: 'text', text: '统计 src 行数' }] } });
  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  assert.equal(json.tickets.length, 1);
  assert.equal(json.tickets[0].owner, 'kid-42');
});

test('派活失败时给出明确原因，不假装成功', async () => {
  const { ctx, tools } = makeCtx(); // 没有 subagents 服务
  await apply(ctx, { seed: 10, storeDir: null });
  const dispatch = tools.find((t) => t.name === 'office_dispatch');
  const out = await dispatch.execute({ prompt: '随便干点什么' });
  assert.match(out.text, /没有 subagent 服务/);
});

/** 起一次真派活，返回发给 startActivation 的 spec；工作区由 sessions 里的 cwd 决定。 */
async function dispatchWithWorkspace(cwd) {
  const started = [];
  const sessions = { get: () => ({ header: { id: 'agent-root', cwd } }) };
  const agents = {
    list: () => [{ id: 'agent-root' }],
    get: () => ({ id: 'agent-root' }),
    currentInitiator: () => ({ id: 'agent-root' }),
  };
  const subagents = {
    getProvider: () => ({ name: 'spawn' }),
    startActivation: async (spec) => {
      started.push(spec);
      return { childId: 'kid-1', result: Promise.resolve({}) };
    },
  };
  const { ctx, tools } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 20, storeDir: null });
  const out = await tools.find((t) => t.name === 'office_dispatch').execute({ prompt: '数一下 README 多少行' });
  assert.match(out.text, /派出去了/, '派活本身要成功');
  assert.equal(started.length, 1);
  return started[0];
}

test('工作区目录还在时，派活仍然显式带上 cwd', async () => {
  const spec = await dispatchWithWorkspace(process.cwd());
  assert.equal(spec.cwd, process.cwd());
});

test('范围指向已不存在的目录时，派活不把死路径当子任务 cwd', async () => {
  // 回归：~/Desktop/demo 被删掉后，办公室范围一直停在那个路径上，
  // 派活把死路径当 cwd 发出去，DSH 在最后一步拒掉：working-directory: directory does not exist
  const spec = await dispatchWithWorkspace('/w/deleted-workspace-not-here');
  assert.equal('cwd' in spec, false, '死目录不能出现在 cwd 里，改为继承父会话');
});

test('子 agent 先下线、subagent/end 后到：工单仍然要收', async () => {
  const sessions = { get: (id) => ({ header: { id, origin: 'subagent', parentSession: 'root', cwd: '/w/p' } }) };
  const { ctx, routes, handlers } = makeCtx({ services: { sessions } });
  await apply(ctx, { seed: 12, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  const state = routes.get('/api/dsh-napoli/state');

  // 契约：SubagentRunInfo.id 才是子会话 id
  fire('agent/created', { agent: { id: 'kid-9' } });
  fire('subagent/start', { id: 'kid-9', parentSessionId: 'root', provider: 'spawn', local: true });
  assert.equal((await callRoute(state)).json.tickets.length, 1);

  fire('agent/disposed', { agent: { id: 'kid-9' } });
  fire('subagent/end', { id: 'kid-9', parentSessionId: 'root', stopReason: 'completed' });

  const { json } = await callRoute(state);
  assert.equal(json.tickets[0].status, 'review', '名册里没人了也要保留交付待验收');
  assert.equal(json.tickets[0].progress, 100);
});

test('岗位是显式分配的：指定 role 就不再靠关键词猜', async () => {
  const started = [];
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/proj-a' } }) };
  const agents = { list: () => [{ id: 'agent-root' }], get: (id) => ({ id }), currentInitiator: () => ({ id: 'agent-root' }) };
  const subagents = {
    getProvider: () => ({ name: 'spawn' }),
    startActivation: async (spec) => {
      started.push(spec);
      return { childId: 'kid-role', name: 'kid' };
    },
  };
  const { ctx, tools, routes, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 11, storeDir: null });

  const dispatch = tools.find((t) => t.name === 'office_dispatch');
  // 正文里没有任何"测试/review"关键词，只有显式 role
  await dispatch.execute({ prompt: '看看这个改动行不行', name: 'checker', role: 'tester' });

  const spec = started[0];
  assert.match(spec.prompt[0].text, /你是这个团队的测试/, '岗位人设写进了子 agent 的 prompt');
  assert.equal(spec.label, '测试 · checker', '编排视图里的标签带上岗位和名字');
  assert.match(spec.prompt[0].text, /看看这个改动行不行/, '任务本身还在');

  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  fire('agent/created', { agent: { id: 'kid-role' } });
  fire('subagent/start', { id: 'kid-role', parentSessionId: 'agent-root' });

  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  const ticket = json.tickets[0];
  assert.equal(ticket.role, 'tester');
  assert.equal(ticket.roleLabel, '测试', '页面显示中文岗位名');
  assert.equal(ticket.title, '看看这个改动行不行', '工单标题写任务，不写人名');
  assert.equal(json.live.agents.find((a) => a.id === 'kid-role').name, 'checker', '人名在名册上');
});

test('派给后端的任务带岗位职责，占用 S4，同岗位的其他成员在过道可见', async () => {
  let activation;
  const services = {
    agents: { list: () => [{ id: 'lead' }], get: id => ({ id }), currentInitiator: () => ({ id: 'lead' }) },
    subagents: {
      getProvider: () => ({ name: 'spawn' }),
      startActivation: async spec => { activation = spec; return { childId: 'server' }; },
    },
  };
  const { ctx, tools, handlers, routes } = makeCtx({ services });
  await apply(ctx, { storeDir: null });
  const fire = (name, ...args) => handlers.get(name).forEach(fn => fn(...args));
  await tools.find(t => t.name === 'office_dispatch').execute({ prompt: '实现订单查询', role: 'backend' });
  fire('subagent/start', { id: 'server', parentSessionId: 'lead' });
  fire('subagent/start', { id: 'other', parentSessionId: 'lead', name: '后端工程师' });
  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  assert.match(activation.prompt[0].text, /后端工程师.*接口契约/s);
  assert.equal(json.team.backend.station, 'S4');
  const seated = json.live.agents.find(a => a.station === 'S4');
  assert.equal(seated.role, 'backend');
  assert.ok(json.live.aisle.some(a => a.role === 'backend' && a.id !== seated.id));
  assert.equal(json.tickets.find(t => t.owner === 'server').roleLabel, '后端工程师');
});

test('财务岗按工作区和计费时段核算，子会话的继承部分与已入库会话不重复收费', async () => {
  const { createFinance } = await import('../src/host/finance.js');
  const route = { type: 'request/header', data: { header: { config: { provider: 'deepseek-account', model: 'deepseek-flash' } } } };
  const usage = { inputTokens: 1e6, cacheReadTokens: 1e6, outputTokens: 1e6, reasoningTokens: 500 };
  const call = time => ({ type: 'assistant/message', time: Date.parse(time), data: { usage } });
  const peak = call('2026-11-30T01:00:00Z');
  const weekend = call('2026-11-29T01:00:00Z');
  const holiday = call('2026-10-01T01:00:00Z');
  const unknown = { type: 'request/context', data: { provider: 'third-party', model: 'deepseek-flash' } };
  const liveLog = [route, peak, weekend, unknown, peak];
  const session = { header: { id: 'live', cwd: '/a' }, inheritedEventCount: 2,
    get seq() { return liveLog.length; }, eventAt: i => liveLog[i] };
  const historical = [
    { header: { id: 'live', cwd: '/a' }, revision: '1' },
    { header: { id: 'archived', cwd: '/a/subproject' }, revision: '2' },
    { header: { id: 'other', cwd: '/ab' }, revision: '3' },
  ];
  const closed = [];
  const persistence = {
    list: async () => historical,
    open: async (id, access) => {
      assert.equal(access, 'read');
      assert.notEqual(id, 'live');
      return { inheritedEventCount: 0, read: async () => ({ events: [route, id === 'other' ? weekend : holiday] }),
        close: async () => { closed.push(id); } };
    },
  };
  const finance = createFinance({ get: key => ({ sessions: { list: () => [session] }, sessionPersistence: persistence })[key] });
  assert.equal(finance.report('/a').archive, 'loading');
  await new Promise(resolve => setImmediate(resolve));
  const report = finance.report('/a');
  assert.deepEqual(closed, ['archived', 'other']);
  assert.equal(report.sessions, 2);
  assert.equal(report.priced, 2);
  assert.equal(report.skipped, 1);
  assert.equal(report.low, 10.04);
  assert.equal(report.high, report.low);
  liveLog.push(route, peak);
  assert.equal(finance.report('/a').low, 20.08);
  assert.equal(finance.report('/a').priced, 3);
  assert.equal(finance.report(null).sessions, 3);
  assert.equal(finance.report('/empty').low, null);
  finance.close();
});

test('第三方路由只有明确配置的人民币费率才计价，零元费率有效', async () => {
  const { createFinance } = await import('../src/host/finance.js');
  const route = { provider: 'custom', model: 'deepseek-v4-pro' };
  const journal = [
    { type: 'request/context', data: route },
    { type: 'assistant/attempt', data: { stream: [{ type: 'chunk', chunk: { type: 'usage',
      usage: { inputTokens: 1e6, outputTokens: 1e6, cacheWriteTokens: 1e6 } } }] } },
  ];
  const sessions = { list: () => [{ header: { id: 'local' }, seq: 2, inheritedEventCount: 0, eventAt: i => journal[i] }] };
  const ctx = { get: key => key === 'sessions' ? sessions : undefined };
  const missing = createFinance(ctx).report(null);
  assert.equal(missing.low, null);
  assert.deepEqual(missing.unpricedRoutes, [{ model: 'custom / deepseek-v4-pro', count: 1 }]);
  const fixed = createFinance(ctx, [{ ...route, input: 0, output: 4, cacheRead: 0, cacheWrite: 1 }]).report(null);
  assert.equal(fixed.low, 5);
  assert.equal(fixed.high, 5);
});

test('双向对话：say 走同树 root 发消息，interrupt 走用户权限', async () => {
  const sent = [];
  const interrupted = [];
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/p', origin: 'subagent', parentSession: 'root' } }) };
  const agents = { list: () => [{ id: 'kid-1' }], get: (id) => (id === 'kid-1' ? { id } : undefined), currentInitiator: () => ({ id: 'another-tree' }) };
  const subagents = {
    rootOf: () => ({ id: 'root-1' }),
    sendMessage: async (sender, targetId, content) => {
      sent.push({ sender: sender.id, targetId, text: content[0].text });
      return 'msg-1';
    },
    interrupt: (id, authority) => interrupted.push({ id, kind: authority.kind }),
  };
  const { ctx, tools, routes, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 13, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  fire('agent/created', { agent: { id: 'kid-1' } });

  const talk = tools.find((t) => t.name === 'office_talk');

  // say：发给这个工位，由同一棵树的 root 代发
  const said = await talk.execute({ action: 'say', target: 'kid-1', text: '顺手把测试补上' });
  assert.match(said.text, /话已经递到/);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].sender, 'root-1', '必须由同树 root 转发');
  assert.equal(sent[0].text, '顺手把测试补上');

  // interrupt：用户级权限
  const stopped = await talk.execute({ action: 'interrupt', target: 'kid-1' });
  assert.match(stopped.text, /已叫停/);
  assert.deepEqual(interrupted, [{ id: 'kid-1', kind: 'user' }]);

  // 不存在的人要如实报错
  const missing = await talk.execute({ action: 'say', target: 'ghost', text: '喂' });
  assert.match(missing.text, /没有这个工位/);

  // 路由同一条实现
  const viaRoute = await callRoute(routes.get('/api/dsh-napoli/act'), {
    method: 'POST',
    body: { kind: 'say', target: 'kid-1', text: '路由也能说话' },
  });
  assert.equal(viaRoute.status, 200);
  assert.equal(sent.length, 2);
});

test('移交工单：归属改到接收人，任务正文被转发', async () => {
  const sent = [];
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/p', origin: 'subagent', parentSession: 'root' } }) };
  const agents = { list: () => [{ id: 'a' }, { id: 'b' }], get: (id) => ({ id }), currentInitiator: () => ({ id: 'a' }) };
  const subagents = {
    rootOf: () => ({ id: 'root-1' }),
    sendMessage: async (sender, targetId, content) => {
      sent.push({ targetId, text: content[0].text });
      return 'msg-2';
    },
    getProvider: () => ({ name: 'spawn' }),
    startActivation: async () => ({ childId: 'kid-a' }),
  };
  const { ctx, tools, routes, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 14, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));

  fire('agent/created', { agent: { id: 'kid-a' } });
  fire('subagent/start', { id: 'kid-a', parentSessionId: 'root', name: 'dev-a', prompt: { content: [{ type: 'text', text: '修登录页错别字' }] } });
  fire('agent/created', { agent: { id: 'kid-b' } });

  const talk = tools.find((t) => t.name === 'office_talk');
  const result = await talk.execute({ action: 'handover', target: 'kid-b', ticket_id: 'T001' });
  assert.match(result.text, /已把 T001 移交给/);

  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  assert.equal(json.tickets[0].owner, 'kid-b', '工单归属跟着走');
  // 但历史归属不能篡改：childId 还是原来跑它的会话，接管者原有工单也不受影响
  assert.equal(json.tickets[0].real, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].targetId, 'kid-b');
  assert.match(sent[0].text, /修登录页错别字/, '任务正文被转发');
});

test('收工后不留「状态未知」的矛盾 note', async () => {
  const sessions = { get: (id) => ({ header: { id, origin: 'subagent', parentSession: 'root', cwd: '/w/p' } }) };
  const { ctx, routes, handlers } = makeCtx({ services: { sessions } });
  await apply(ctx, { seed: 15, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  const state = routes.get('/api/dsh-napoli/state');

  fire('agent/created', { agent: { id: 'kid-x' } });
  fire('subagent/start', { id: 'kid-x', parentSessionId: 'root', name: 'wx', prompt: { content: [{ type: 'text', text: '修一下按钮样式' }] } });

  // 先下线（写下"状态未知"），再收到结局
  fire('agent/disposed', { agent: { id: 'kid-x' } });
  fire('subagent/end', { id: 'kid-x', parentSessionId: 'root', stopReason: 'completed' });

  const { json } = await callRoute(state);
  const ticket = json.tickets[0];
  assert.equal(ticket.status, 'review');
  assert.ok(!json.tickets[0].note, '结局已到，不能再留着"状态未知"');
});

test('名字解析按 / 分段精确匹配，短子串不会误绑', async () => {
  const SID = 'sess-1a2b3c';
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/p', origin: 'subagent', parentSession: 'sess-root' } }) };
  const agents = {
    list: () => [{ id: SID }],
    get: (id) => (id === SID ? { id } : undefined),
    currentInitiator: () => ({ id: SID }),
  };
  const sent = [];
  const subagents = {
    // 真机上子智能体的路径名是 "lead/reviewer"，而 id 是会话 uuid
    namesOf: () => ({ self: 'lead/reviewer' }),
    rootOf: () => ({ id: 'sess-root' }),
    sendMessage: async (_s, targetId) => { sent.push(targetId); return 'm'; },
    interrupt: () => {},
  };
  const { ctx, tools, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 16, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  fire('agent/created', { agent: { id: SID } });

  const talk = tools.find((t) => t.name === 'office_talk');
  const ok = await talk.execute({ action: 'say', target: 'reviewer', text: '在吗' });
  assert.match(ok.text, /话已经递到/);
  assert.deepEqual(sent, [SID], '按 / 分段命中了 lead/reviewer');

  const bad = await talk.execute({ action: 'say', target: 'er', text: '在吗' });
  assert.match(bad.text, /没有这个工位/);
  assert.equal(sent.length, 1, '短子串不再误绑');
});

test('角色持久身份：同岗位第二次派活复用同一个子会话，并各有一张工单', async () => {
  const started = [];
  const prompted = [];
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/proj', origin: 'subagent', parentSession: 'root' } }) };
  const agents = {
    list: () => [{ id: 'root' }],
    get: (id) => (id ? { id } : undefined),
    currentInitiator: () => ({ id: 'root' }),
  };
  const subagents = {
    getProvider: () => ({ name: 'spawn' }),
    startActivation: async () => {
      started.push(1);
      return { childId: 'seat-qa' };
    },
    prompt: async (request) => {
      prompted.push(request.childSessionId);
      return { messageId: 'm-1' };
    },
  };
  const { ctx, tools, routes, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 21, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  fire('agent/created', { agent: { id: 'seat-qa' } });

  const dispatch = tools.find((t) => t.name === 'office_dispatch');

  // 第一次：新开一个子会话，绑定「测试」这个座位
  const first = await dispatch.execute({ prompt: '验收登录页', name: 'qa', role: 'tester' });
  assert.match(first.text, /派出去了/);
  assert.equal(started.length, 1);
  assert.equal(prompted.length, 0);
  // 真 provider 会发 subagent/start，工单从那时生成；这里补发
  fire('subagent/start', { id: 'seat-qa', parentSessionId: 'root', name: 'qa', prompt: { content: [{ type: 'text', text: '验收登录页' }] } });

  // 第二次：同岗位 → 不新开，直接递给同一个会话
  const second = await dispatch.execute({ prompt: '验收支付页', name: 'qa', role: 'tester' });
  assert.match(second.text, /派出去了|递给了/);
  assert.equal(started.length, 1, '不再新开子智能体');
  assert.deepEqual(prompted, ['seat-qa'], '活递给了常驻会话');

  // 两张工单都挂在同一个 childId 上，但各不相同
  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  assert.equal(json.tickets.length, 2, '同一角色干两次活 = 两张工单');
  assert.deepEqual(json.tickets.map((t) => t.owner), ['seat-qa', 'seat-qa']);
  assert.notEqual(json.tickets[0].id, json.tickets[1].id);
});

test('角色座位复活失败时退回新开子会话，不假装复用成功', async () => {
  let started = 0;
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/p' } }) };
  const agents = { list: () => [{ id: 'root' }], get: (id) => (id ? { id } : undefined), currentInitiator: () => ({ id: 'root' }) };
  const subagents = {
    getProvider: () => ({ name: 'spawn' }),
    startActivation: async () => { started += 1; return { childId: 'seat-new-' + started }; },
    prompt: async () => { throw new Error('cold resume unavailable'); },
  };
  const { ctx, tools, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 22, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  fire('agent/created', { agent: { id: 'seat-new-1' } });

  const dispatch = tools.find((t) => t.name === 'office_dispatch');
  await dispatch.execute({ prompt: '先做一件', role: 'dev' });
  const again = await dispatch.execute({ prompt: '再做一件', role: 'dev' });
  assert.match(again.text, /派出去了/);
  assert.equal(started, 2, '复用失败就新开，不吞掉这次派活');
});

test('岗位记忆：上一次的活会带进下一次同岗位的 prompt', async () => {
  const prompts = [];
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/p', origin: 'subagent', parentSession: 'root' } }) };
  const agents = { list: () => [{ id: 'root' }], get: (id) => (id ? { id } : undefined), currentInitiator: () => ({ id: 'root' }) };
  let n = 0;
  const subagents = {
    getProvider: () => ({ name: 'spawn' }),
    startActivation: async (spec) => {
      prompts.push(spec.prompt[0].text);
      n += 1;
      return { childId: 'kid-' + n };
    },
  };
  const { ctx, tools, handlers, routes } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 23, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  const dispatch = tools.find((t) => t.name === 'office_dispatch');

  await dispatch.execute({ prompt: '验收登录页', role: 'tester', name: 'qa' });
  fire('agent/created', { agent: { id: 'kid-1' } });
  fire('subagent/start', { id: 'kid-1', parentSessionId: 'root' });
  // 第一张活干完了 → 记进岗位记忆
  fire('subagent/end', { id: 'kid-1', parentSessionId: 'root', stopReason: 'completed' });

  await dispatch.execute({ prompt: '验收支付页', role: 'tester', name: 'qa' });
  assert.equal(prompts.length, 2);
  assert.ok(!prompts[0].includes('最近做过'), '第一次没有记忆');
  assert.ok(prompts[1].includes('验收登录页'), '第二次带上了上一次的活');
  assert.ok(prompts[1].includes('submitted'), '连交付状态也带上');
  assert.match(prompts[1], /验收支付页$/, '新任务在最后');
  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  const previous = json.live.seats.find(s => s.role === 'tester');
  assert.equal(previous.deskRole, 'qa');
  assert.equal(previous.memory[0].title, '验收登录页', '换会话后档案仍保留上一张工单');
  assert.ok(previous.memory[0].at > 0);
});

test('岗位记忆会记下上次的结论（lastAssistantMessage）', async () => {
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/p', origin: 'subagent', parentSession: 'root' } }) };
  const agents = { list: () => [{ id: 'root' }], get: (id) => (id ? { id } : undefined), currentInitiator: () => ({ id: 'root' }) };
  const subagents = { getProvider: () => ({ name: 'spawn' }), startActivation: async () => ({ childId: 'kid-m' }) };
  const { ctx, tools, routes, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 24, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));

  fire('agent/created', { agent: { id: 'kid-m' } });
  fire('subagent/start', { id: 'kid-m', parentSessionId: 'root', name: 'qa', prompt: { content: [{ type: 'text', text: '验收登录页' }] } });
  fire('subagent/end', {
    id: 'kid-m',
    parentSessionId: 'root',
    stopReason: 'completed',
    lastAssistantMessage: [{ type: 'text', text: '通过：登录页无阻塞问题，只有 1 处文案建议。' }],
  });

  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  const seat = json.live.seats.find((s) => s.role === 'tester' || s.role === 'qa');
  assert.ok(seat, '岗位记忆里有这个座位');
  assert.match(seat.memory[0].summary, /登录页无阻塞问题/, '结论被记下来了');
});

test('没有世界时快照字段也要齐全（页面直接读 .length 不炸）', async () => {
  const { liveSnapshot } = await import('../src/host/roster.js');
  const snap = liveSnapshot({});
  assert.deepEqual(Object.keys(snap).sort(), ['agents', 'aisle', 'available', 'scope', 'scoped', 'seats', 'workspaces']);
  assert.equal(snap.seats.length, 0);
  assert.equal(snap.available, false);
});

test('具名子 Agent 使用自己的名字并保留岗位', async () => {
  const sessions = { get: (id) => ({ header: { id, cwd: '/w/p', origin: 'subagent', parentSession: 'root' } }) };
  const agents = { list: () => [{ id: 'root' }], get: (id) => (id ? { id } : undefined), currentInitiator: () => ({ id: 'root' }) };
  const subagents = { getProvider: () => ({ name: 'spawn' }), startActivation: async () => ({ childId: 'kid-p' }) };
  const { ctx, tools, routes, handlers } = makeCtx({ services: { sessions, agents, subagents } });
  await apply(ctx, { seed: 25, storeDir: null });
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));

  const dispatch = tools.find((t) => t.name === 'office_dispatch');
  await dispatch.execute({ prompt: '验收一下', role: 'qa', name: 'qa-session-xyz' });
  fire('agent/created', { agent: { id: 'kid-p' } });
  fire('subagent/start', { id: 'kid-p', parentSessionId: 'root', name: 'qa-session-xyz' });

  const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
  const seat = json.live.agents.find((a) => a.id === 'kid-p');
  assert.equal(seat.name, 'qa-session-xyz');
  assert.equal(seat.role, 'qa');
  assert.equal(seat.hostName, 'qa-session-xyz');
});

test('执行中的测试岗跨工具与轮次固定在 S5，结束后进入待命状态', async () => {
  const agents = { list: () => [{ id: 'older' }], currentInitiator: () => ({ id: 'kid' }) };
  const { ctx, handlers, routes, tools } = makeCtx({ services: { agents } });
  await apply(ctx, { storeDir: null });
  const fire = (name, ...args) => handlers.get(name).forEach(fn => fn(...args));
  const byId = async id => {
    const { json } = await callRoute(routes.get('/api/dsh-napoli/state'));
    return [...json.live.agents, ...json.live.aisle].find(a => a.id === id);
  };
  fire('subagent/start', { id: 'older', name: '测试工程师' });
  fire('subagent/end', { id: 'older' });
  fire('subagent/start', { id: 'kid', name: '测试工程师' });
  await tools.find(t => t.name === 'office_status').execute({});
  fire('agent/created', { agent: { id: 'kid' } });
  fire('session/event', { id: 'kid' }, { type: 'turn/end' });
  assert.equal((await byId('kid')).status, 'running');
  assert.equal((await byId('kid')).station, 'S5');
  fire('agent/error', { agent: { id: 'kid' }, error: '等待处理' });
  assert.equal((await byId('kid')).status, 'blocked');
  fire('subagent/end', { id: 'kid' });
  assert.equal((await byId('kid')).status, 'idle');
});

test('移交失败保持原归属，并发期间只发一次，成功后可交回原执行人', async () => {
  const { handoverTicket } = await import('../src/host/talk.js');
  const ticket = { id: 'T1', title: '验收', spec: '检查登录', status: 'working', childId: 'a', cwd: '/p' };
  let deliver, calls = 0, saves = 0;
  const members = Object.fromEntries(['a','b','c'].map(id => [id, { id, name:id, cwd:'/p' }]));
  const world = { tickets: { T1: ticket }, live: { workspace:'/p', agents:members, onChange: () => saves++ } };
  const services = { agents: { get: id => members[id], list: () => Object.values(members) },
    subagents: { sendMessage: async (...args) => { calls++; return deliver(...args); } } };
  const ctx = { get: k => services[k] };
  const move = target => handoverTicket(ctx, world, {ticketId:'T1',target,note:'附加说明'});
  deliver = () => { throw Error('投递失败'); };
  assert.equal((await move('b')).ok, false);
  assert.equal(ticket.assignedTo, undefined);
  assert.equal(ticket.handoverAt, undefined);
  assert.equal(saves, 0);
  let finish;
  deliver = (_sender, _id, content) => {
    assert.match(content[0].text, /检查登录[\s\S]*附加说明/);
    return new Promise(resolve => { finish = resolve; });
  };
  const first = move('b');
  assert.equal((await move('c')).error, 'handover-pending');
  assert.equal(calls, 2);
  finish();
  assert.equal((await first).ok, true);
  assert.equal((await move('b')).error, 'already-owns');
  deliver = () => 'ok';
  assert.equal((await move('a')).from, 'b');
  assert.equal(ticket.assignedTo, 'a');
  assert.equal(saves, 2);
});

test('切范围同步过滤当前与历史工单，按角色递话对同名会话返回选择', async () => {
  const paths = { lead:'/w/a', q1:'/w/a', q2:'/w/a/sub', q3:'/w/ab', unknown:null };
  const sessions = { get:id => ({ header:{ id, cwd:paths[id] } }) };
  const members = Object.keys(paths).map(id=>({id}));
  const agents = {list:()=>members, get:id=>members.find(a=>a.id===id), currentInitiator:()=>members[0]};
  const sent = [];
  const subagents = {sendMessage:async (_sender,id)=>sent.push(id)};
  const {ctx,tools,routes,handlers} = makeCtx({services:{sessions,agents,subagents}});
  await apply(ctx,{storeDir:null});
  const fire = (type,...args) => handlers.get(type).forEach(fn=>fn(...args));
  for(const id of ['q1','q2','q3','unknown']) fire('subagent/start',{id,name:'测试工程师'});
  const state = routes.get('/api/dsh-napoli/state');
  const view = async query => (await callRoute(state,{url:state.path+query})).json;
  assert.deepEqual((await view('?workspace=/w/a')).tickets.map(t=>t.owner),['q1','q2']);
  assert.equal((await view('?all=1')).tickets.length,4);
  const say = tools.find(t=>t.name==='office_talk');
  const choice = await say.execute({action:'say',target:'朱莉娅',text:'请复核'});
  assert.match(choice.text,/q1.*T001.*q2.*T002/);
  assert.doesNotMatch(choice.text,/q3|unknown/);
  assert.deepEqual(sent,[]);
  const act=routes.get('/api/dsh-napoli/act');
  const response=await callRoute(act,{method:'POST',body:{kind:'say',target:'朱莉娅',workspace:'/w/ab',text:'请复核'}});
  assert.deepEqual(sent,['q3']);
  assert.deepEqual(response.json.state.tickets.map(t=>t.owner),['q3']);
  fire('agent/disposed',{agent:{id:'q1'}});
  assert.equal((await view('?workspace=/w/a')).tickets.length,2);
  assert.match((await tools.find(t=>t.name==='office_status').execute({})).text,/真实工单 2/);
});

test('历史工单只按原执行会话的已知工作区恢复，缺少来源时留在全部',async()=>{
  const {restoreTicketWorkspaces,scopedTickets}=await import('../src/host/roster.js');
  const world={tickets:{T1:{id:'T1',childId:'old',assignedTo:'other'},T2:{id:'T2',childId:'lost',parentSessionId:'other'}}};
  const headers=['old','other'].map((id,i)=>({header:{id,cwd:i?'/b':'/a'}}));
  let saved=0;
  await restoreTicketWorkspaces(world,{get:()=>({list:async()=>headers})},()=>saved++);
  assert.equal(saved,1);
  assert.deepEqual(scopedTickets(world,'/a').map(t=>t.id),['T1']);
  assert.deepEqual(scopedTickets(world,'/b'),[]);
  assert.equal(scopedTickets(world,null).length,2);
});

test('上下文保留官方读数，增量统计独有事件，容量未知不显示为零占用',()=>{
  const events=[{type:'compaction/prune'},{type:'compaction/summary'}];
  const session={get seq(){return events.length},inheritedEventCount:1,eventAt:i=>events[i]};
  const values={contextPressure:{contextWindow:100},contextBreakdown:{systemTokens:2,toolsTokens:3,messageTokens:8}};
  const services={sessions:{get:()=>session},sessionProjections:{snapshot:()=>({values})}};
  const ctx={get:k=>services[k]};
  const initial=readSessionContext(ctx,'q');
  assert.equal(initial.ratio,null);
  assert.deepEqual(initial.history,{compactions:1,prunes:0,samples:[]});
  values.contextPressure.pressureTokens=20;
  for(let i=0;i<12;i++)events.push({type:'assistant/message',data:{usage:{inputTokens:i,cacheReadTokens:3,cacheWriteTokens:1}}});
  const c=readSessionContext(ctx,'q');
  assert.equal(c.ratio,0.2);
  assert.deepEqual(c.history.samples,[8,9,10,11,12,13,14,15]);
  assert.deepEqual(readSessionContext(ctx,'q'),c);
  assert.equal(readSessionContext({get:()=>({get(){throw Error('disposed')}})},'q'),null);
});

test('技能库没有独立岗位：挂在产品运营名下，派活人设里带技能职责', async () => {
  const { TEAM, personaOf, inferTeam } = await import('../src/core/team.js');
  assert.equal(TEAM.curator, undefined, '团队仍是 8 个岗位，没有第 9 个技能岗');
  assert.match(TEAM.growth.duty, /技能库管理员/, '运营兼任技能库管理员');
  assert.match(TEAM.growth.output, /技能使用报告/);
  assert.match(personaOf('growth'), /技能库/, '派 growth 的活时，人设自动带上技能职责');
  assert.equal(inferTeam('清理没人用的技能'), 'growth', '技能相关任务会路由到运营');
});

test('工作区目录按原始对话归集同名 Agent，历史成员不占工位', async () => {
  const p = '/office';
  const nested = '/office/child';
  const records = [
    { header:{ id:'root', cwd:p }, events:[
      { type:'session/title', data:{ title:'办公室演示' } },
      ...['kid-a', 'kid-b'].map(childId => ({ type:'subagent/catalog', data:{ childId, name:'office-dispatch', label:'代码统计' } })),
    ] },
    { header:{ id:'other', cwd:nested }, events:[] },
    { header:{ id:'old', cwd:p, origin:'subagent', parentSession:'kid-a' }, events:[] },
  ];
  const rows = records.slice(0, 2).map(({ header, events }) => ({ header, seq:events.length, inheritedEventCount:0, eventAt:i => events[i] }));
  const archived = records[2];
  const services = {
    workspaceRegistry:{ list:() => [
      { path:p, title:'全部门', sessionIds:['root'] },
      { path:nested, title:'远程设计', sessionIds:['other'] },
      { path:'/empty', title:'空项目', sessionIds:[] },
    ] },
    sessions:{ list:() => rows, get:id => rows.find(r => r.header.id === id) },
    agents:{ list:() => ['root','kid-a','other'].map(id => ({ id })) },
    subagents:{ getProvider:() => ({ name:'spawn' }), startActivation:() => assert.fail('不能借用其他项目的父 Agent') },
    sessionPersistence:{ list:async () => [archived], open:async () => ({
      inheritedEventCount:0, read:async () => ({ events:[] }), close:async () => {},
    }) },
  };
  const { ctx, routes } = makeCtx({ services });
  await apply(ctx, { storeDir:null });
  const state = routes.get('/api/dsh-napoli/state');
  await callRoute(state);
  const { json:all } = await callRoute(state);
  assert.equal(all.projects.length, 3);
  assert.deepEqual(all.live.workspaces.map(w => [w.title, w.count]), [['全部门',2],['远程设计',1],['空项目',0]]);
  const directory = all.projects.find(w => w.path === p).conversations;
  assert.equal(directory.length, 1);
  assert.equal(directory[0].title, '办公室演示');
  const agents = directory[0].agents;
  assert.equal(agents.length, 4);
  assert.equal(agents.find(a => a.id === 'old').parent, 'kid-a');
  const peers = agents.filter(a => a.hostName === 'office-dispatch');
  assert.equal(peers.length, 2);
  assert.notEqual(peers[0].name, peers[1].name);
  const { json:one } = await callRoute(state, { url:state.path + '?workspace=/office' });
  assert.deepEqual(one.projects.map(project => project.title), ['全部门']);
  assert.deepEqual(one.live.agents.map(a => a.id).sort(), ['kid-a','root']);
  assert.equal(one.live.agents.find(a => a.id === 'kid-a').name, peers.find(a => a.id === 'kid-a').name);
  assert.equal(one.live.agents[0].conversationTitle, '办公室演示');
  const { json:empty } = await callRoute(state, { url:state.path + '?workspace=/empty' });
  assert.equal(empty.live.agents.length, 0);
  assert.equal(empty.projects[0].conversations.length, 0);
  assert.deepEqual(empty.live.workspaces.find(w => w.path === p).chatLinks,
    [{ id:'root', title:'办公室演示', canOpen:true }]);
  const dispatch = await callRoute(routes.get('/api/dsh-napoli/act'), { method:'POST',
    body:{ kind:'dispatch', workspace:'/empty', prompt:'检查本项目' } });
  assert.equal(dispatch.json.error, 'no-live-agent');
});
