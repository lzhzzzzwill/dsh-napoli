# dsh-napoli

DSH 办公室：**把真实的智能体任务摆成一间屋子**。

工位上是真实活着的 agent；文件筐里是真实的子任务；谁在打字、谁在等问你、谁刚交回结果，都来自 DSH 自己的事件流，不是演出来的。

---

## dsh-napoli

这间海湾办公室由本项目的绘图脚本逐像素生成。蓝色百叶窗外是维苏威山和帆船，室内有柠檬盆栽、摩卡壶、黄铜台灯和蓝白马约利卡花砖。蓝白花砖走廊连接产品设计室、项目会议室、研发测试间、运营财务室和茶水休息区。点击铭牌查看工位陈设和在岗成员，点击大头小人查看当前工具和关联工单。地图支持滚轮缩放、拖动平移和隐藏铭牌；**不提供旋转**——等距位图只有一张，转起来只会变成一张打斜的图，所以干脆不转。执行任务时人物在岗位上工作，工具事件驱动打字、翻阅和举手等动作。空闲成员到茶水间待命。

S0–S7 分别对应项目负责人、产品经理、体验设计师、前端工程师、后端工程师、测试工程师、产品运营和财务专员。点击工位铭牌可查看职责与交付物，宿主内的「按此岗位派活」会选中该角色。角色定义集中在 `src/core/team.js`。旧版派活角色继续可用。

海湾题图采用原创现代日系平涂插画。工具调用与返回控制工位指示灯，子任务开始和结束触发父子工位之间的信封动画。预览中的「回放交接」重播一条示例交接。

