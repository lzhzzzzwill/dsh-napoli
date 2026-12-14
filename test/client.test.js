/**
 * 浏览器半侧的离线冒烟测试：不需要真实浏览器。
 *
 * 做法：
 *   1. 用假的 window.__ModuleLoader__ 把 client.js 当作 side-effect 模块执行，抓出 factory；
 *   2. 用一个极小的 React 替身（createElement / useState / useEffect / useRef）跑一遍整棵组件树；
 *   3. 数据不是编的 —— 用真实的 Host 半侧（src/index.js）跑 apply()，再调 /state 路由拿快照。
 *
 * 覆盖：模块格式、两个 slot 的注册参数、页面渲染（工位/工单/事件流）。
 * 不覆盖：真实 React 的渲染结果、浏览器 fetch 轮询（这几项只能在页面里看）。
 */

import test from 'node:test';
import assert from 'node:assert/strict';

function miniReact() {
  let hookIndex = 0;
  const createElement = (type, props, ...children) => ({
    type,
    props: { ...(props || {}), children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children },
  });
  return {
    createElement,
    useState(initial) {
      hookIndex += 1;
      return [typeof initial === 'function' ? initial() : initial, () => {}];
    },
    useEffect() {
      hookIndex += 1;
    },
    useRef(initial) {
      hookIndex += 1;
      return { current: initial };
    },
    Fragment: 'fragment',
    __resetHooks() {
      hookIndex = 0;
    },
  };
}

/** 把元素树摊平成文本，跳过高风险的 style 标签内容。 */
function renderToText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(renderToText).join('');
  if (typeof node.type === 'function') return renderToText(node.type(node.props));
  if (node.type === 'style') return '';
  return renderToText(node.props ? node.props.children : '');
}

let cachedSpec = null;

async function loadClient() {
  if (cachedSpec) return cachedSpec;
  const loaded = [];
  globalThis.window = { __ModuleLoader__: { load: (spec) => loaded.push(spec) } };
  await import('../client.js');
  assert.equal(loaded.length, 1, 'client.js 应该调用一次 __ModuleLoader__.load');
  cachedSpec = loaded[0];
  return cachedSpec;
}

/** 用真实 Host 半侧起一个假 ctx，取一份真实快照。 */
async function realSnapshot() {
  const { apply } = await import('../src/index.js');
  const routes = new Map();
  const ctx = {
    logger: { info() {}, warn() {} },
    effect(run) {
      run();
    },
    on() {},
    tools: { register: () => () => {} },
    webServer: {
      register(route) {
        routes.set(route.path, route);
        return () => {};
      },
    },
  };
  await apply(ctx, { seed: 11, storeDir: null });
  const route = routes.get('/api/dsh-napoli/state');
  return new Promise((resolve) => {
    const req = { method: 'GET', on: () => req, destroy() {} };
    route.handler(req, { writeHead() {}, end: (payload) => resolve(JSON.parse(payload)) });
  });
}

test('client.js 用包名注册 factory，并挂上 panellist + main', async () => {
  const spec = await loadClient();
  assert.equal(spec.id, 'dsh-napoli');

  const React = miniReact();
  const plugin = spec.factory((name) => {
    assert.equal(name, 'react');
    return React;
  });

  assert.deepEqual(plugin.inject, ['slots']);

  const registered = [];
  const ctx = {
    slots: {
      inject(_key, callback) {
        callback();
      },
      register(options, component) {
        registered.push({ options, component });
      },
    },
  };
  plugin.apply(ctx);

  assert.equal(registered.length, 2);
  const panel = registered.find((r) => r.options.name === 'sidebar.panellist');
  const main = registered.find((r) => r.options.name === 'main');
  assert.ok(panel, '注册了 sidebar.panellist');
  assert.equal(panel.options.id, 'dsh-napoli');
  assert.equal(typeof panel.options.label, 'function');
  assert.equal(panel.options.label(), '事务所');
  assert.ok(main, '注册了 main');
  assert.equal(main.options.key, 'dsh-napoli');
});

/** 在元素树里按 className 收集节点。 */
function findAll(node, className, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, className, out);
    return out;
  }
  if (typeof node.type === 'function') {
    findAll(node.type(node.props), className, out);
    return out;
  }
  const own = node.props && typeof node.props.className === 'string' ? node.props.className.split(/\s+/) : [];
  if (own.includes(className)) out.push(node);
  if (node.props) findAll(node.props.children, className, out);
  return out;
}

