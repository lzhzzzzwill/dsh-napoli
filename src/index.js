/**
 * DSH 插件入口。
 *
 * 现在只做三件事：
 *   1. 把真实 agent 桥接进办公室（事件订阅在 host/bridge.js）；
 *   2. 注册一个只读工具 office_status，让 Agent 看到在岗同事和真实工单；
 *   3. 注册 /state 给侧边栏页面；/act 留作下一步"真实派活"的入口，模拟层已下线。
 *
 * 模拟时间轮、假工单、8 个社交原语都不再注册 —— 工单现在是子智能体的真实任务。
 * @author willzh
 */

import { createWorld, turnClock } from './core/world.js';
import { contextText } from './host/context.js';
import { createFinance, financeText } from './host/finance.js';
import { workspaceRegistry, scopeMatcher, officeDirectory } from './host/directory.js';
import { TEAM } from './core/team.js';
import { roleCard, DISPATCH_ROLES } from './core/roles.js';
import { dispatchWork } from './host/dispatch.js';
import { sayTo, interruptAgent, handoverTicket, reviewTicket } from './host/talk.js';
import { reviewSnapshot } from './host/review.js';
import { readFile } from 'node:fs/promises';
import { createWorkStore, reconcileOpenWork } from './host/storage.js';
import { createSkillLibrary } from './host/skills.js';
import { fileURLToPath } from 'node:url';
import { mountBridge } from './host/bridge.js';
import { liveSnapshot, seatBoss, setWorkspaceFocus, inWorkspace, scopedTickets, ticketWorkspace, restoreTicketWorkspaces } from './host/roster.js';
import { serializeWork, hydrateWork } from './host/work.js';

export const name = 'dsh-napoli';
export const inject = ['tools', 'webServer'];

const officeLayout = JSON.parse(await readFile(new URL('./art/napoli-layout.json', import.meta.url), 'utf8'));

const STATE_PATH = '/api/dsh-napoli/state';
const ACT_PATH = '/api/dsh-napoli/act';

/** 统一的工具输出：一段文本，渲染成 text 块（registry 要的是原生 JSON Schema）。 */
const textOut = () => ({
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: { text: { type: 'string' } },
    required: ['text'],
  },
  render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
});

const now = (world) => world.meta.day > 1 ? `${world.meta.day} 日 ${turnClock(world.meta.turn)}` : turnClock(world.meta.turn);

