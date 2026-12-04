# dsh-napoli · 事务所

[<kbd>English</kbd>](./README.md)

一个 DeepSeek Harness（DSH）插件，把正在工作的 Agent 画进那不勒斯海湾的一间像素办公室。点开工位可以看谁在执行什么任务、谁在等你答复，以及一张工单最后交给了谁。

![那不勒斯像素办公室里的八个工位和财务账本](docs/preview.png)

## 先看本地预览

已安装 Node.js 和 npm 的电脑可以直接运行以下命令。预览使用示例会话、工单和金额，打开后即可点选人物、切换工作区、滚轮缩放或拖动地图。

```sh
git clone https://github.com/lzhzzzzwill/dsh-napoli.git
cd dsh-napoli
npm run preview -- 4599 --with-agents
```

浏览器打开[本地办公室](http://127.0.0.1:4599)。去掉 `--with-agents` 可以从空办公室开始。

## 接入 DeepSeek Harness

插件声明的宿主版本范围是 `^0.2.3-alpha.2`。如果已安装 DSH CLI，在仓库根目录将插件链接到要使用的 profile。下面以桌面端为例。

```sh
dsh plugin --profile desktop add "dsh-napoli@link:$PWD"
```

在该 profile 中启用或重载插件，刷新面板后打开侧边栏的 **事务所**。在 DSH 对话里说「看一下办公室」也能查询状态。派活需要宿主已启用子智能体服务，并有一个可以发起任务的会话。

## 在办公室里工作

- **看人和任务。** 点人物查看当前会话、工具和工单，点工位查看岗位职责和最近的工作记录。正在执行任务或等待答复的成员留在工作区，空闲成员出现在茶水间。顶栏可跟随当前工作区、锁定某个项目或查看全部。
- **派活与交接。** 例如，选择测试岗，输入「验证登录失败后重试，交付复现步骤和测试结果」。派活会启动或复用真实子会话，并生成工单。可以向成员递话、叫停任务或将工单移交给另一位在岗成员。移交后仍可追溯最初执行任务的会话。
- **看模型费。** 点击运营财务室的 **S7 财务岗**。账本按所选范围汇总已加载和可读历史会话的用量，排除子会话继承的重复记录。默认按 2026-11-30 的人民币价格表估算支持的 DeepSeek 模型；时间信息不足时显示区间，未计价的调用单列。账户实扣可通过账本内的链接核对。
- **接入第三方费率。** 插件配置项 `financeRates` 接受数组，每项填写 `provider`、`model`、`input`、`cacheRead`、`output` 和可选的 `cacheWrite`。金额单位为人民币元／百万 Token。

真实任务的操作步骤、失败提示和岗位记忆机制见[中文操作手册](docs/OPERATIONS.md)。

## 工位对照

| 工位 | 岗位 | 派活字段 |
| --- | --- | --- |
| S0 | 项目负责人 | `lead` |
| S1 | 产品经理 | `product` |
| S2 | 体验设计师 | `design` |
| S3 | 前端工程师 | `frontend` |
| S4 | 后端工程师 | `backend` |
| S5 | 测试工程师 | `qa` |
| S6 | 产品运营 | `growth` |
| S7 | 财务专员 | `finance` |

有专岗的发起会话使用对应工位，项目负责人或未指定岗位的发起会话优先使用 S0。同岗位优先安排执行任务或等待答复的成员。

## 开发

| 工具 | 功能 |
| --- | --- |
| `office_status` | 查询在岗成员、工单和费用估算 |
| `office_dispatch` | 按任务说明和可选岗位派活 |
| `office_talk` | 递话、叫停或移交 |

```sh
npm test
```

宿主入口是 `src/index.js`，页面在 `client.js`，岗位定义在 `src/core/team.js`。工单和岗位记忆默认保存在本地的 `data/live.json`。原创像素素材已随仓库提供。修改美术时，可用 Python 和 Pillow 运行 `scripts/draw-office.py` 与 `scripts/draw-napoli.py` 重新绘制。

## 许可证

本项目采用 [MIT 许可证](./LICENSE)。