test('页面能渲染真实快照里的工位、工单与事件', async () => {
  const spec = await loadClient();
  const React = miniReact();
  const plugin = spec.factory(() => React);
  const registered = [];
  plugin.apply({
    slots: {
      inject(_key, callback) {
        callback();
      },
      register(options, component) {
        registered.push({ options, component });
      },
    },
  });

  const snap = await realSnapshot();
  const main = registered.find((r) => r.options.name === 'main');
  React.__resetHooks();
  const tree = React.createElement(main.component, { initialSnap: snap });
  const text = renderToText(tree);

  assert.ok(text.includes('办公室平面图'), '面板渲染出平面图');
  assert.ok(!text.includes('那不勒斯事务所'), '产品名统一成「事务所」');
  assert.ok(!text.includes('dsh-napoli 8'), '面板头不再显示包名');
  assert.ok(text.includes('文件筐'), '有文件筐区块');
  assert.ok(text.includes('派活'), '保留真实写操作：派活');
  assert.ok(text.includes('递话'), '有双向对话入口');
  assert.ok(text.includes('叫停'), '有叫停入口');
  assert.ok(!text.includes('推进半小时'), '模拟时间按钮已下线');
  assert.ok(!text.includes('下发工单'), '假工单入口已下线');
  assert.ok(text.includes('办公室事件'), '有事件流');
  for (const emp of snap.employees) assert.ok(!text.includes(emp.name), '空工位不显示模拟员工');
  assert.equal(findAll(tree, 'npl-sprite').length, 0);
  const library = { scope:snap.live.scope ?? null, status:'ready', items:[], recentAt:null };
  const librarian = () => findAll(React.createElement(main.component, { initialSnap:snap, initialSkills:library }), 'npl-skill-person')[0];
  const walking = librarian();
  assert.equal(walking.props['data-patrol'], 'true');
  assert.notEqual(walking.props.style['--home-x'], walking.props.style['--end-x']);
  assert.equal(findAll(walking, 'npl-sprite')[0].props['data-pose'], 'walk');
  const pin = findAll(tree, 'npl-skill-pin')[0];
  assert.ok(parseFloat(pin.props.style.top) > Math.max(
    parseFloat(walking.props.style['--home-y']), parseFloat(walking.props.style['--end-y'])),
    '技能库标牌的上沿应低于整段巡逻路线');
  library.recentAt = Date.now();
  const reading = librarian();
  assert.equal(reading.props['data-reading'], 'true');
  assert.equal(findAll(reading, 'npl-sprite')[0].props['data-pose'], 'reading');
  library.recentAt -= 13000;
  assert.equal(findAll(librarian(), 'npl-sprite')[0].props['data-pose'], 'walk');

  // 平面图按 station.grid 摆：7 个工位各占一格，老板桌和空工位也占位
  assert.equal(findAll(tree, 'npl-floor').length, 1, '渲染了房间平面图');
  assert.equal(findAll(tree, 'npl-cell').length, snap.stations.length, '每个工位占一格');
  assert.ok(text.includes('项目负责人'), '项目负责人占一格');
  assert.ok(text.includes('空工位'), '空工位占一格');

  // 相机的静态入口：视口、初始变换、控制按钮
  assert.equal(findAll(tree, 'npl-map-viewport').length, 1, '平面图有可缩放/旋转的视口');
  assert.equal(findAll(tree, 'npl-map-scroll').length, 0, '旧的复选框放大已换成相机');
  const viewport = findAll(tree, 'npl-map-viewport')[0];
  assert.equal(viewport.props['data-size'], snap.officeLayout.size.join(' '));
  assert.equal(viewport.props.style['--npl-scale'], '1');
  assert.deepEqual(findAll(tree, 'npl-cam-btn').map((node) => node.props['data-cam-action']),
    ['out', 'in', 'reset']);
  assert.ok(text.includes('滚轮缩放'), '地图上方写明缩放/平移手势');
  assert.ok(!text.includes('旋转'), '等距位图没有第二个视角，旋转已移除');

  const agents = [
    ['S0', '举牌等人', 'asking'], ['S1', '翻文件', 'reading'], ['S2', '敲命令', 'typing'],
    ['S3', '派活', 'handoff'], ['S5', '开工', 'thinking'], ['S6', '', 'idle'],
  ];
  snap.live.agents = agents.map(([station, action], i) => ({ station, action, id: 'session-' + i, name: '会话' + i }));
  snap.live.aisle = [{ id: 'overflow', name: '过道员工', status: 'blocked' }];
  snap.tickets = [{ id: 'T012', owner: 'session-1', status: 'working', title: '核对数据' }];
  const figures = findAll(tree, 'npl-figure');
  assert.equal(figures.length, 7);
  assert.deepEqual(findAll(tree, 'npl-sprite').map(s => s.props['data-pose']),
    [...agents.map(([, , pose]) => pose), 'asking']);
  assert.match(renderToText(figures[1]), /T012 · 核对数据/);
  const look = findAll(figures[1], 'npl-sprite')[0].props.style.backgroundPositionY;
  snap.live.agents[1].station = 'S3';
  snap.live.agents[3].station = 'S1';
  assert.equal(findAll(tree, 'npl-sprite')[1].props.style.backgroundPositionY, look, '换座保留人物外观');

  const icon = registered.find((r) => r.options.name === 'sidebar.panellist');
  React.__resetHooks();
  const iconTree = icon.component({ size: 24, active: true });
  assert.equal(iconTree.type, 'svg');
  assert.equal(iconTree.props.width, 24);
});

test('工单行带「移交…」下拉，且能选到其他在岗 agent', async () => {
  const spec = await loadClient();
  const React = miniReact();
  const plugin = spec.factory(() => React);
  const registered = [];
  plugin.apply({
    slots: { inject: (_k, cb) => cb(), register: (o, c) => registered.push({ options: o, component: c }) },
  });
  const main = registered.find((r) => r.options.name === 'main');

  const snap = {
    ok: true,
    meta: { day: 1, turn: 1, clock: '09:00', money: 0, reputation: 0 },
    live: {
      available: true,
      scoped: false,
      scope: null,
      agents: [
        { id: 'a1', name: '甲', station: 'S1', status: 'running', action: '打字' },
        { id: 'a2', name: '乙', station: 'S2', status: 'idle' },
      ],
      aisle: [],
      workspaces: [],
      seats: [{ role: 'tester', label: '测试', name: 'qa', memory: [{ title: '验收登录页', result: 'completed' }] }],
    },
    tickets: [
      { id: 'T1', title: '修登录页', status: 'working', roleLabel: '开发', owner: 'a1', startedAt: Date.now() },
    ],
    events: [],
    stations: [],
    employees: [],
  };

  React.__resetHooks();
  const text = renderToText(React.createElement(main.component, { initialSnap: snap }));
  assert.ok(text.includes('移交…'), '工单行有移交给某个 agent 的入口');
  assert.ok(text.includes('岗位记忆'), '岗位记忆在页面上可见');
  assert.ok(text.includes('验收登录页'), '记忆里带着上次干的活');
  assert.ok(text.includes('递话') && text.includes('叫停'));
});

