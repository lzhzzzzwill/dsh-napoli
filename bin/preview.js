/**
 * 本地预览：不装进 DSH，也能看到侧边栏页面长什么样、怎么动。
 *
 *   node bin/preview.js          # 起在 http://127.0.0.1:4599
 *   node bin/preview.js 8080     # 换端口
 *
 * 做法（全部用真实代码，不复制一份 UI）：
 *   1. 用真实的 Host 半侧（src/index.js）apply() 到假 ctx，拿到 /state、/act 两条真路由；
 *   2. 用真实的 client.js（factory + OfficePanel）在 Node 里渲染成 HTML 字符串；
 *   3. 起一个 http 服务：'/' 返回渲染好的页面，'/api/dsh-napoli/*' 直接交给真路由处理。
 *
 * 使用快照输出 HTML。工位详情、工作区表单和精灵动画使用浏览器原生能力。
 * 预览不调度真实任务；宿主挂载 React 时才启用派活和轮询。
 * @author willzh
 */

import http from 'node:http';
import { apply } from '../src/index.js';

const ARGS = process.argv.slice(2);
const FLAGS = new Set(ARGS.filter((arg) => arg.startsWith('--')));
const POSITIONAL = ARGS.filter((arg) => !arg.startsWith('--'));
const PORT = Number(POSITIONAL[0]) || 4599;
const SEED = Number(POSITIONAL[1]) || 20261130;
const WITH_AGENTS = FLAGS.has('--with-agents');

// ── 极简 React 替身：够渲染这棵组件树，不实现 diff ─────────────────────────
function miniReact() {
  const createElement = (type, props, ...children) => ({
    type,
    props: { ...(props || {}), children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children },
  });
  return {
    createElement,
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useRef: (initial) => ({ current: initial }),
    Fragment: 'fragment',
  };
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KEEP_CAMEL = new Set(['viewBox', 'preserveAspectRatio', 'gradientUnits', 'patternUnits']);
const kebab = (name) => (KEEP_CAMEL.has(name) ? name : name.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()));

function styleToString(style) {
  if (!style) return '';
  if (typeof style === 'string') return style;
  return Object.entries(style)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k.startsWith('--') ? k : kebab(k)}:${v}`)
    .join(';');
}

/** 元素树 -> HTML 字符串；<style> 节点抽出来单独收集，插到 <head> 里只出现一次。 */
function renderToHtml(node, css) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(node);
  if (Array.isArray(node)) return node.map((child) => renderToHtml(child, css)).join('');
  if (typeof node.type === 'function') return renderToHtml(node.type(node.props), css);
  if (node.type === 'style') {
    css.push(Array.isArray(node.props.children) ? node.props.children.join('') : String(node.props.children ?? ''));
    return '';
  }

  const parts = [];
  for (const [key, value] of Object.entries(node.props || {})) {
    if (key === 'tabIndex') { parts.push(`tabindex="${Number(value)}"`); continue; }
    if (key === 'children' || key === 'ref' || key === 'key' || typeof value === 'function') continue;
    if (key === 'className') parts.push(`class="${escapeHtml(value)}"`);
    else if (key === 'style') parts.push(`style="${escapeHtml(styleToString(value))}"`);
    else if (value === true) parts.push(kebab(key));
    else if (value !== false && value !== undefined && value !== null) parts.push(`${kebab(key)}="${escapeHtml(value)}"`);
  }

  const tag = node.type === 'fragment' ? '' : node.type;
  const body = renderToHtml(node.props?.children, css);
  if (!tag) return body;
  const attrs = parts.length ? ' ' + parts.join(' ') : '';
  if (tag === 'br' || tag === 'img' || tag === 'input') return `<${tag}${attrs}>`;
  return `<${tag}${attrs}>${body}</${tag}>`;
}

/** 宿主主题变量的占位值：名字与 DSH 一致，值取中性浅色，只为让预览能看清。 */
const THEME_TOKENS = `
  :root{
    --dsw-alias-bg-base:#ffffff;
    --dsw-alias-bg-layer-1:#f7f8fa;
    --dsw-alias-bg-layer-2:#eef0f4;
    --dsw-alias-bg-overlay:#ffffff;
    --dsw-alias-border-l1:#e3e6eb;
    --dsw-alias-border-l2:#cfd4dc;
    --dsw-alias-brand-primary:#4468e0;
    --dsw-alias-label-primary:#1d2129;
    --dsw-alias-label-secondary:#7a8291;
    --dsw-alias-state-success-primary:#12a150;
    --dsw-alias-state-warn-primary:#e08d0a;
    --dsw-alias-state-error-primary:#e04747;
    --dsw-alias-state-idle-primary:#98a2b3;
    --dsw-specific-sidebar-fill:#fbfbfc;
  }
  html,body{margin:0;padding:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);
    font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;}
  #root{height:100vh}