/** 页面快照：只下发展示需要的字段，不把整个世界（含 rng 函数、bonds 历史）丢给浏览器。 */
function officeState(ctx, world, finance, workspace = world.live?.workspace ?? null) {
  const registered = workspaceRegistry(ctx);
  const matches = scopeMatcher(registered, workspace);
  const cost = finance.report(workspace, matches);
  const directory = officeDirectory(registered, world, finance.sessionRecords(), matches);
  const live = liveSnapshot(world, workspace, true, entry => matches(directory.members.get(entry.id)?.project.path));
  live.workspaces = directory.workspaces;
  for (const member of [...live.agents, ...live.aisle]) {
    const info = directory.members.get(member.id);
    member.name = info.agent.name;
    member.hostName = info.agent.hostName;
    member.agentLabel = info.agent.label;
    member.projectTitle = info.project.title;
    member.conversationTitle = info.conversation.title;
    member.parent = info.agent.parent;
    member.isSubagent = info.agent.isSubagent;
    info.agent.role = member.role;
    info.agent.status = member.status;
  }
  return {
    ok: true,
    officeLayout,
    storage: world.storage ?? null,
    team: TEAM,
    finance: cost,
    projects: directory.projects,
    meta: {
      day: world.meta.day,
      turn: world.meta.turn,
      clock: turnClock(world.meta.turn),
      money: Math.round(world.meta.money),
      reputation: Math.round(world.meta.reputation),
      turnsPerDay: 8,
    },
    // 工位几何：页面靠它画房间平面图（grid = [列, 行]），没有它就只能排一排卡片
    stations: world.stations.map((s) => ({
      id: s.id,
      grid: s.grid,
      role: s.role,
      teamRole: Object.keys(TEAM).find(key => TEAM[key].station === s.id),
      props: s.props ?? [],
    })),
    employees: Object.values(world.employees).map((e) => ({
      id: e.id,
      name: e.name,
      station: e.station,
      roleLabel: e.roleLabel,
      duty: roleCard(e).duty,
      mood: Math.round(e.mood),
      stamina: Math.round(e.stamina),
      slack: Math.round(e.slack),
      skill: Math.round(e.skill ?? 0),
      status: e.status,
      attentionUsed: e.attentionUsed,
      attentionMax: e.attentionMax,
    })),
    tickets: Object.values(world.tickets).filter(t => matches(ticketWorkspace(world, t))).map((t) => ({
      id: t.id,
      title: t.title,
      spec: t.spec ?? '',
      cwd: ticketWorkspace(world, t),
      note: t.note ?? '',
      result: t.result ?? '',
      completionSummary: t.completionSummary ?? '',
      ...reviewSnapshot(t, ticketWorkspace(world, t)),
      priority: t.priority,
      status: t.status,
      real: Boolean(t.real),
      role: t.role ?? null,
      roleLabel: t.role ? DISPATCH_ROLES[t.role]?.label ?? t.role : '未分工',
      progress: Math.round(t.progress ?? 0),
      owner: t.assignedTo ?? t.childId ?? null,
      startedAt: t.startedAt ?? null,
      endedAt: t.endedAt ?? null,
      lastAction: t.lastAction ?? '',
    })),
    // 在岗的真实智能体（没有 agents 服务的 profile 里 available=false，页面就不画这块）
    live,
    events: world.events.filter((e) => !e.cwd || matches(e.cwd)).slice(-28).map((e) => ({
      id: e.id,
      day: e.day,
      clock: e.clock,
      type: e.type, at: e.at, from: e.from, to: e.to, ticketId: e.ticketId,
      text: e.text || e.speech || e.question || '',
    })),
  };
}