test('相机挂载：滚轮锚定缩放、拖动平移、复位回正面（无旋转）', async () => {
  const spec = await loadClient();
  const React = miniReact();
  const plugin = spec.factory(() => React);
  assert.equal(typeof plugin.mountCamera, 'function', '相机挂载函数暴露给预览页复用');

  const vars = {};
  const attrs = {};
  const readouts = { zoom: { textContent: '' } };
  const viewport = {
    style: { setProperty: (key, value) => { vars[key] = value; } },
    getAttribute: (name) => (name === 'data-size' ? '600 360' : null),
    setAttribute(name, value) { attrs[name] = value; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 720 }),
    classList: { add() {}, remove() {} },
    addEventListener() {},
    removeEventListener() {},
    setPointerCapture() {},
    releasePointerCapture() {},
    querySelector: (selector) => (selector.includes('zoom') ? readouts.zoom : null),
  };
  const root = {
    querySelector: (selector) =>
      selector === '.npl-map-viewport' ? viewport : selector.includes('zoom') ? readouts.zoom : null,
    querySelectorAll: () => [],
  };
  globalThis.window.addEventListener = () => {};
  globalThis.window.removeEventListener = () => {};

  const camera = plugin.mountCamera(root);
  assert.deepEqual(camera.state(), { zoom: 1, panX: 0, panY: 0 });
  assert.equal(vars['--npl-scale'], '1');
  assert.equal(readouts.zoom.textContent, '100%');
  assert.equal(attrs['data-label-level'], 'overview');
  assert.ok(!('rotateTo' in camera), '不暴露旋转：等距位图没有第二个视角');

  camera.zoomTo(2, 0, 0);
  assert.equal(camera.state().zoom, 2);
  assert.equal(vars['--npl-scale'], '2');
  assert.equal(attrs['data-label-level'], 'roles');

  camera.reset();
  assert.deepEqual(camera.state(), { zoom: 1, panX: 0, panY: 0 });
  assert.equal(vars['--npl-scale'], '1');
  assert.equal(attrs['data-label-level'], 'overview');

  // 视口比画布大时，平移上限要按视口实际像素算：放大到 2× 后仍能锚定指针。
  camera.zoomTo(2, 200, 100);
  assert.deepEqual(camera.state(), { zoom: 2, panX: -200, panY: -100 });
  camera.destroy();
});

test('人物与头像按宿主实际提供的 PNG 取帧，兼容无版本信息的旧快照', async t => {
  const snap = await realSnapshot();
  snap.live.agents = [{ id: 'example', name: '测试员', role: 'qa', station: 'S5', status: 'running' }];
  const React = miniReact();
  const createElement = React.createElement;
  let floor, probing = false, detected;
  React.createElement = (type, props, ...children) => {
    const el = createElement(type, props, ...children);
    if (type?.name === 'Floor') floor = el;
    return el;
  };
  const useState = React.useState;
  React.useState = initial => probing && initial === null ? [detected, value => { detected = value; }] : useState(initial);
  React.useEffect = (fn, deps) => { if (probing && deps.length === 1 && deps[0] === undefined) fn(); };
  let image;
  const originalImage = globalThis.Image;
  globalThis.Image = class { constructor() { image = this; } };
  t.after(() => { if (originalImage) globalThis.Image = originalImage; else delete globalThis.Image; });
  (await loadClient()).factory(() => React).apply({ slots: {
    inject: (_key, fn) => fn(),
    register: (slot, component) => {
      if (slot.name !== 'main') return;
      const root = component({ initialSnap: snap });
      if (typeof root?.type === 'function') root.type(root.props);
    },
  } });
  const actor = () => findAll(floor, 'npl-figure')[0];
  function check(file, columns, rows, firstFrame) {
    const figure = actor();
    for (const cls of ['npl-sprite', 'npl-portrait']) {
      const style = findAll(figure, cls)[0].props.style;
      assert.equal(style.backgroundImage, "url('/api/dsh-napoli/art/" + file + "')");
      assert.equal(style.backgroundSize, columns * 100 + '% ' + rows * 100 + '%');
      assert.equal(Math.round(parseFloat(style.backgroundPositionX) * (columns - 1) / 100), firstFrame);
      assert.ok(parseFloat(style.backgroundPositionY) >= 0 && parseFloat(style.backgroundPositionY) <= 100);
    }
  }
  check('characters-v2.png', 32, 27, 20);
  delete floor.props.layout.characterAtlas;
  probing = true;
  for (const [width, height, columns, rows, first] of [[160,5760,4,144,0], [160,4480,4,112,0], [1280,1080,32,27,20]]) {
    detected = null;
    actor();
    assert.equal(image.src, '/api/dsh-napoli/art/characters.png');
    Object.assign(image, { naturalWidth: width, naturalHeight: height });
    image.onload();
    check('characters.png', columns, rows, first);
  }
});

