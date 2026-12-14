# dsh-napoli · 事务所

中文 | [English](./README.en.md)

[![Version](https://img.shields.io/github/package-json/v/lzhzzzzwill/dsh-napoli?label=version&color=blue)](./package.json) [![DSH](https://img.shields.io/badge/dsh-%3E%3D0.2.2--rc.5-orange)](./package.json) [![GitHub stars](https://img.shields.io/github/stars/lzhzzzzwill/dsh-napoli?style=flat&label=stars&color=blue)](https://github.com/lzhzzzzwill/dsh-napoli/stargazers) [![License: MIT](https://img.shields.io/badge/license-MIT-brightgreen)](./LICENSE)

一个 DeepSeek Harness（DSH）插件，把正在工作的 Agent 画进那不勒斯海湾的一间像素办公室：八张工位，每张有个固定的人。屏幕上能看到谁在做什么、谁在等你答复、一张工单最后交给了谁——也能在同一块界面上派活、递话、叫停、把工单转给别人。

![像素办公室：八张工位、技能库和按 agent 分摊的账单](docs/preview.png)

## 能做什么

| | |
| --- | --- |
| **真实平面图** | 画的是真实 DSH 会话：在干活的会打字、翻文件、敲命令或举牌等人；空闲的人会自己走去茶水间和会议室。范围条可跟随当前项目、锁定某个项目或看全部。 |
| **工位上是固定的人** | S0 是阿米娜、S5 是朱莉娅。接新活会开新会话，但人不变，并且这个人最近做过的工单和结论会带进新的 prompt。 |
| **派活** | 一个输入框 + 可选岗位：启动真实子智能体、生成工单、把人放到工位上。 |
| **递话** | 给在跑的 agent 递话、叫停，或把工单移交给另一个在岗成员。移交后工单仍保留最初执行它的会话。 |
| **技能库** | 技能柜按当前工作区列出 DSH 技能：来源、描述、调用权限，以及运行期间观察到的最近一次成功加载。产品运营（S6）兼任技能管理员。 |
| **花费** | 账本先汇总所选范围，再把同一套数字拆到每个人：金额、计价次数、上下文占用各一行。 |
| **上下文** | 每个在岗会话可展开看上级、窗口占用、组成估算、累计 Token，以及最近八次有用量记录的输入规模。 |

![详情卡：会话、当前工具、工单、岗位记忆，旁边是按 agent 分摊的账单](docs/detail.png)

## 先看本地预览

已安装 Node.js 和 npm 的电脑：

```sh
git clone https://github.com/lzhzzzzwill/dsh-napoli.git
cd dsh-napoli
npm run preview -- 4599 --with-agents
```

浏览器打开[本地办公室](http://127.0.0.1:4599)。去掉 `--with-agents` 从空办公室开始；加 `?open=1` 会展开第一张详情卡，方便截图。

## 接入 DeepSeek Harness

已在 DSH `0.3.0-rc.1` 验证加载。先启动一次桌面端完成初始化，再完全退出。在仓库目录运行以下命令，安装后重新打开 DSH。

```sh
dsh plugin --profile desktop add "dsh-napoli@link:$PWD"
```

macOS 若找不到 `dsh`，可将命令开头的 `dsh` 替换为 `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`。本地链接依赖当前目录，移动仓库后需要重新安装。升级中断时可查阅[安装排查](./docs/OPERATIONS.md#install)。

包已发布到 npm（当前最新 0.3.3），用 `dsh plugin add dsh-napoli` 即可装发布版。无论哪种方式，都要在该 profile 里启用或重载插件，刷新面板后打开侧边栏的 **事务所**。在 DSH 对话里说「看一下办公室」也能查询状态。派活需要宿主已启用子智能体服务，并有一个可以发起任务的会话。

## 办公室里的一切对应什么

| 办公室里的 | 在 DSH 里是 |
| --- | --- |
| 工位上的一个人 | 一个 agent 会话，带它的 `station` 和岗位 |
| 岗位 | `lead` / `product` / `design` / `frontend` / `backend` / `qa` / `growth` / `finance`，定义在 `src/core/team.js` |
| 工单 | 一次子智能体运行：prompt、状态、工具动作、交付、时间线 |
| 岗位记忆 | 这个岗位最近三张工单 + 各自的收尾消息，下次派活时写进 prompt |
| 技能柜 | 当前工作区的 `sessionSkillCatalog`，加上 `tool/call` 里 `skill` 工具的加载记录 |
| 账本 | 按会话统计 token 用量，用公开的人民币价目表估算 |

## 工位对照

| 工位 | 岗位 | 常驻 | 派活字段 |
| --- | --- | --- | --- |
| S0 | 项目负责人 | 阿米娜 | `lead` |
| S1 | 产品经理 | 林澄 | `product` |
| S2 | 体验设计师 | 露兹 | `design` |
| S3 | 前端工程师 | 恩佐 | `frontend` |
| S4 | 后端工程师 | 阿琼 | `backend` |
| S5 | 测试工程师 | 朱莉娅 | `qa` |
| S6 | 产品运营（兼技能库管理员） | 阿德约拉 | `growth` |
| S7 | 财务专员 | 美咲 | `finance` |

产品和设计在产品设计室，前端、后端和测试在研发测试间，运营和财务在运营财务室，项目负责人坐在会议室旁。坐不下的成员站在过道里，不会凭空消失。有专岗的发起会话使用对应工位，项目负责人或未指定岗位的发起会话优先使用 S0。同岗位优先安排正在执行任务或等待答复的成员。

## 已知限制

- **“常驻”是岗位，不是同一个会话。** DSH 的一次性子会话结束后无法再用 `prompt` 续接，所以办公室没法真的“一直跟同一个 agent 说话”。延续的是岗位记忆：最近几张工单和它们的收尾消息会进入下一次派活的 prompt。
- **一个 profile 只有一间办公室。** 范围条过滤的是“看哪些会话”，不是跑多个独立办公室。
- **界面不编造数据。** 读不到的上下文显示「暂无读数」；未计价的调用单列而不是算成 ¥0；插件重启前没跑完的工单标成未知，不写成完成。
- **金额是估算。** 支持的 DeepSeek 模型按 2026-11-30 的人民币价目表与闲时/峰时估算；第三方路由只有在 `financeRates` 配了费率时才计价。以平台实扣账单为准。

## 接入第三方费率

插件配置项 `financeRates` 接受数组，每项填写 `provider`、`model`、`input`、`cacheRead`、`output` 和可选的 `cacheWrite`，单位为人民币元／百万 Token。

## 文档

- [操作手册](./docs/OPERATIONS.md) —— 每个控件的入口、失败时看到什么、为什么需要岗位记忆。
- [设计说明](./docs/DETAIL.md) —— 宿主桥、页面与绘图脚本之间的数据流。
- [变更记录](./CHANGELOG.md) —— 0.3.2、0.3.1 及更早版本。

## 开发

| 工具 | 功能 |
| --- | --- |
| `office_status` | 查询在岗成员、工单和费用估算 |
| `office_dispatch` | 按任务说明和可选岗位派活 |
| `office_talk` | 递话、叫停或移交 |

```sh
npm test          # 77 个测试，不需要网络，也不需要宿主
```

| 路径 | 内容 |
| --- | --- |
| `src/index.js` | 宿主入口：工具、路由、落盘 |
| `src/host/` | `bridge`（事件）、`dispatch`、`talk`、`work`（工单/座位/记忆）、`roster`（快照）、`skills`、`finance`、`naming`、`verbs` |
| `src/core/` | `team.js`（岗位）、`world.js`（状态）、`personas.js` |
| `client.js` | 页面：等距平面图、人物、账本、技能柜 |
| `scripts/` | `draw-office.py`、`draw-napoli.py` —— 像素素材是生成的，不是手绘 |
| `bin/preview.js` | 本地预览服务（真宿主 + 真页面 + 示例数据） |

工单、岗位记忆和座位默认保存在本地的 `data/live.json`。`test/art.test.js` 会解码图集，工作姿态退回成静止图时测试会失败。

## 许可证

MIT，见 [LICENSE](./LICENSE)。
