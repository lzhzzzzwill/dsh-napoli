/**
 * 在岗团队：每个岗位有一个固定的"人"（name），而不是每次派活换一个新会话名。
 * 工位显示的是这个人；真实子会话名放在详情里（换任务不改人）。
 * @author willzh
 */
export const TEAM = {
  lead:     { station: 'S0', label: '项目负责人', short: '项目', group: '项目统筹', duty: '确定目标与优先级，拆分任务，协调跨岗依赖和上线节奏。', output: '里程碑、依赖清单、上线决策', name: '阿米娜' },
  product:  { station: 'S1', label: '产品经理', short: '产品', group: '产品设计', duty: '梳理用户场景，定义需求范围、业务规则和验收标准。', output: '需求文档、用户流程、验收清单', name: '林澄' },
  design:   { station: 'S2', label: '体验设计师', short: '设计', group: '产品设计', duty: '设计交互流程和视觉稿，标注组件状态、尺寸与异常反馈。', output: '交互原型、视觉规范、设计标注', name: '露兹' },
  frontend: { station: 'S3', label: '前端工程师', short: '前端', group: '技术研发', duty: '实现界面与交互，完成接口联调、性能检查和端侧验证。', output: '页面实现、组件、联调记录', name: '恩佐' },
  backend:  { station: 'S4', label: '后端工程师', short: '后端', group: '技术研发', duty: '设计接口和数据结构，实现服务逻辑，验证可靠性。', output: '接口契约、服务实现、验证结果', name: '阿琼' },
  qa:       { station: 'S5', label: '测试工程师', short: '测试', group: '质量保障', duty: '设计测试用例，复现缺陷，执行回归并给出发布验收结论。', output: '测试用例、缺陷清单、验收报告', name: '朱莉娅' },
  growth:   { station: 'S6', label: '产品运营', short: '运营', group: '业务运营', duty: '制定运营计划，定义数据口径，分析转化与用户反馈；兼任技能库管理员，盯技能使用、标注长期没人用的技能并报告缺口。', output: '运营方案、指标看板、效果复盘、技能使用报告', name: '阿德约拉' },
  finance:  { station: 'S7', label: '财务专员', short: '财务', group: '财务核算', duty: '用 office_status 核对当前工作区的 DSH 模型用量、角色会话上下文与人民币估算，标明覆盖范围和未计价调用。', output: '模型费用汇总、角色上下文统计、用量对账说明', name: '美咲' },
};

const hints = [
  ['finance', /财务|费用核算|用量对账|模型费|金额消耗|\bfinance\b|\baccountant\b/i],
  ['frontend', /前端|front[ -]?end|页面实现/i], ['backend', /后端|back[ -]?end|服务端/i],
  ['qa', /测试工程师|回归测试|质量保障|\bqa\b/i], ['design', /体验设计|交互设计|视觉设计|设计师|\b(?:ui|ux|designer)\b/i],
  // 技能库由运营兼任，所以技能相关的任务也路由到 growth
  ['growth', /产品运营|用户运营|增长运营|运营复盘|技能|\bgrowth\b/i], ['product', /产品经理|产品需求|需求文档|\bprd\b|product manager/i],
  ['lead', /项目负责人|项目管理|项目统筹|project lead/i],
];
/**
 * 岗位人设：从 label/duty/output 生成，只约束"怎么干"。
 * 不再手写一份 — 岗位职责改了，人设自动跟着改。
 */
export const personaOf = (role) => {
  const job = TEAM[role];
  if (!job) return '';
  return `你是这个团队的${job.label}。职责：${job.duty}交付：${job.output}只做这个岗位范围内的事；越界的工作交给对应岗位，不要顺手改。`;
};

export const inferTeam = text => hints.find(([,pattern]) => pattern.test(String(text ?? '').replaceAll('_',' ')))?.[0];