test('任意两个工位或休息点之间的实际动画都走门洞，并为桌椅和隔断预留脚步宽度', async () => {
  const { figureRoute, walkFigure } = (await loadClient()).factory(() => miniReact());
  const { officeLayout: layout } = await realSnapshot();
  const desks = Object.values(layout.stations);
  const seats = [...desks, ...Object.entries(layout.zones).flatMap(([area, zone]) =>
    (zone.places ?? []).map(foot => ({ area, foot })))];
  // Ground footprints in draw-napoli.py. A seated member may use their own chair.
  const solids = [
    ...layout.partitions.map(([x,y,length,axis]) => [x,y,axis === 'x' ? length : 1,axis === 'y' ? length : 1]),
    ...desks.map(s => s.desk), [32,69,6,10], [91,66,16,2], [85,102,7,5],
    [135,73,12,5], [135,91,15,6], [136,99,8,5], [150,112,4,4],
    [135,8,15,6], [106,6,5,5], [122,6,5,5], [132,17,5,5],
    [...layout.skillLibrary.cabinet,8,5],
  ];
  const unproject = frame => {
    const diff = (parseFloat(frame.left)*layout.size[0]/100 - layout.origin[0])/2;
    const sum = parseFloat(frame.top)*layout.size[1]/100 - layout.origin[1];
    return [Math.round((sum+diff)/2),Math.round((sum-diff)/2)];
  };
  assert.equal(seats.length, 14);
  for (const from of seats) for (const to of seats) {
    if (from === to) continue;
    const animations = [];
    function animate(frames) {
      const animation = { frames, cancel() { this.cancelled = true; } };
      animations.push(animation);
      return animation;
    }
    const node = { dataset: {}, animate, querySelector: () => ({ animate }) };
    const stop = walkFigure(node, figureRoute(layout, from), figureRoute(layout, to), layout);
    const path = animations[0].frames.map(unproject);
    assert.deepEqual(path[0], from.foot);
    assert.deepEqual(path.at(-1), to.foot);
    const obstacles = [...solids, ...desks.filter(s => s !== from && s !== to)
      .map(({foot:[x,y]}) => [x-2,y-2,5,5])];
    for (let i=1; i<path.length; i++) {
      const [x,y] = path[i-1], dx = path[i][0]-x, dy = path[i][1]-y;
      const steps = 2*Math.max(Math.abs(dx), Math.abs(dy));
      assert.ok(steps > 0);
      for (let k=0; k<=steps; k++) {
        const u = x+dx*k/steps, v = y+dy*k/steps;
        assert.ok(u >= 3 && v >= 3 && u <= layout.extent[0]-3 && v <= layout.extent[1]-3);
        for (const [a,b,w,h] of obstacles) {
          if (u > a-3 && u < a+w+3 && v > b-3 && v < b+h+3)
            assert.fail(`${from.foot} → ${to.foot} at ${u},${v} hits ${[a,b,w,h]}`);
        }
      }
    }
    const mask = animations[2].frames;
    assert.equal(mask[0].offset, 0);
    assert.equal(mask.at(-1).offset, 1);
    assert.ok(mask.every(frame => !/NaN|undefined/.test(frame.clipPath)));
    stop();
    assert.ok(animations.every(a => a.cancelled));
  }
});

test('走动时按屏幕上的路段转身，垂直路段维持朝向，派活中断两段动画', async () => {
  const { walkFigure } = (await loadClient()).factory(() => miniReact());
  const animations = [];
  function animate(frames, timing) {
    const animation = { frames, timing, cancel() { this.cancelled = true; } };
    animations.push(animation);
    return animation;
  }
  const node = { dataset: {}, animate, querySelector: () => ({ animate }) };
  const stop = walkFigure(node, '[[30,5],[20,10],[20,15]]', '[[35,20],[20,15]]');
  const [movement, facing] = animations;
  assert.deepEqual(movement.frames.map(f => f.left), ['30%','20%','20%','35%']);
  assert.deepEqual(facing.frames.map(f => f.transform.endsWith('scaleX(-1)')), [true,true,false,false]);
  assert.ok(facing.frames.every((f,i) => f.offset === movement.frames[i].offset && f.easing === 'steps(1,end)'));
  assert.deepEqual(facing.timing, movement.timing);
  stop();
  assert.ok(movement.cancelled && facing.cancelled);
  assert.equal(node.dataset.walking, undefined);
});

test('茶水间和会议室列出各自成员，执行任务和等待答复的人留在岗位', async () => {
  const spec = await loadClient();
  const React = miniReact();
  let Panel;
  spec.factory(() => React).apply({ slots: {
    inject: (_key, fn) => fn(),
    register: (slot, component) => { if (slot.name === 'main') Panel = component; },
  } });
  const snap = await realSnapshot();
  const designer = { id: 'art', name: '设计', station: 'S2', role: 'design', status: 'running' };
  snap.live.agents = [designer, { id: 'qa', name: '测试', station: 'S5', status: 'blocked' }];
  snap.live.aisle = ['甲','乙','丙','丁'].map(id => ({ id, name: id, status: 'idle' }));
  const tree = React.createElement(Panel, { initialSnap: snap, previewVisits: { current: new Map() } });
  const rooms = findAll(tree, 'npl-pantry');
  const figures = findAll(tree, 'npl-figure');
  for (const room of rooms) {
    const guests = figures.filter(f => f.props['data-location'] === room.props['data-room']);
    assert.equal(guests.length, 2);
    assert.equal(findAll(room, 'npl-btn').length, guests.length);
    for (const guest of guests) assert.ok(renderToText(room).includes(guest.props['data-agent-id']));
  }
  assert.deepEqual(figures.slice(0,2).map(f => findAll(f, 'npl-sprite')[0].props['data-pose']), ['desk','asking']);
  designer.action = '打字';
  assert.equal(findAll(tree, 'npl-sprite')[0].props['data-pose'], 'typing');
});

