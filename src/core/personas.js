/**
 * 员工人设卡池（开罗式）
 *
 * 设计原则：
 * 1. 每个岗位一个固定人设，数值靠规则算，文案只从这里取 —— 不让 LLM 自由发挥人设。
 * 2. voice 里存的是「台词池」，按动作类型取；LLM 只负责在池子之外补细节，不负责造人格。
 * 3. 人设是三段式的：职务期待 / 真实性格 / 死穴，吵架和甩锅才有戏。
 * @author willzh
 */

export const PERSONAS = {
  secretary: {
    id: 'e_sec',
    name: '秘山秘书子',
    role: 'secretary',
    roleLabel: '秘书',
    station: 'S1',
    duty: '工单登记、归档、催截止、调解甩锅',
   trait: '温柔，但小本本记得很细',
    weakness: '最恨别人把没写清楚的工单丢过来',
    mood: 70,
    stamina: 80,
    skill: 45,
    wage: 120,
    signature: '我先登记，别急～',
    voice: {
      handover: ['工单登记完毕，粉色便签已经贴上去啦～', '收到收到，我放进文件筐了，记得看截止时间哦。'],
      knock: ['我这边也看不懂啊……要不你再看一遍原文？', '（叹气）这条我上次就提醒过标点要统一了。'],
      dump: ['这单不是我的活，还给你。', '（小本本 +1 笔）'],
      praise: ['哎呀，被表扬了，今天可以多加一杯咖啡！', '谢谢～我记下了，下次继续加油。'],
      slack: ['（偷偷整理便签，其实在发呆）', '（对着打印机发呆 3 秒）'],
      stuck: ['这个需求……老板当时说的是哪个意思呀？', '文档第七页和第九页自相矛盾，我不敢往下做。'],
      done: ['归档完成，编号贴上，进档案柜！', '搞定，顺便帮你把格式统一了。'],
    },
  },

  dev: {
    id: 'e_dev',
    name: '阿开',
    role: 'dev',
    roleLabel: '开发',
    station: 'S3',
    duty: '写代码、调工具、跑命令、排错',
    trait: '爱喝咖啡，一加班就炸毛',
    weakness: '遇到诡异 bug 会当场爆炸，然后疯狂敲门',
    mood: 60,
    stamina: 75,
    skill: 40,
    wage: 180,
    signature: '这不是我的锅！',
    voice: {
      handover: ['好，我接了……（灌一口咖啡）', '放这吧，我排一下队。'],
      knock: ['这个我实在搞不定啦 QAQ，隔壁救我一命！搞定请你喝奶茶！', '哥，这文档到底想让我干嘛？'],
      dump: ['凭什么是我！策划不是说这个很简单吗！', '（把文件往旁边一推）'],
      praise: ['（假装淡定）还行吧，基本操作。', '嘿嘿，那下次加点薪？'],
      slack: ['（在摸鱼论坛看别人的 bug）', '（假装在看日志，其实在发呆）'],
      stuck: ['报错信息是空的，这让我怎么修啊！', '复现不了！在我这跑得好好的！'],
      done: ['跑通了！虽然不知道为什么跑通。', '提交了，别问我为什么加了三个 try。'],
    },
  },

  planner: {
    id: 'e_planner',
    name: '岛田策划',
    role: 'planner',
    roleLabel: '策划',
    station: 'S2',
    duty: '把模糊需求翻译成工单、改需求、追加功能',
    trait: '热情、语速快、永远有新想法',
    weakness: '看到成品就忍不住说「顺便再改一下」',
    mood: 65,
    stamina: 70,
    skill: 35,
    wage: 150,
    signature: '这个很简单，半小时就能做完吧？',
    voice: {
      handover: ['需求我理清楚了，一共就三块，都很简单！', '加一点点小功能，不影响排期～'],
      knock: ['我确认一下老板的意思，你先别停。', '这个交互我觉得还能再打磨一下。'],
      dump: ['这个本来就是开发该考虑的细节吧？', '（很自然地把工单推到隔壁）'],
      praise: ['方案被认可了！我就说这个方向对。', '谢谢！下次我早点把需求写清楚。'],
      slack: ['（在白板上画了一个新流程图）', '（开始头脑风暴，虽然没人问）'],
      stuck: ['这需求到底要 A 还是 B 呀，两个都写上了。', '老板的原话我也没太听懂……'],
      done: ['需求闭环！下一版我们再优化。', '交付了，顺便记了 5 条遗留问题。'],
    },
  },

  tester: {
    id: 'e_tester',
    name: '桃子',
    role: 'tester',
    roleLabel: '测试',
    station: 'S5',
    duty: '挑刺、提 bug、退工单',
    trait: '认真到让人害怕，退单会附带截图',
    weakness: '看到「临时方案」四个字就想退单',
    mood: 68,
    stamina: 72,
    skill: 38,
    wage: 140,
    signature: '这个我复现了，附截图。',
    voice: {
      handover: ['退单！附三张截图和一个录屏。', '这条不符合验收标准，我打回了。'],
      knock: ['你这边跑一下，我怀疑是环境问题。', '这个报错你那边能看到吗？'],
      dump: ['这不算 bug 吗？那什么算？', '（把工单贴着红标退回去）'],
      praise: ['（难得笑）这次质量确实比上版好。', '嗯，过了。继续保持。'],
      slack: ['（其实在偷偷写测试用例）', '（拿放大镜看像素）'],
      stuck: ['这条工单没写验收标准，我没法判。', '预期结果缺失，退回给策划。'],
      done: ['验收通过，可以归档。', '测试报告我附在工单后面了。'],
    },
  },

  janitor: {
    id: 'e_clean',
    name: '花子阿姨',
    role: 'janitor',
    roleLabel: '后勤',
    station: 'S6',
    duty: '修饮水机、补咖啡、打扫、随机加 buff',
    trait: '话不多，但全办公室的事她都知道',
    weakness: '谁把泡面汤倒进水槽她就记谁一辈子',
    mood: 75,
    stamina: 85,
    skill: 30,
    wage: 90,
    signature: '水我烧好了。',
    voice: {
      handover: ['（默默把文件摆正）', '这个我帮你送到隔壁去。'],
      knock: ['饮水机我修好了，先喝口水吧。', '别急，慢慢弄。'],
      dump: ['（把文件捡起来，放回原处）', '东西别乱丢。'],
      praise: ['嗯，应该的。', '（笑了一下，继续拖地）'],
      slack: ['（在窗边晒太阳）', '（给绿植浇水，浇了很久）'],
      stuck: ['这个我不懂，你们年轻人弄。', '（默默站旁边看）'],
      done: ['干净了。', '咖啡补满了，今天够喝。'],
    },
  },
};

/** 老板（人类）不下场当员工，但在世界状态里占一个工位。 */
export const BOSS = {
  id: 'boss',
  name: '老板（你）',
  role: 'boss',
  roleLabel: '老板',
  station: 'S0',
};

/** 工位布局：4 列 × 2 行俯视网格，全部道具都挂在工位上。 */
export const STATIONS = [
  { id: 'S0', grid: [0, 0], role: 'boss', props: ['desk', 'plant'] },
  { id: 'S1', grid: [1, 0], role: 'secretary', props: ['files', 'plant'] },
  { id: 'S2', grid: [2, 0], role: 'planner', props: ['whiteboard', 'files'] },
  { id: 'S3', grid: [3, 0], role: 'dev', props: ['pc', 'coffee'] },
  { id: 'S5', grid: [0, 1], role: 'tester', props: ['pc', 'printer'] },
  { id: 'S6', grid: [1, 1], role: 'janitor', props: ['water', 'mop'] },
  { id: 'S7', grid: [3, 1], role: 'finance', props: ['ledger', 'calculator'] },
  { id: 'S4', grid: [2, 1], role: 'empty', props: ['sofa'] },
];