**财务岗 S7** 位于运营财务室。点击工位或查看「财务账本」，可按页面选中的工作区或全部工作区汇总 DSH 的模型费。财务岗通过 `office_status` 读取同一口径。插件读取宿主已加载会话和可读历史会话的用量，排除子会话继承的调用。已记录的官方 Flash、V4 Pro 调用按 2026-11-30 的人民币价格和日志时段重新估算；未知时段显示范围，未计价调用单列。平台实扣、工具费和优惠以账户账单为准。[官方定价](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) · [账户账单](https://platform.deepseek.com/usage)

第三方模型可在插件配置的 `financeRates` 数组里逐项填写 `provider`、`model`、`input`、`cacheRead`、`output` 和可选的 `cacheWrite`。每项金额单位均为人民币元／百万 Token，配置后按该路由的固定费率估算。

## 它现在是什么

- **岗位与工位**。有明确分工的 Agent 优先进入对应工位，同岗多人时其余成员显示在过道。当前发起会话优先占 S0，通用会话沿用按活跃度入座的规则。
- **每个 agent 一个动作**：`write/edit`→打字、`read/grep`→翻文件、`bash`→敲命令、`web_search`→上网、`subagent`→派活、`ask_user`→举牌等人（冒气泡）。
- **范围跟着工作区**：你在哪个项目里跟它说话，就只看那个项目的会话。
- **工单 = 真实的活**：`subagent/start` 是"放进文件筐"，`subagent/end` 是"交回来了"，中途每次工具调用都写进 `lastAction`。
- **自动分工**：子智能体没有岗位字段，从名字和任务正文里读（review/测试/验收→测试，implement/实现/修复→开发，plan/方案→策划，doc/README→秘书），读不出来标"未分工"，不编。

模拟层（半小时时间轮、心情体力、8 个社交原语、假工单）**已下线**：页面上没有"推进半小时"这类按钮了，工单也不再由页面捏造。

## 怎么用

装进 profile 后：

- 左侧边栏点「事务所」进入像素办公室，点击人物或用 Tab 选中后按回车，可查看当前工具、工作区和关联工单。地图里滚轮缩放、拖动平移、双击空白处复位；已经链接本目录的 profile 在重载插件并刷新面板后使用新版；
- 在对话里说「看一下办公室」，Agent 会调 `office_status`（只读工具，返回在岗 agent + 真实工单）。

| 工具 | 作用 |
|---|---|
| `office_status` | 在岗智能体（含工位、动作）+ 真实工单（岗位、状态、耗时、最近动作） |
| `office_dispatch` | **派真活**：真的起一个子智能体干活，自动生成工单；可选 `role` 显式分配岗位 |
| `office_talk` | **跟工位打交道**：`say` 递话、`interrupt` 叫停、`handover` 把工单移交给另一个 agent |

| 路由 | 作用 |
|---|---|
| `GET /api/dsh-napoli/state` | 页面快照（平面图、范围、工单、事件流）；`?workspace=<路径>` 锁定范围，`?all=1` 看全部 |
| `POST /api/dsh-napoli/act` | `{kind:'dispatch'}` 派活 · `{kind:'say', target, text}` 递话 · `{kind:'interrupt', target}` 叫停 · `{kind:'handover', ticketId, target}` 移交 · `{kind:'reset'}` 清空历史 |

## 本地预览（不装 DSH）

```bash
node bin/preview.js                        # http://127.0.0.1:4599
node bin/preview.js 4599 --with-agents     # 换端口 + 灌一组假 agent 事件
```

预览使用相同的 Host 路由和页面组件，支持播放动作、查看人物和切换工作区。地图相机与宿主共用挂载函数：滚轮缩放、拖动平移，地址后加 `?zoom=1.4` 打开就是放大后的视角。`--with-agents` 会注入示例事件。真实任务的轮询和派活在 DSH 面板内运行。

![dsh-napoli 的原创像素场景，人物动作来自本地预览注入的事件](docs/napoli-office.png)


## 真机验证过的

| 项 | 结果 |
|---|---|
| 安装 | 本地目录链接装进 `desktop` profile，`application: applied` |
| 侧边栏 / 主面板 | `sidebar.panellist` 与 `main` 槽位里 `dsh-napoli` 均 active |
| 作用域 | 生效前 15 个 agent（所有工作区混在一起）→ 生效后同一工作区 2 个 |
| 真工单 | 派一个子智能体 → 文件筐立刻出现一张 `working` 工单，`lastAction` 跟着它跑 |
| 落盘 | 插件重载后工单还在（`data/live.json`）；重启前没跑完的标 `idle` 并注明状态未知 |
| 派活 | `office_dispatch` 真的起子智能体（provider `spawn`）；T004 走完 `working → done` 全流程 |
| 竞态 | 子 agent 先下线、`subagent/end` 后到，工单仍然收得掉（有回归测试） |

## 目录

```
src/index.js          Host 半侧：office_status / office_dispatch 工具 + /state · /act 路由 + 工单落盘
src/host/bridge.js    真实 agent 桥：事件订阅、名册、动作映射、工单生命周期、排座
src/host/dispatch.js  真实派活：找 provider、挑父 agent、注入岗位人设
src/host/finance.js   财务核算：按路由费率和峰/闲时段估算 DSH 模型费（人民币）
src/core/world.js     世界容器与工单结构（Host 侧在用）
src/core/personas.js  工位布局（Host 用 STATIONS）+ 静态员工人设
src/core/roles.js     岗位表：谁管哪个阶段 + 岗位人设
src/core/team.js      实际团队配置：S0–S7 岗位职责/交付物 + 关键词推断岗位
client.js             浏览器半侧：像素办公室、平面图相机、人物详情、范围条、派活框与工单
src/art/              宿主通过同源路由提供的等距场景和 40×40 人物 PNG 图集
scripts/draw-office.py 使用 Pillow 重绘大头人物和原有办公室素材
scripts/draw-napoli.py 根据 src/art/napoli-layout.json 绘制 dsh-napoli 办公室家具和海湾窗景
bin/preview.js        本地预览服务（参数：`[端口] [seed] [--with-agents]`；URL 加 `?angle=30&zoom=1.4` 直接看某个视角）
```

## 下一步

- [x] **真实派活入口**：页面/工具的"派活"直接 `subagents.startActivation` 起子智能体，自动变工单。provider 默认 `spawn`（`@deepseek-ai/dsh-subagent-spawn-in-process`），认不出时按候选表逐个试，也可在 patch 里配 `subagentProvider`。
- [x] **双向对话 / 叫停 / 移交**：`say` 由同一棵树的 root 转发（DSH 只允许同树成员互发）；`interrupt` 走用户权限；`handover` 只改「现在归谁负责」（`assignedTo`），不动「谁跑的这个活」（`childId`）——否则接管者自己的工单关联会被覆盖。
- [x] **岗位显式分配**：`office_dispatch` / 页面派活框可指定项目、产品、设计、前端、后端、测试或运营；岗位会写进子 agent 的人设前缀（只约束怎么干），并显示在工单上。不指定才回退到关键词推断。
- [x] **context 健康条**：接 `tokenMeter.contextPressure`，每个 agent 一条真实剩余上下文。
- [x] **拆掉模拟层**：`turn.js` / `rules.js` / `actions.js` / `render.js` + `bin/demo.js` + `test/core.test.js` 已删除，`world.js` 只保留 Host 侧导出。
- [x] **平面图相机**：滚轮/加减按钮缩放、拖动平移；相机逻辑是不依赖 React 的挂载函数，本地预览页也直接复用。
- [x] **像素人物与换座**。八种岗位造型各有两套配色，每套包含待机、打字、阅读、思考、举手、交接、行走、岗位工作和喝咖啡九种动作。每个动作使用四帧 40×40 透明 PNG，按岗位选择造型，按会话 ID 选择配色。系统开启减少动态效果时显示静态帧。

## 已知坑

- **没有旋转**：像素画只有一张等距图，绕轴转不出第二个视角（转过只会变成打斜的图），所以旋转已移除；要换视角只能上 3D。
- **茶水间**显示当前范围内的待命名单，地图最多画出三人。展开茶水间，点某人的「递话」可选中这个会话并填写消息。开始任务或等待答复的成员留在工作区。
- **世界是 profile 级单例**：所有会话共用一间办公室，"范围"只过滤显示，不隔离状态。
- **老板桌跟着说话的人走**：在另一个工作区跟它说话，S0 就换成那个 agent。
- **移交不改历史归属**：工单的 `childId` 永远是当初跑它的会话，`assignedTo` 才是「现在归谁」；两者不一致时状态栏会写「归 某某」。
- **事件流是全局的**（按范围过滤后显示），不是每个工位独立的时间线。
- **派活名字有竞态**：`startActivation` 解析时子 agent 通常已上工，名字靠事后覆盖（`labelDispatch`），所以极短的任务里可能看到一瞬间的正文截断名。
- **重载会重建名册**：工单落盘，但 agent 名册靠 `ctx.agents.list()` 重建，插件加载前的短暂空窗里页面可能显示 0 人。