test('任务进行中的角色用工作姿态：动作词细分动画，工单在跑也算上班', async () => {
  const spec = await loadClient();
  const React = miniReact();
  let Panel;
  spec.factory(() => React).apply({ slots: {
    inject: (_key, fn) => fn(),
    register: (slot, component) => { if (slot.name === 'main') Panel = component; },
  } });
  const snap = await realSnapshot();
  snap.live.agents = [
    // 有工具在跑：动作词决定用哪一行动画（翻文件 = reading）。
    { id: 'busy', name: '开发', station: 'S1', role: 'frontend', status: 'running', action: '翻文件', tool: 'read', deviceActive: true },
    // 工单还在 working，但 agent 这一拍没报 running：不能退回 idle，仍然坐回工位干活。
    { id: 'lag', name: '测试', station: 'S5', role: 'qa', status: 'idle' },
  ];
  snap.live.aisle = [];
  snap.tickets = [{ id: 'T900', owner: 'lag', status: 'working', title: '验收退款' }];
  React.__resetHooks();
  const tree = React.createElement(Panel, { initialSnap: snap, previewVisits: { current: new Map() } });
  const figures = findAll(tree, 'npl-figure');
  assert.deepEqual(figures.map(f => findAll(f, 'npl-sprite')[0].props['data-pose']), ['reading', 'desk']);
  assert.deepEqual(figures.map(f => f.props['data-busy']), ['true', 'true'], '两个都在上班，都要有忙碌标记');
  assert.match(renderToText(figures[1]), /执行工单/, '工单在跑时标签不写空闲');
  assert.ok(!findAll(tree, 'npl-figure').some(f => f.props['data-location'] === 'pantry'),
    '工单在跑的人不会去茶水间待命');
});

test('空闲人物分散落座、按自己的时间换区，真实工作立即打断休息', async () => {
  const { planBreaks } = (await loadClient()).factory(() => miniReact());
  const { officeLayout } = await realSnapshot();
  const people = ['S1','S2','S3'].map(station => ({ id: station, station, status: 'idle' }));
  const run = (people, prev, now, work = new Map()) => planBreaks(people, officeLayout, work, prev, now, () => .25);
  const initial = run(people, new Map(), 0);
  assert.deepEqual(new Set([...initial.values()].map(v => v.area)), new Set(['desk','meeting','pantry']));
  assert.deepEqual(run(people, initial, 2000), initial);
  const next = run(people, initial, 45000);
  for (const [id, visit] of next) assert.notEqual(visit.area, initial.get(id).area);
  const busy = [{ ...people[0], deviceActive: true }, { ...people[1], status: 'blocked' }, people[2]];
  assert.equal(run(busy, next, 46000, new Map([['S3', true]])).size, 0);
  const overflow = Array.from({ length: 9 }, (_, i) => ({ id: String(i), status: 'idle' }));
  const shared = run(overflow, new Map(), 0);
  assert.equal(shared.size, 6);
  assert.equal(new Set([...shared.values()].map(v => String(v.foot))).size, 6);
  assert.ok(run(overflow, shared, 45000).has('8'));

  // In the old meeting room two different feet projected just 2 px apart horizontally
  // and 23 px vertically. This must also recover when both visits are already cached.
  const legacy = structuredClone(officeLayout);
  const oldSeats = [[135, 19], [124, 7]];
  legacy.zones.meeting.places = oldSeats;
  const cached = new Map(oldSeats.map((foot,i) => [String(i), { area:'meeting', foot, until:60000 }]));
  const recovered = planBreaks(overflow.slice(0, 2), legacy, new Map(), cached, 1000, () => 0);
  assert.equal(recovered.size, 2);
  assert.equal([...recovered.values()].filter(v => v.area === 'meeting').length, 1);

  // Eight assigned desks and all six shared seats can be used at once.
  const atWork = Object.entries(officeLayout.stations).map(([station]) => ({ id:station, station, status:'running' }));
  const seated = run([...atWork, ...overflow], cached, 1000);
  assert.equal(seated.size, 6);
  const feet = [...atWork.map(a => officeLayout.stations[a.station].foot), ...[...seated.values()].map(v => v.foot)];
  const pixels = feet.map(([x,y]) => [2 * (x-y), x+y]);
  for (const [i,[x,y]] of pixels.entries()) {
    for (const [ox,oy] of pixels.slice(0,i)) {
      assert.ok(Math.max(Math.abs(x-ox), Math.abs(y-oy)) >= 40, '人物的 40 × 40 像素画面必须分开');
    }
  }
});