`;

const previewTools = new Map();

// ── 起一场真实的办公室，并把真路由接过来 ────────────────────────────────────
const routes = new Map();
const handlers = new Map();
/** 假会话头：--with-agents 时让桥能认出"主智能体 + 一个 reviewer 子智能体"。 */
const ROOT_CWD = '/Users/you/work/dsh-napoli';
const OTHER_CWD = '/Users/you/work/another-project';
const previewSessions = {
  'preview-root': { name: '项目负责人', cwd: ROOT_CWD },
  'preview-child': { name: '测试工程师', cwd: ROOT_CWD, sub: true, parent: 'preview-root' },
  'preview-p1': { name: '前端工程师', cwd: ROOT_CWD },
  'preview-p2': { name: '产品经理', cwd: ROOT_CWD },
  'preview-p3': { name: '体验设计师', cwd: ROOT_CWD },
  'preview-p4': { name: '后端工程师', cwd: ROOT_CWD },
  'preview-p5': { name: '产品运营', cwd: ROOT_CWD },
  'preview-f1': { name: '财务专员', cwd: ROOT_CWD },
  'preview-x1': { name: '另一个项目', cwd: OTHER_CWD },
  'preview-x2': { name: '另一个项目 2', cwd: OTHER_CWD },
};
// The preview uses synthetic usage records with the same shape as the DSH journal.
const demoUsage = Object.entries(previewSessions).map(([id, spec], i) => {
  const events = [
    { type: 'request/context', data: { provider: 'deepseek-account', model: i % 3 ? 'deepseek-flash' : 'deepseek-v4-pro' } },
    { type: 'assistant/message', time: Date.parse('2026-11-30T07:55:00Z'), data: { usage: { inputTokens: 1900 + i * 512, cacheReadTokens: 5000, outputTokens: 320 } } },
    { type: 'assistant/message', time: Date.parse('2026-11-30T08:00:00Z'), data: { usage: { inputTokens: 2700 * (i + 1), cacheReadTokens: 8800, outputTokens: 540 } } },
  ];
  events.push({ type: 'session/title', data: { title: spec.name } });
  if (id === 'preview-root') {
    events.push({ type: 'subagent/catalog', data: { childId:'preview-child', name:'office-dispatch', label:'验收交付' } },
      { type: 'subagent/catalog', data: { childId:'preview-archived', name:'office-dispatch', label:'检查文档一致性' } });
  }
  return { header: { id, cwd: spec.cwd, ...(spec.parent ? { parentSession:spec.parent, origin:'subagent' } : {}) }, seq: events.length, inheritedEventCount: 0, eventAt: n => events[n] };
});
const fakeSessions = {
  list: () => WITH_AGENTS ? demoUsage : [],
  get(id) {
    const spec = previewSessions[id];
    if (!spec) return undefined;
    return {
      ...demoUsage.find(row => row.header.id === id),
      header: {
        id,
        createdAt: 1,
        cwd: spec.cwd,
        ...(spec.sub ? { origin: 'subagent', parentSession: spec.parent } : {}),
      },
    };
  },
};
/** 会话标题服务：预览里直接给名字，模拟真实标题折叠的结果。 */
const fakeTitles = {
  get: (session) => {
    const spec = previewSessions[session?.id];
    return spec ? { title: spec.name } : undefined;
  },
};
const fakeCtx = {
  logger: { info: () => {}, warn: () => {} },
  effect: (run) => run(),
  get: (name) => ({
    sessions: fakeSessions,
    workspaceRegistry: { list: () => WITH_AGENTS ? [
      { path: ROOT_CWD, title: 'dsh-napoli' },
      { path: OTHER_CWD, title: '远程协作项目' },
      { path: '/Users/you/work/empty', title: '空闲项目' },
    ] : [] },
    skills: { list: async ({ cwd }) => [
      { name: 'literature-review', description: '整理检索结果和主题证据。', source: 'bundled' },
      { name: 'code-review', description: '检查变更、回归风险和测试覆盖。', source: 'runtime' },
      { name: 'office-docx', description: '检查报告的标题、表格和样式。', source: 'bundled' },
      ...(cwd ? [{ name: 'office-layout-test', description: '核对当前项目的工位和地图交互。', source: 'project-agents' }] : []),
    ].map(skill => ({ ...skill, invocation: { userInvocable: true, modelInvocable: true } })) },
    sessionProjections: { snapshot(session) {
      const replies = [session.eventAt(1), session.eventAt(2)].map(e => e.data.usage);
      const latest = replies[1], total = latest.inputTokens + latest.cacheReadTokens;
      return { values: {
        contextPressure: { pressureTokens: total, contextWindow: 65536, projectedTokens: total + latest.outputTokens },
        contextBreakdown: { systemTokens: 1250, toolsTokens: 2200, messageTokens: total + latest.outputTokens - 3450 },
        tokenUsage: { uncachedInputTokens: replies[0].inputTokens + latest.inputTokens, cacheReadTokens: 13800, cacheWriteTokens: 0, outputTokens: 860 },
        sessionStats: { turns: 1, steps: 2 },
      } };
    } },
    sessionTitle: fakeTitles,
    agents: { currentInitiator: () => WITH_AGENTS ? { id: 'preview-root' } : null },
  })[name],
  on: (name, handler) => {
    const list = handlers.get(name) ?? [];
    list.push(handler);
    handlers.set(name, list);
    return () => handlers.set(name, (handlers.get(name) ?? []).filter((fn) => fn !== handler));
  },
  tools: { register: (tool) => { previewTools.set(tool.name, tool); return () => previewTools.delete(tool.name); } },
  webServer: {
    register(route) {
      routes.set(route.path, route);
      return () => {};
    },
  },
};

await apply(fakeCtx, { seed: SEED, storeDir: null });

// --with-agents：往桥里灌一组假的 agent 事件，只为预览"有智能体在岗"的样子。
if (WITH_AGENTS) {
  const fire = (name, ...args) => (handlers.get(name) ?? []).forEach((fn) => fn(...args));
  for (const id of Object.keys(previewSessions)) {
    fire('agent/created', { agent: { id }, source: 'startup' });
  }
  fire('subagent/start', {
    childSessionId: 'preview-child',
    parentSessionId: 'preview-root',
    name: '测试工程师',
    prompt: { content: [{ type: 'text', text: '对新版首页执行回归测试，整理问题清单' }] },
  });
  fire('subagent/start', {
    childSessionId: 'preview-p2',
    parentSessionId: 'preview-root',
    name: '产品需求评审',
    prompt: { content: [{ type: 'text', text: '整理本期产品需求、用户流程与验收标准' }] },
  });
  // 产品岗交付了示例结果；预览仍为只读。
  fire('subagent/end', { childSessionId: 'preview-p2', stopReason: 'completed', lastAssistantMessage: [
    { type: 'text', text: '示例交付：需求说明和首页验收清单已整理，等待项目负责人审核。' },
  ] });
  fire('agent/status', { agent: { id: 'preview-child' }, status: 'running' });
  fire('agent/inbox/inserted', {
    agent: { id: 'preview-child' },
    message: { content: [{ type: 'text', text: '顺手把测试也补上' }] },
  });
  // 动作层：各工位在不同的活上
  const actions = [
    ['preview-root', 'grep'],
    ['preview-child', 'edit'],
    ['preview-p1', 'bash'],

    ['preview-p4', 'bash'],
    ['preview-p5', 'web_fetch'],
    ['preview-x1', 'bash'],
  ];
  fire('session/event', { id: 'preview-p3' }, { type: 'turn/start' });
  for (const [id, tool] of actions) fire('session/event', { id }, { type: 'tool/call', data: { name: tool } });
  fire('session/event', { id: 'preview-child' }, { type: 'tool/call', data: { name: 'ask_user' } });
  await previewTools.get('office_status').execute({});
  console.log('（预览注入了示例 agent 事件：主智能体 + reviewer）');
}

/** 走真路由拿快照，再交给真组件渲染。 */
function snapshot(search, path = '/api/dsh-napoli/state') {
  const route = routes.get(path);
  return new Promise((resolve, reject) => {
    const req = { method: 'GET', url: route.path + search, on: () => req, destroy() {} };
    const res = {
      writeHead: () => {},
      end: (payload) => {
        try {
          resolve(JSON.parse(payload));
        } catch (error) {
          reject(error);
        }
      },
    };
    route.handler(req, res);
  });
}

let panelComponent = null;
let panelPlugin = null;
async function loadPanel() {
  if (panelComponent) return panelComponent;
  const loaded = [];
  globalThis.window = { __ModuleLoader__: { load: (spec) => loaded.push(spec) } };
  await import('../client.js');
  const React = miniReact();
  const plugin = loaded[0].factory((name) => {
    if (name !== 'react') throw new Error(`预览只提供 react，被要求了 ${name}`);
    return React;
  });
  const registered = [];
  plugin.apply({
    slots: {
      inject: (_key, callback) => callback(),
      register: (options, component) => registered.push({ options, component }),
    },
  });
  panelPlugin = plugin;
  panelComponent = registered.find((entry) => entry.options.name === 'main').component;
  return panelComponent;
}

// The preview serves HTML snapshots. Refresh the figures without remounting the camera.
function animatePreview(walkFigure, layout) {
  const floor = document.querySelector('.npl-floor');
  if (!floor?.querySelector('[data-rest]')) return;
  const url = new URL(location.href);
  url.searchParams.set('floor', '1');
  const key = el => el.dataset.agentId ?? el.dataset.room ?? el.dataset.station ?? el.id;
  const signature = root => Array.from(root.querySelectorAll('[data-rest]'), el =>
    [el.dataset.agentId, el.dataset.route, el.querySelector('summary').title].join('|')).join(';');
  async function refresh() {
    try {
      if (document.hidden) return;
      const response = await fetch(url);
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const next = page.querySelector('.npl-floor');
      if (!next || signature(next) === signature(floor)) return;
      const selected = floor.closest('.npl-map').querySelector('[data-npl-selected]')?.dataset.agentId;
      const existing = new Map(Array.from(floor.querySelectorAll(':scope > details'), el => [key(el), el]));
      for (const el of next.querySelectorAll(':scope > details')) {
        const old = existing.get(key(el));
        existing.delete(key(el));
        if (!old) { floor.append(el); continue; }
        if (old.dataset.route === el.dataset.route && old.innerHTML === el.innerHTML) continue;
        el.open = old.open;
        const focused = old.contains(document.activeElement);
        old.replaceWith(el);
        if (focused) el.querySelector('summary').focus({ preventScroll: true });
        if (old.dataset.route && el.dataset.route && old.dataset.route !== el.dataset.route)
          walkFigure(el, old.dataset.route, el.dataset.route, layout);
      }
      for (const old of existing.values()) old.remove();
      const map = floor.closest('.npl-map');
      map.querySelector('.npl-aisle')?.remove();
      const aisle = page.querySelector('.npl-aisle');
      if (aisle) map.append(aisle);
      if (selected) {
        for (const figure of map.querySelectorAll('[data-agent-id]')) {
          figure.toggleAttribute('data-npl-selected', figure.dataset.agentId === selected);
        }
      }
    } catch (error) {
      console.warn('暂时无法刷新办公室预览', error);
    } finally {
      setTimeout(refresh, 3000);
    }
  }
  setTimeout(refresh, 3000);
}

const previewVisits = new Map();
async function renderPage(url) {
  const Panel = await loadPanel();
  const snap = await snapshot(url.search);
  const skillQuery = snap.live.scope ? '?workspace=' + encodeURIComponent(snap.live.scope) : '';
  const skills = await snapshot(skillQuery, '/api/dsh-napoli/skills');
  const scope = url.searchParams.get('all') === '1' ? 'ALL' : url.searchParams.get('workspace');
  const React = miniReact();
  const css = [];
  const roster = [...snap.live.agents, ...snap.live.aisle].map(a => a.id).sort().join('|');
  if (!previewVisits.has(roster)) previewVisits.set(roster, { current: new Map() });
  const markup = renderToHtml(React.createElement(Panel, { initialSnap: snap, initialSkills: skills, initialScope: scope, preview: true, previewVisits: previewVisits.get(roster) }), css);
  if (url.searchParams.get('floor') === '1') return markup;
  // 预览是静态 HTML，没有宿主 React 的副作用；把同一份相机挂载函数嵌进页面执行，
  // 缩放 / 平移 / 旋转在这里也能真用。?angle=30&zoom=1.4 可直接看某个视角。
  const angle = Number(url.searchParams.get('angle') ?? 0);
  const zoom = Number(url.searchParams.get('zoom') ?? 1);
  // ?open=1：把第一张玩家详情卡展开，方便截图检查（预览专用的调试开关）
  const openFirst = url.searchParams.get('open') === '1'
    ? '<script>(function(){var f=document.querySelector(".npl-figure");if(f)f.open=true;})();</script>'
    : '';
  const camera = panelPlugin?.mountCamera
    ? `<script>(function(){var mount=${panelPlugin.mountCamera.toString()};window.__nplCamera=mount(document.getElementById('root'),{zoom:${Number.isFinite(zoom) ? zoom : 1}});})();</script>`
    : '';
  const queueNavigation = panelPlugin?.focusOfficeItem
    ? `<script>(function(focus){var root=document.getElementById('root');root.addEventListener('click',function(e){var el=e.target.closest?.('[data-npl-jump-kind]');if(el)focus(root,{kind:el.dataset.nplJumpKind,id:el.dataset.nplJumpId,owner:el.dataset.nplJumpOwner});});})(${panelPlugin.focusOfficeItem.toString()});</script>`
    : '';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>事务所预览 · dsh-napoli</title>
<style>${THEME_TOKENS}${css.join('\n')}</style>
</head>
<body>
<div id="root">${markup}</div>
${camera}
${queueNavigation}
${openFirst}
<script>(${animatePreview.toString()})(${panelPlugin.walkFigure.toString()},${JSON.stringify(snap.officeLayout)});</script>
<script>(${panelPlugin.mountSkillLibrary.toString()})(document.getElementById('root'));</script>
<script>(${panelPlugin.mountInspectors.toString()})(document.getElementById('root'));</script>
</body>
</html>`;
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');

  const route = routes.get(url.pathname);
  if (route) {
    route.handler(request, response);
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    try {
      const html = await renderPage(url);
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(html);
    } catch (error) {
      response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('预览渲染失败：' + (error?.stack ?? error));
    }
    return;
  }

  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`事务所预览已启动：http://127.0.0.1:${PORT}`);
  console.log('点击人物查看详情，点击工作区切换范围。Ctrl+C 结束。');
});