export async function apply(ctx, config = {}) {
  /** 注册即副作用：统一挂到 ctx.effect 上，插件卸载时自动摘掉。 */
  const install = (run, label) => {
    if (typeof ctx.effect === 'function') ctx.effect(run, label);
    else run();
  };

  /**
   * 工具定义：把简写的参数表编译成 registry 需要的 JSON Schema。
   * 刻意不 import @deepseek-ai/dsh-tools —— 本地目录安装时它可能解析不到，
   * 而 registry 接受的就是普通 JSON Schema，不需要那个包装。
   */
  const parametersSchema = (spec = {}) => {
    const properties = {};
    const required = [];
    for (const [key, def] of Object.entries(spec)) {
      const { required: isRequired, ...rest } = def;
      properties[key] = rest;
      if (isRequired) required.push(key);
    }
    return {
      type: 'object',
      properties,
      additionalProperties: false,
      ...(required.length ? { required } : {}),
    };
  };

  const tool = (spec) => ({ ...spec, parameters: parametersSchema(spec.parameters) });

  const world = createWorld({ seed: config.seed ?? 20261129 });

  const finance = createFinance(ctx, config.financeRates);
  const snapshot = workspace => officeState(ctx, world, finance, workspace);
  const skillLibrary = createSkillLibrary(ctx, world);

  // 工单落盘：工单是真实的活，不能因为插件重载就消失。
  // config.storeDir === null 时不落盘（预览器与测试用）
  const storeDir =
    config.storeDir === null ? null : config.storeDir ?? fileURLToPath(new URL('../data/', import.meta.url));
  const store = createWorkStore(storeDir, () => serializeWork(world), ctx.logger);
  world.storage = store.status;
  const persist = store.schedule;
  let restored = false;
  await store.load(payload => {
    // Reject malformed snapshots up front rather than silently replacing them.
    if (!payload?.tickets || typeof payload.tickets !== 'object' || Array.isArray(payload.tickets)) return false;
    if (!Object.values(payload.tickets).every(ticket => ticket && typeof ticket === 'object' && typeof ticket.id === 'string')) return false;
    restored = hydrateWork(world, payload);
    return restored;
  });

  /** 谁在跟我说话，谁坐老板桌 —— 每次工具调用前刷新一次。 */
  const refreshBoss = () => {
    try {
      const initiator = ctx.get?.('agents')?.currentInitiator?.();
      if (!initiator?.id) return;
      seatBoss(world, initiator.id);
      // 办公室跟着对话所在的工作区走：你在哪个项目里跟它说话，就只看那个项目
      const session = ctx.get?.('sessions')?.get?.(initiator.id);
      const cwd = session?.header?.cwd;
      if (typeof cwd === 'string' && cwd) {
        const roots = workspaceRegistry(ctx).filter(ws => inWorkspace(cwd, ws.path));
        roots.sort((a, b) => b.path.length - a.path.length);
        setWorkspaceFocus(world, roots[0]?.path || cwd);
      }
    } catch {
      /* 没有 agents 服务：不影响其他功能 */
    }
  };

  // 真实智能体桥：订阅 agent/subagent 事件，把在岗名册和交互写进办公室事件流。
  // 卸载时 ctx.effect 会摘掉全部订阅，不需要手动管理。
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => mountBridge(ctx, world, { onChange: persist, skillLibrary }), 'dsh-napoli: agent bridge');
  } else {
    mountBridge(ctx, world, { onChange: persist, skillLibrary });
  }

  if (restored && reconcileOpenWork(world)) persist();
  void restoreTicketWorkspaces(world, ctx, persist);

  // 老板是"你"，不在员工表里，但也要能上班、能递工单
  const BOSS_VIEW = { id: 'boss', name: '老板', roleLabel: '老板', mood: 100, stamina: 100, slack: 0, status: 'boss' };
  const pick = (id) => (id === 'boss' ? BOSS_VIEW : world.employees[id] ?? null);

  // ── 工具 1：看办公室 ──────────────────────────────────────────────
  install(
    () =>
      ctx.tools.register(
        tool({
          name: 'office_status',
          description:
            '查看 dsh-napoli 办公室的在岗智能体、工位、当前动作、真实工单和 DSH 模型费估算。询问金额消耗、角色上下文、上级会话或模型用量时可调用。用户询问「办公室」或「事务所」时使用。',
          parameters: {},
          output: textOut(),
          execute() {
            refreshBoss();
            const live = liveSnapshot(world);
            const scopeLabel = live.scoped ? live.scope : '全部工作区';
            const agents = [...live.agents, ...live.aisle];
            const lines = agents.map(
              (a) =>
                `  ${a.station ?? '过道'} ${a.name}` +
                (a.role ? ` · ${DISPATCH_ROLES[a.role]?.label ?? a.role}` : '') +
                (a.action ? ` · ${a.action}${a.tool ? `(${a.tool})` : ''}` : ' · ' + (a.status === 'running' ? '在岗工作' : a.status)) +
                ' · 会话 ' + (a.realName || a.name) + ' [' + a.id + ']' + (a.parent ? ' · 上级 ' + a.parent : '') + ' · ' + contextText(a),
            );
            const tickets = scopedTickets(world, live.scope);
            const nameOf = new Map([...live.agents, ...live.aisle].map((a) => [a.id, a.name]));
            const elapsed = (t) => {
              if (!t.startedAt) return '';
              const ms = (t.endedAt ?? Date.now()) - t.startedAt;
              return ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} 秒` : `${Math.round(ms / 60000)} 分钟`;
            };
            const ticketLines = tickets
              .slice(-12)
              .map(
                (t) =>
                  `  ${t.id}${t.role ? ` [${DISPATCH_ROLES[t.role]?.label ?? t.role}]` : ''} ${t.title} — ${t.status}` +
                  `${t.assignedTo && t.assignedTo !== t.childId ? ` · 归 ${nameOf.get(t.assignedTo) ?? String(t.assignedTo).slice(0, 8)}` : ''}` +
                  `${t.startedAt ? ` · ${elapsed(t)}` : ''}${t.lastAction ? ` · 最近 ${t.lastAction}` : ''}`,
              );
            return Promise.resolve({
              text:
                `在岗智能体 ${agents.length}（范围：${scopeLabel}）\n` +
                (agents.length ? lines.join('\n') : '  （这个工作区现在没有活着的 agent）') +
                `\n\n真实工单 ${tickets.length}\n` +
                (tickets.length
                  ? ticketLines.join('\n')
                  : '  （还没有真实的活：让 agent 派一个子任务，它就会出现在这里）') + '\n\n' + financeText(finance.report(live.scope)),
            });
          },
        }),
      ),
    'dsh-napoli: office_status',
  );

  // ── 工具 2：派活（真的起一个子智能体）──────────────────────────────
  install(
    () =>
      ctx.tools.register(
        tool({
          name: 'office_dispatch',
          description:
            '从办公室派一个真实的子智能体任务出去：会真的起一个子 agent 干活，并自动在文件筐里生成一张工单。' +
            '适合把一件独立的活交出去、自己继续做别的。派之前先 office_status 看一眼有没有空工位。',
          parameters: {
            prompt: { type: 'string', required: true, description: '任务说明，写清楚验收标准；子 agent 看不到当前对话' },
            name: { type: 'string', description: '可选的短名字，例如 reviewer / docs；会显示成工位上的名字' },
            role: {
              type: 'string',
              enum: Object.keys(DISPATCH_ROLES),
              description:
                '岗位可选 lead 项目、product 产品、design 设计、frontend 前端、backend 后端、qa 测试、growth 运营、finance 财务。亦支持已有的办公室角色。' +
                '指定后会给子 agent 一段岗位人设（只约束怎么干），并显示在工单上；不指定则按关键词推断。',
            },
          },
          output: textOut(),
          execute(args) {
            refreshBoss();
            return dispatchWork(ctx, world, {
              prompt: args.prompt,
              name: args.name,
              role: args.role,
              provider: config.subagentProvider,
            }).then((result) => {
              if (!result.ok) {
                const why = {
                  'empty-prompt': '任务说明是空的',
                  'no-subagent-service': '这个 profile 没有 subagent 服务',
                  'no-subagent-provider': '没有可用的 subagent provider',
                  'no-live-agent': '现在没有活着的 agent 可以当父任务',
                }[result.error] ?? result.error;
                return { text: `派不出去：${why}` };
              }
              const ticketId = result.ticketId;
              const why = result.reuseError ? `\n（复用常驻会话失败，已新开：${result.reuseError}）` : '';
              const reused = result.reused ? '（复用常驻会话）' : '';
              return {
                text: (ticketId
                  ? `派出去了：${ticketId}（子会话 ${result.childId.slice(0, 8)}，provider ${result.provider}）${reused}`
                  : `派出去了（子会话 ${result.childId.slice(0, 8)}），工单还在登记中`) + why,
              };
            });
          },
        }),
      ),
    'dsh-napoli: office_dispatch',
  );

  // ── 工具 3：跟某个工位说话 / 叫停 / 移交 ────────────────────────────
  install(
    () =>
      ctx.tools.register(
        tool({
          name: 'office_talk',
          description:
            '跟办公室里某个在岗 agent 打交道：say 递一句话（它会读并在下一轮响应）、' +
            'interrupt 叫停它正在跑的活、handover 把一张工单移交给另一个 agent（改归属并把任务正文转过去）。' +
            'target 可以填工位上的名字，也可以填会话 id。',
          parameters: {
            action: { type: 'string', required: true, enum: ['say', 'interrupt', 'handover'], description: '动作' },
            target: { type: 'string', required: true, description: '接收人：工位上的名字或会话 id' },
            text: { type: 'string', description: 'say 要说的话' },
            ticket_id: { type: 'string', description: 'handover 要移交的工单 id' },
            note: { type: 'string', description: 'handover 时附加的说明（不填就用工单正文）' },
          },
          output: textOut(),
          execute(args) {
            refreshBoss();
            const describeError = ({ error, candidates }) => ({
              'ambiguous-target': '同名成员，请指定会话 ID：' + (candidates ?? []).map(c => [c.name, c.id, ...c.tickets].join(' · ')).join('；'),
              'closed-ticket': '这张工单已经结束',
              'handover-pending': '这张工单正在移交',
              'closed-during-handover': '投递期间原工单已结束，未更改归属',

              'empty-text': '要说的话是空的',
              'no-such-agent': `没有这个工位：${args.target}`,
              'no-such-ticket': `没有这张工单：${args.ticket_id ?? '(未填)'}`,
              'no-subagent-service': '这个 profile 没有 subagent 服务',
              'already-owns': '这张单子已经在他手上了',
              'not-in-tree': '不在同一棵子代理树里，或它已经结束，递不进去',
              'no-sender': '找不到能代发的 agent',
              'session-not-resumable': '该会话无法续接，请打开原会话发送，或选择其他收件人',
            })[error] ?? error;

            if (args.action === 'interrupt') {
              const result = interruptAgent(ctx, world, { target: args.target });
              return Promise.resolve({ text: result.ok ? `已叫停 ${args.target}` : `停不下来：${describeError(result)}` });
            }
            if (args.action === 'handover') {
              return handoverTicket(ctx, world, { ticketId: args.ticket_id, target: args.target, note: args.note }).then((result) =>
                result.ok
                  ? { text: `已把 ${result.ticketId} 移交给 ${args.target}（原负责人 ${String(result.from).slice(0, 8)}）` }
                  : { text: `移交失败：${describeError(result)}` },
              );
            }
            return sayTo(ctx, world, { target: args.target, text: args.text }).then((result) =>
              result.ok ? { text: `话已经递到 ${args.target} 的桌上` } : { text: `递不过去：${describeError(result)}` },
            );
          },
        }),
      ),
    'dsh-napoli: office_talk',
  );

  /** 读一个请求头，兼容 Headers 实例与普通的小写键对象。 */
  const headerValue = (headers, name) => {
    if (!headers) return undefined;
    if (typeof headers.get === 'function') return headers.get(name) ?? undefined;
    const raw = headers[name];
    return Array.isArray(raw) ? raw[0] : raw;
  };

  /**
   * 本插件所有 HTTP 路由的准入规则。
   *
   * 1. 显式返回 `required`，不依赖宿主「未声明 auth 即按 required 处理」的默认值，
   *    让「这条路由受 DSH 认证保护」在代码里可读、可检。
   * 2. 带 `Origin` 的请求必须与自己的 `Host` 一致。浏览器的认证 cookie 是
   *    SameSite=Strict，跨站本来就带不上凭据；这一层让跨站请求在路由侧直接 403，
   *    而不是只靠浏览器的 cookie 策略兜底。
   */
  const sameOriginRequired = (request) => {
    const origin = headerValue(request?.headers, 'origin');
    if (origin === undefined || origin === '') return 'required';

    const host = headerValue(request?.headers, 'host');
    if (typeof host !== 'string' || host === '') return 'deny';

    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      return 'deny';
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'deny';
    return parsed.host === host ? 'required' : 'deny';
  };

  // ── 侧边栏页面的数据通道 ─────────────────────────────────────────
  for (const file of ['room.png', 'desks.png', 'characters.png', officeLayout.characterAtlas, 'napoli-office.png', 'napoli-water.png', 'napoli-bay.png']) {
    const image = await readFile(new URL('./art/' + file, import.meta.url));
    install(() => ctx.webServer.register({
      kind: 'exact',
      path: '/api/dsh-napoli/art/' + file,
      auth: sameOriginRequired,
      handler(req, res) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { allow: 'GET, HEAD' });
          return res.end();
        }
        res.writeHead(200, { 'content-type': 'image/png', 'content-length': image.length, 'cache-control': 'no-cache' });
        res.end(req.method === 'HEAD' ? undefined : image);
      },
    }), 'dsh-napoli: ' + file);
  }

  const sendJson = (res, status, payload) => {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(JSON.stringify(payload));
  };

  install(() => ctx.webServer.register({
    kind: 'exact',
    path: '/api/dsh-napoli/skills',
    auth: sameOriginRequired,
    async handler(req, res) {
      if (req.method !== 'GET') return sendJson(res, 405, { error: 'method-not-allowed' });
      let scope;
      try {
        scope = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('workspace') || null;
      } catch {
        return sendJson(res, 400, { error: 'bad-workspace' });
      }
      return sendJson(res, 200, await skillLibrary.report(scope));
    },
  }), 'dsh-napoli: skill library');

  const readBody = (req) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > 64 * 1024) {
          reject(new Error('body too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });

  install(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: STATE_PATH,
        auth: sameOriginRequired,
        handler(request, response) {
          if (request.method !== 'GET' && request.method !== 'HEAD') {
            sendJson(response, 405, { ok: false, error: 'method-not-allowed' });
            return;
          }
          // ?workspace=<路径> 覆盖当前范围；?all=1 表示看全部工作区
          let workspace;
          try {
            const url = new URL(request.url ?? '/', 'http://127.0.0.1');
            if (url.searchParams.get('all') === '1') workspace = null;
            else if (url.searchParams.has('workspace')) workspace = url.searchParams.get('workspace') || null;
          } catch {
            /* 解析失败就用当前焦点 */
          }
          sendJson(response, 200, snapshot(workspace));
        },
      }),
    'dsh-napoli: state route',
  );

  install(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: ACT_PATH,
        auth: sameOriginRequired,
        handler: async (request, response) => {
          if (request.method !== 'POST') {
            sendJson(response, 405, { ok: false, error: 'method-not-allowed' });
            return;
          }
          let body;
          try {
            body = JSON.parse((await readBody(request)) || '{}');
          } catch (error) {
            sendJson(response, 400, { ok: false, error: `bad-request: ${error?.message ?? error}` });
            return;
          }

          const workspace = body?.workspace === null || typeof body?.workspace === 'string' ? body.workspace : world.live?.workspace;
          if (body?.kind === 'dispatch') {
            const result = await dispatchWork(ctx, world, {
              prompt: body.prompt, workspace,
              name: body.name,
              role: body.role,
              provider: config.subagentProvider,
            });
            if (!result.ok) {
              sendJson(response, 400, { ok: false, error: result.error });
              return;
            }
            const ticketId = result.ticketId ?? null;
            sendJson(response, 200, { ok: true, childId: result.childId, ticketId, state: snapshot(workspace) });
            return;
          }

          if (body?.kind === 'say') {
            const result = await sayTo(ctx, world, { workspace, target: body.target, text: body.text });
            sendJson(response, result.ok ? 200 : 400, { ...result, state: snapshot(workspace) });
            return;
          }

          if (body?.kind === 'interrupt') {
            const result = interruptAgent(ctx, world, { workspace, target: body.target });
            sendJson(response, result.ok ? 200 : 400, { ...result, state: snapshot(workspace) });
            return;
          }

          if (body?.kind === 'handover') {
            const result = await handoverTicket(ctx, world, {
              workspace, ticketId: body.ticketId,
              target: body.target,
              note: body.note,
            });
            sendJson(response, result.ok ? 200 : 400, { ...result, state: snapshot(workspace) });
            return;
          }

          if (body?.kind === 'review') {
            const result = await reviewTicket(ctx, world, {
              workspace, ticketId: body.ticketId, decision: body.decision,
              reason: body.reason, reviewVersion: body.reviewVersion,
            });
            const status = result.ok ? 200 : ['stale-review', 'review-pending'].includes(result.error) ? 409 : 400;
            sendJson(response, status, { ...result, state: snapshot(workspace) });
            return;
          }

          // 清空工单历史（真删，不是假装）。
          if (body?.kind === 'reset') {
            world.tickets = {};
            if (world.live) {
              world.live.seats = {};
              world.live.seatsByWorkspace = {};
            }
            persist();
            sendJson(response, 200, { ok: true, state: snapshot(workspace) });
            return;
          }

          // 模拟层已下线：推时间、下假工单、8 个社交原语都不再生效。
          // 路由先留着，下一步接"真实派活"（dispatch）。
          sendJson(response, 410, {
            ok: false,
            error: 'simulation-retired',
            message: '模拟层已下线：工单来自真实的子智能体任务，不再由页面捏造。',
          });
          return;
        },
      }),
    'dsh-napoli: act route',
  );

  ctx.on?.('dispose', async () => {
    finance.close();
    await store.close();
    ctx.logger?.info?.(
      `[dsh-napoli] 下线：在岗 ${Object.keys(world.live?.agents ?? {}).length}，工单 ${Object.keys(world.tickets).length}`,
    );
  });

  ctx.logger?.info?.(
    `[dsh-napoli] 开张：${Object.keys(world.employees).length} 名员工，${world.stations.length} 个工位`,
  );
}