test('角色档案按会话列在做工单、按岗位合并最近三条记忆', async () => {
  const spec = await loadClient();
  const React = miniReact();
  let Panel;
  spec.factory(() => React).apply({ slots: {
    inject: (_key, fn) => fn(),
    register: (slot, component) => { if (slot.name === 'main') Panel = component; },
  } });
  const snap = await realSnapshot();
  snap.live.agents = [{ id: 'current', name: '朱莉娅', realName: '登录验收', role: 'qa', station: 'S5', status: 'running' }];
  snap.live.aisle = [{ id: 'standby', name: '支付验收', role: 'qa', status: 'idle' }];
  snap.live.seats = [
    { role: 'qa', memory: [{ title: '弱网回归', at: 4, summary: '重试通过' }, { title: '键盘操作', at: 2 }] },
    { role: 'tester', deskRole: 'qa', memory: [{ title: '支付复核', at: 3, summary: '退款通过' }, { title: '淘汰的记录', at: 1 }] },
    { role: 'finance', memory: [{ title: '财务核算', at: 5 }] },
  ];
  snap.tickets = [
    { id: 'T016', owner: 'current', title: '验证登录', status: 'working' },
    { id: 'T017', owner: 'current', title: '已经收工', status: 'done' },
    { id: 'T018', owner: 'another', title: '已移交工单', status: 'working' },
  ];
  const tree = React.createElement(Panel, { initialSnap: snap });
  const profile = () => renderToText(findAll(tree, 'npl-cell').find(card => renderToText(card).includes('S5')));
  let card = profile();
  assert.match(card, /朱莉娅 · 测试工程师/);
  assert.match(card, /当前会话 · 登录验收.*T016 · 验证登录/);
  assert.match(card, /当前会话 · 支付验收.*(?:会议室|茶水间)待命/);
  assert.match(card, /弱网回归.*重试通过.*支付复核.*退款通过.*键盘操作.*未记录结论/);
  assert.doesNotMatch(card, /淘汰的记录|财务核算|T017|T018/);
  snap.live.agents = [];
  snap.live.aisle = [];
  card = profile();
  assert.match(card, /当前无岗位会话.*重试通过/);
  assert.doesNotMatch(card, /登录验收|T016/);
});

test('待处理区渲染真实信号，并跳到当前工单或独立会话', async () => {
  const snap = await realSnapshot();
  snap.live.agents = [
    { id: 'asker', station:'S0', name: '请示岗', status: 'running', tool: 'ask_user', deviceActive: true },
    { id: 'reviewer', station:'S1', name: '交付岗', status: 'idle' },
  ];
  snap.live.aisle = [{ id: 'blocked', name: '暂停岗', status: 'blocked' }];
  snap.tickets = [
    { id: 'T101', owner: 'reviewer', status: 'review', title: '评审就绪', reviewVersion: 'v1' },
    { id: 'T102', owner: 'asker', status: 'working', title: '等待确认' },
    { id: 'T103', owner: 'absent', status: 'returned', title: '等待改派' },
    { id: 'T104', owner: 'reviewer', status: 'review', title: '第二件交付' },
  ];
  const React = miniReact();
  const records = [];
  const figures = ['asker', 'reviewer'].map(id => ({
    getAttribute: () => id,
    toggleAttribute(name, value) { this[name] = value; },
  }));
  let summaryFocused = false;
  const ticket = {
    open:false, getAttribute:() => 'T102', closest:() => null,
    scrollIntoView: () => records.push('scroll'),
    querySelector: () => ({ focus: () => { summaryFocused = true; } }),
  };
  const returned = { ...ticket, getAttribute:() => 'T103' };
  const aisleMember = { ...ticket, getAttribute:() => 'blocked', toggleAttribute(name, value) { this[name] = value; } };
  const ref = React.useRef;
  let rootUsed = false;
  React.useRef = value => {
    if (!rootUsed) {
      rootUsed = true;
      return { current: { querySelectorAll: s => s === 'details[data-ticket-id]' ? [ticket, returned] : [...figures, aisleMember] } };
    }
    return ref(value);
  };
  let panel;
  (await loadClient()).factory(() => React).apply({ slots: {
    inject: (_key, fn) => fn(), register(slot, fn) { if (slot.name === 'main') panel = fn; },
  } });
  const tree = panel({ initialSnap:snap });
  const queue = findAll(tree, 'npl-attention')[0];
  const rendered = renderToText(queue);
  for (const text of ['等你回复', '待验收', '卡住', '待重新分派']) assert.match(rendered, new RegExp(text));
  const groups = findAll(queue, 'npl-attention-group');
  assert.equal(groups.length, 1);
  assert.match(renderToText(groups[0]), /待验收 · 2/);
  const button = findAll(queue, 'npl-btn').find(el => renderToText(el).includes('请示岗等你回复'));
  assert.equal(button.props.title, '请示岗 · 等待确认');
  button.props.onClick();
  assert.ok(ticket.open && summaryFocused);
  assert.deepEqual(figures.map(f => f['data-npl-selected']), [true, false]);
  assert.deepEqual(records, ['scroll']);
  const map = findAll(tree, 'npl-map')[0];
  const signals = findAll(map, 'npl-signal').map(el => el.props['data-signal']);
  assert.equal(signals.filter(signal => signal === 'review').length, 1);
  assert.ok(signals.includes('reply'));
  assert.ok(!signals.includes('returned'));
  assert.match(rendered, /T103 待重新分派/);
  const jump = id => findAll(queue, 'npl-btn').find(el => el.props['data-npl-jump-id'] === id).props.onClick();
  jump('blocked');
  assert.ok(aisleMember.open && aisleMember['data-npl-selected']);
  const aisle = findAll(map, 'npl-standing')[0];
  assert.equal(findAll(aisle, 'npl-signal')[0].props['data-signal'], 'blocked');
  jump('T103');
  assert.ok(returned.open);
  assert.ok([...figures, aisleMember].every(f => !f['data-npl-selected']));
});

