# dsh-napoli · 那不勒斯事务所

一个 DeepSeek Harness（DSH）插件，把正在工作的 Agent 画进那不勒斯海湾的一间像素办公室。点开工位可以看谁在执行什么任务、谁在等你答复，以及一张工单最后交给了谁。

A DeepSeek Harness (DSH) plugin that puts live agents in a pixel-art office overlooking the Bay of Naples. Select a desk to see what someone is working on, who is waiting for your reply, and where a ticket went after a handoff.

[中文说明](#中文说明) · [English guide](#english-guide) · [工位对照 / Desk map](#desk-map) · [开发 / Development](#development)

![那不勒斯像素办公室，含八个岗位和财务账本 / The Naples pixel office with eight desks and the finance ledger](docs/preview.png)

## 中文说明

### 先看本地预览

已安装 Node.js 和 npm 的电脑可以直接运行以下命令。预览使用示例会话、工单和金额，打开后即可点选人物、切换工作区、滚轮缩放或拖动地图。

```sh
git clone https://github.com/lzhzzzzwill/dsh-napoli.git
cd dsh-napoli
npm run preview -- 4599 --with-agents
```

浏览器打开[本地办公室](http://127.0.0.1:4599)。去掉 `--with-agents` 可以从空办公室开始。

### 接入 DeepSeek Harness

插件声明的宿主版本范围是 `^0.2.3-alpha.2`。如果已安装 DSH CLI，在仓库根目录将插件链接到要使用的 profile。下面以桌面端为例。

```sh
dsh plugin --profile desktop add "dsh-napoli@link:$PWD"
```

在该 profile 中启用或重载插件，刷新面板后打开侧边栏的 **事务所**。在 DSH 对话里说「看一下办公室」也能查询状态。派活需要宿主已启用子智能体服务，并有一个可以发起任务的会话。

### 在办公室里工作

- **看人和任务。** 点人物查看当前会话、工具和工单，点工位查看岗位职责和最近的工作记录。正在执行任务或等待答复的成员留在工作区，空闲成员出现在茶水间。顶栏可跟随当前工作区、锁定某个项目或查看全部。
- **派活与交接。** 例如，选择测试岗，输入「验证登录失败后重试，交付复现步骤和测试结果」。派活会启动或复用真实子会话，并生成工单。可以向成员递话、叫停任务或将工单移交给另一位在岗成员。移交后仍可追溯最初执行任务的会话。
- **看模型费。** 点击运营财务室的 **S7 财务岗**。账本按所选范围汇总已加载和可读历史会话的用量，排除子会话继承的重复记录。默认按 2026-11-30 的人民币价格表估算支持的 DeepSeek 模型；时间信息不足时显示区间，未计价的调用单列。账户实扣可通过账本内的链接核对。
- **接入第三方费率。** 插件配置项 `financeRates` 接受数组，每项填写 `provider`、`model`、`input`、`cacheRead`、`output` 和可选的 `cacheWrite`。金额单位为人民币元／百万 Token。

真实任务的操作步骤、失败提示和岗位记忆机制见[中文操作手册](docs/OPERATIONS.md)。

## English guide

### Run the local preview

With Node.js and npm installed, run the commands below. The preview uses sample sessions, tickets, and expenses. Click a character to inspect their work, switch workspaces, or use the wheel and drag gestures to explore the floor.

```sh
git clone https://github.com/lzhzzzzwill/dsh-napoli.git
cd dsh-napoli
npm run preview -- 4599 --with-agents
```

Open the [local office](http://127.0.0.1:4599). Omit `--with-agents` to start with an empty office.

### Connect to DeepSeek Harness

The package declares a DSH compatibility range of `^0.2.3-alpha.2`. With the DSH CLI installed, run the following from the repository root to link the checkout to the desktop profile.

```sh
dsh plugin --profile desktop add "dsh-napoli@link:$PWD"
```

Enable or reload the plugin in that profile, refresh the panel, and open **事务所** in the sidebar. You can also ask your agent to “show me the office.” Dispatching work requires the host’s subagent service and a session that can initiate a task.

### Working in the office

- **Inspect work.** Select a character for their session, current tool, and tickets. Select a desk for its responsibilities and recent work. Agents who are working or waiting for a reply stay on the floor. Idle agents gather in the break room. The workspace selector can follow the active project, stay on one project, or show all projects.
- **Delegate and hand off.** For example, select QA and ask, “Test retry after a failed login and report the reproduction steps and result.” Dispatch starts or reuses a real subagent session and opens a ticket. You can message a colleague, interrupt a task, or transfer a ticket to another active agent. The ticket retains its original session after a handoff.
- **Review model costs.** Open **S7 Finance** in the operations and finance room. The ledger aggregates usage from loaded sessions and readable session history within the selected scope. It excludes records inherited by child sessions. Supported DeepSeek models are estimated using the November 30, 2026 CNY price table. The ledger shows a range when timing is uncertain, lists unpriced calls separately, and links to the account statement for actual charges.
- **Set third-party rates.** Each entry in the plugin’s `financeRates` array takes `provider`, `model`, `input`, `cacheRead`, `output`, and an optional `cacheWrite`. Rates are in CNY per million tokens.

<a id="desk-map"></a>

## 工位对照 / Desk map

| 工位 / Desk | 岗位 / Role | 派活字段 / Role ID |
| --- | --- | --- |
| S0 | 项目负责人 · Project lead | `lead` |
| S1 | 产品经理 · Product manager | `product` |
| S2 | 体验设计师 · UX designer | `design` |
| S3 | 前端工程师 · Frontend engineer | `frontend` |
| S4 | 后端工程师 · Backend engineer | `backend` |
| S5 | 测试工程师 · QA engineer | `qa` |
| S6 | 产品运营 · Product operations | `growth` |
| S7 | 财务专员 · Finance specialist | `finance` |

有专岗的发起会话使用对应工位，项目负责人或未指定岗位的发起会话优先使用 S0。同岗位优先安排执行任务或等待答复的成员。

Initiating sessions with an assigned specialty use that desk. Project leads and initiating sessions without a specialty take priority at S0. When several agents share a role, working agents and those waiting for input have seating priority.

<a id="development"></a>

## 开发 / Development

| 工具 / Tool | 功能 / Purpose |
| --- | --- |
| `office_status` | 查询在岗成员、工单和费用估算 / Read the roster, tickets, and cost estimate |
| `office_dispatch` | 按任务说明和可选岗位派活 / Dispatch a task with an optional role |
| `office_talk` | 递话、叫停或移交 / Message an agent, interrupt a task, or hand off a ticket |

```sh
npm test
```

宿主入口是 `src/index.js`，页面在 `client.js`，岗位定义在 `src/core/team.js`。工单和岗位记忆默认保存在本地的 `data/live.json`。原创像素素材已随仓库提供。修改美术时，可用 Python 和 Pillow 运行 `scripts/draw-office.py` 与 `scripts/draw-napoli.py` 重新绘制。

The host entry point is `src/index.js`, the panel is in `client.js`, and desk roles are defined in `src/core/team.js`. Tickets and role memory are stored locally in `data/live.json` by default. The original pixel art ships with the repository. To redraw it, run `scripts/draw-office.py` and `scripts/draw-napoli.py` with Python and Pillow.
