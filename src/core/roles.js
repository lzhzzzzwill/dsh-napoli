// @author willzh
import { TEAM } from './team.js';

/**
 * 岗位分工。
 *
 * 一句话：**每个角色只能干自己那一段的活**，跨岗不是报错，是一句吐槽 + 一点代价。
 * 三个维度：
 *   1. actions —— 这个人能对别人做什么（8 个交互原语里，他只会其中几个）；
 *   2. stages  —— 这个人能让工单停在哪个阶段往前走（文件筐/排期/开发/验收）；
 *   3. duty    —— 页面上一句话职责，让人一眼看出分工。
 *
 * 这张表是"角色"的唯一权威：改分工只改这里，别散在 turn.js / actions.js 里。
 */

export const ROLES = {
  secretary: {
    label: '秘书',
    duty: '接单排期，把单子递给对的人',
    actions: ['note', 'handover', 'knock', 'praise', 'call_boss', 'peek', 'clock_out'],
    stages: ['queued'],
    // 派单快、扛不住重活：接得多但体力掉得也快
    speed: 0.9,
  },
  planner: {
    label: '策划',
    duty: '把模糊需求拆成能做的活',
    actions: ['note', 'handover', 'knock', 'praise', 'peek', 'call_boss', 'clock_out'],
    stages: ['queued'],
    speed: 0.6,
  },
  dev: {
    label: '开发',
    duty: '推进度，最吃体力',
    actions: ['note', 'knock', 'dump', 'peek', 'call_boss', 'clock_out'],
    stages: ['working'],
    // 被逼急了会甩锅，但不贴表扬（他是被表扬的那个）
    speed: 1,
  },
  tester: {
    label: '测试',
    duty: '验收打分，能打回重做',
    actions: ['note', 'knock', 'dump', 'praise', 'peek', 'call_boss', 'clock_out'],
    stages: ['review'],
    speed: 0.7,
  },
  janitor: {
    label: '后勤',
    duty: '补咖啡修设备，抬全员状态',
    actions: ['note', 'knock', 'praise', 'peek', 'clock_out'],
    stages: [],
    speed: 0.5,
  },
};

export const DISPATCH_ROLES = { ...ROLES, ...TEAM };

/** 工单阶段 → 哪个岗位说了算。谁不在这个位置上，单子就不动。 */
export const STAGE_OWNER = {
  working: 'dev',
  review: 'tester',
};

export const roleOf = (emp) => (emp ? ROLES[emp.role] : undefined);

/** 这个人能不能做这件事（交互原语）。 */
export function canAct(emp, action) {
  const role = roleOf(emp);
  return Boolean(role && role.actions.includes(action));
}

/** 这个人能不能让停在 status 的工单往前走。 */
export function canAdvance(emp, status) {
  const owner = STAGE_OWNER[status];
  const role = roleOf(emp);
  if (!owner || !role) return false;
  return role.stages.includes(status) && emp.role === owner;
}

/** 跨岗时的一句吐槽（失败也是内容，不是异常）。 */
export function refuse(emp, action) {
  const role = roleOf(emp);
  const label = role?.label ?? '这人';
  const words = {
    handover: '文件筐不是我这层该碰的，你找对人再说。',
    dump: '甩锅也得看岗位，我这锅不接。',
    praise: '表扬贴纸归我贴，别人别抢。',
    knock: '敲门的事我不熟，你问别人。',
  };
  return `${emp?.name ?? label}：「${words[action] ?? '这不是我的活。'}」`;
}

/** 快照用：岗位信息扁平化，页面直接画。 */
export const roleCard = (emp) => {
  const role = roleOf(emp);
  return role ? { label: role.label, duty: role.duty } : { label: '待定', duty: '' };
};

/**
 * 派活时写给子智能体的人设：只约束"怎么干"，不改任务本身。
 * 分工表说谁能做什么，这里说"你现在是那个人"。
 */
export const ROLE_PERSONA = {
  secretary:
    '你是这个团队的秘书。你负责接单、排期、把单子递给对的人；遇到要动手实现的活，说清楚交给谁，不要自己写代码。',
  planner:
    '你是这个团队的策划。你把模糊需求拆成能做的活，写清边界和验收标准；不写实现代码，也不替开发拍技术方案。',
  dev:
    '你是这个团队的开发。你只做实现，写完要说清改了什么、怎么验证；不擅自扩大范围，也不用改测试结论。',
  tester:
    '你是这个团队的测试。你只验收：挑毛病、给可复现的问题、说明是否通过；不写新功能，不顺手修代码。',
  janitor:
    '你是这个团队的后勤。你只管环境与清理（依赖、临时文件、缓存、脚本健康）；不动业务代码。',
};

/** 这个岗位的人设前缀；不认识就返回空串，不编人设。 */
export function personaFor(role) {
  if (Object.hasOwn(TEAM, role)) {
    const { label, duty, output } = TEAM[role];
    return `你是这个团队的${label}。${duty}按本次任务选用交付物（${output}），交接时标明完成情况与待确认事项。`;
  }
  return ROLE_PERSONA[role] ?? '';
}