test('验收按钮提交当前版本，交付会话和项目内文件走宿主入口', async t => {
  const snap = await realSnapshot();
  snap.live.scope = '/projects/napoli';
  snap.tickets = [{ id:'T002', cwd:'/projects/napoli', owner:'session-1', title:'任务', status:'review', reviewVersion:'fresh-token',
    delivery:{ summary:'可验收的交付', sessionId:'session-2', artifacts:[
      { label:'报告', path:'/projects/napoli/docs/a #.md' },
      { label:'变更', url:'https://example.org/commit/abcdef1' },
      { label:'BAD_JS', url:'javascript:alert(1)' },
      { label:'BAD_PATH', path:'/projects/napoli/../secrets.txt' },
    ] },
    history:[{action:'submit',from:'session-2',at:10}],
  }];
  const React = miniReact();
  let panel;
  const navigation = [];
  const api = {
    uiWorkspace: { openSession: id => navigation.push(['session', id]) },
    sidebarRight: { openResourceIn: (id,url) => navigation.push(['file',id,url]) },
  };
  (await loadClient()).factory(() => React).apply({ get: key => api[key], slots:{
    inject: (_key, fn) => fn(), register(slot,fn) { if(slot.name === 'main') panel=fn; },
  } });
  const tree = panel({initialSnap:snap});
  const row = findAll(tree,'npl-ticket')[0];
  const text = renderToText(row);
  assert.match(text,/可验收的交付/);
  assert.match(text,/工单时间线/);
  assert.doesNotMatch(text,/BAD_JS|BAD_PATH/);
  const buttons = findAll(row,'npl-btn');
  const byText = text => buttons.find(el => renderToText(el).includes(text));
  assert.equal(byText('退回补做').props.disabled,true);
  await byText('打开交付会话').props.onClick();
  await byText('打开文件').props.onClick();
  assert.deepEqual(navigation,[['session','session-2'],['session','session-2'],
    ['file','session-2','dsh-resource://file/session/session-2//projects/napoli/docs/a%20%23.md']]);
  const requests = [];
  const oldFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = oldFetch; });
  globalThis.fetch = async (url,opts) => { requests.push([url,JSON.parse(opts.body)]);return {ok:true,json:async()=>({ok:true})}; };
  await byText('确认完成').props.onClick();
  assert.deepEqual(requests,[['/api/dsh-napoli/act',{kind:'review',ticketId:'T002',decision:'approve',reason:'',
    reviewVersion:'fresh-token',workspace:'/projects/napoli'}]]);
});

test('宿主可选服务和 RPC 端点的 getter 抛错时，事务所仍能渲染', async () => {
  const spec = await loadClient();
  const React = miniReact();
  let panel;
  const restricted = key => { throw new Error('missing inject: ' + key); };
  spec.factory(() => React).apply({
    get(name) {
      if (name === 'remote') return { get session() { return restricted('remote.session'); } };
      if (name === 'sidebarRight') return { get openResourceIn() { return restricted('sidebarRight.openResourceIn'); } };
      return restricted(name);
    },
    slots: { inject: (_key, fn) => fn(), register(slot, fn) { if (slot.name === 'main') panel = fn; } },
  });
  const tree = panel({ initialSnap: await realSnapshot() });
  assert.match(renderToText(tree), /办公室平面图/);
  assert.match(renderToText(tree), /文件筐/);
});

test('递话向主会话提交原生排队消息，向子会话递便签，失败时保留草稿', async t => {
  const snap = await realSnapshot();
  snap.live.agents = [
    { id: 'root', name: '主会话', station: 'S0', status: 'running', isSubagent: false },
    { id: 'kid', name: '子会话', station: 'S5', status: 'idle', isSubagent: true },
  ];
  snap.tickets = [{ id: 'T011', owner: 'kid', status: 'working', title: '测试' }];
  const React = miniReact();
  const states = [];
  let index = 0, panel, accept = false;
  React.useState = initial => {
    const i = index++;
    if (!(i in states)) states[i] = initial;
    return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }];
  };
  const requests = [];
  const native = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return { ok: false, json: async () => ({ ok: false, error: 'session-not-resumable' }) };
  });
  const remote = { session: { prompt: async request => {
    native.push(request);
    return accept ? { ok: true, value: { accepted: true } } : { ok: false, error: { message: '宿主拒绝接收' } };
  } } };
  (await loadClient()).factory(() => React).apply({ get: key => key === 'remote' ? remote : undefined,
    slots: { inject: (_key, fn) => fn(), register(slot, fn) { if (slot.name === 'main') panel = fn; } },
  });
  const render = () => { index = 0; return panel({ initialSnap: snap }); };
  const messageInput = () => findAll(render(), 'npl-input').find(el => el.props.placeholder?.includes('给这个工位'));
  const say = () => findAll(render(), 'npl-btn').find(el => el.props.className === 'npl-btn' && renderToText(el) === '递话').props.onClick();
  const notice = () => renderToText(findAll(render(), 'npl-note').find(el => el.props.role === 'status'));
  const figures = findAll(render(), 'npl-figure');
  assert.deepEqual(figures.map(el => findAll(el, 'npl-sprite')[0].props['data-pose']), ['desk','desk']);
  assert.ok(figures.every(el => el.props['data-rest'] === undefined));

  messageInput().props.onChange({ target: { value: '请核对动画' } });
  await say();
  assert.equal(messageInput().props.value, '请核对动画');
  assert.match(notice(), /宿主拒绝接收/);
  accept = true;
  await say();
  assert.equal(messageInput().props.value, '');
  assert.equal(native.length, 2);
  assert.notEqual(native[0].requestId, native[1].requestId);
  assert.deepEqual(native.map(({ sessionId, mode, content }) => ({ sessionId, mode, content })), [
    { sessionId: 'root', mode: 'queue', content: [{ type: 'text', text: '请核对动画' }] },
    { sessionId: 'root', mode: 'queue', content: [{ type: 'text', text: '请核对动画' }] },
  ]);

  const select = findAll(render(), 'npl-select').find(el => el.props.title?.includes('在岗 agent'));
  select.props.onChange({ target: { value: 'kid' } });
  messageInput().props.onChange({ target: { value: '请回报' } });
  await say();
  assert.equal(native.length, 2);
  assert.deepEqual(requests, [{ kind: 'say', target: 'kid', text: '请回报', workspace: null }]);
  assert.equal(messageInput().props.value, '请回报');
  assert.match(notice(), /这个会话无法续接/);
});

test('工位、房间、人物和技能清单各有一个关闭按钮', async () => {
  const spec = await loadClient();
  const React = miniReact();
  let Panel;
  spec.factory(() => React).apply({ slots: {
    inject: (_key, fn) => fn(),
    register: (slot, component) => { if (slot.name === 'main') Panel = component; },
  } });
  const snap = await realSnapshot();
  snap.live.agents = [{ id: 'a1', name: '朱莉娅', station: 'S5', role: 'qa', status: 'running' }];
  snap.live.aisle = [];

  const tree = React.createElement(Panel, { initialSnap: snap, previewVisits: { current: new Map() } });
  const cards = ['npl-cell','npl-pantry','npl-figure','npl-library','npl-skill-catalog'].flatMap(kind => findAll(tree, kind));
  assert.equal(cards.length, snap.stations.length + 5);
  const library = findAll(tree, 'npl-library')[0];
  assert.equal(library.type, 'details');
  const summary = library.props.children[0];
  assert.equal(summary.type, 'summary');
  assert.equal(findAll(summary, 'npl-skill-person').length, 1);
  assert.equal(findAll(summary, 'npl-skill-pin').length, 1);
  for (const card of cards) {
    const [close, ...extra] = findAll(card, 'npl-inspector-close');
    assert.equal(extra.length, 0);
    assert.equal(close.type, 'button');
    assert.match(close.props['aria-label'], /^关闭/);
    assert.equal(renderToText(close), '×');
  }
});

test('地图卡片可用按钮、Esc、点外部关闭，关闭按钮将焦点还给原铭牌', async () => {
  const { mountInspectors } = (await loadClient()).factory(() => miniReact());
  const listeners = new Map();
  const events = {
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name),
  };
  let focus = 0;
  const card = { open: true, contains: () => false, querySelector: () => ({ focus: () => focus++ }) };
  const other = { open: true, contains: () => true };
  const root = { ...events, ownerDocument: events, querySelectorAll: s => s.includes('[open]') ? [card, other] : [] };
  const unmount = mountInspectors(root);
  const send = type => listeners.get(type)({
    key: 'Escape',
    target: { closest: selector => selector === '.npl-inspector-close' ? { closest: () => card } : card },
    preventDefault() {},
    stopPropagation() {},
  });
  send('click');
  assert.equal(card.open, false);
  assert.equal(focus, 1);
  assert.equal(other.open, true);
  card.open = true;
  send('keydown');
  assert.equal(card.open, false);
  assert.equal(focus, 2);
  card.open = true;
  send('pointerdown');
  assert.equal(card.open, false);
  assert.equal(other.open, true);
  assert.equal(focus, 2);
  unmount();
  assert.equal(listeners.size, 0);
});

test('财务按 agent 分摊：每个会话的花费与上下文占用都在同一张账单上', async () => {
  const spec = await loadClient();
  const React = miniReact();
  let Panel;
  spec.factory(() => React).apply({ slots: {
    inject: (_k, fn) => fn(),
    register: (slot, component) => { if (slot.name === 'main') Panel = component; },
  } });
  const snap = await realSnapshot();
  snap.live.agents = [
    { id: 's-qa', name: '朱莉娅', role: 'qa', station: 'S5', status: 'idle',
      context: { pressureTokens: 300000, contextWindow: 1000000, ratio: 0.3 } },
    { id: 'guest', name: '周南乔', station: 'S3', status: 'idle', context: { ratio: 0.41 } },
  ];
  snap.live.aisle = [{ id: 's-fe', name: '许书宁 #4c5e', role: 'frontend', deskRole: 'frontend', status: 'idle' }];
  snap.finance = { ...(snap.finance || {}), bySession: [
    { id: 's-qa', cwd: '/w', low: 1.2345, high: 2.4, priced: 12, skipped: 1 },
    { id: 's-fe', cwd: '/w', low: 0.05, high: 0.1, priced: 3, skipped: 0 },
  ] };

  const tree = React.createElement(Panel, { initialSnap: snap, previewVisits: { current: new Map() } });
  const text = renderToText(tree);
  assert.match(text, /按 agent 花费 · 3 位/, '财务面板有按 agent 的账单');
  assert.match(text, /朱莉娅/, '列出每个 agent');
  assert.match(text, /¥1\.23/, '大额保留两位');
  assert.match(text, /¥0\.0500/, '小额保留四位，不至于都显示成 ¥0.00');
  assert.match(text, /上下文 30%/, '同一行带上下文占用');
  const expected = ['朱莉娅 · S5 测试工程师', '许书宁 #4c5e · S3 前端工程师', '周南乔 · 未分配'];
  assert.deepEqual(findAll(tree, 'npl-agent-cost-name').map(renderToText), expected);
  const sessions = findAll(tree, 'npl-ledger-session').map(node => renderToText(node.props.children[0]));
  for (const name of expected) assert.ok(sessions.some(summary => summary.startsWith(name)));
});
