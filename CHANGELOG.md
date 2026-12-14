# 变更记录

## 0.3.3

### 修复

- 侧边栏数据路由补齐 DSH 权限校验：`/api/dsh-napoli/state`、`/act`、`/skills` 与 `/art/*` 现在显式声明 `auth`，不再依赖宿主「未声明即按 required 处理」的默认值。dsh-market 的商品描述正是据此把本插件判为「HTTP 路由未做 DSH 权限校验」。
- 增加同源校验：带 `Origin` 的请求必须与自身 `Host` 头一致，跨站请求由路由直接 403，而不是只靠认证 cookie 的 `SameSite=Strict` 兜底。

## 0.3.2

- 调整会议室、茶水间和测试工位的行走路线及技能管理员的巡走范围，按隔断位置遮挡经过的人物。接到任务时也沿通道返回工位。
- 补充 DSH 0.3.0-rc.1 的桌面安装和升级中断排查说明，测试覆盖 14 个位置间的 182 条有向路线。

## 0.3.1

### 修复

- `engines.dsh` 改为无上界的 `>=0.2.2-rc.5`：原范围 `^0.2.2-rc.5 || ^0.2.3-alpha.0` 的上界是 `<0.3.0`，DSH 升到 0.3.0-rc.1 后插件被版本校验直接拒绝、不再加载。DSH 比较版本时启用 `includePrerelease`，因此去掉上界即可覆盖之后的预发布版与正式版。实际兼容性仍取决于宿主接口

## 0.3.0

### 新功能

- 财务面板按 agent 分摊：每个会话的花费、计价次数、上下文占用同行显示，按花费降序（数据源与总账同一套扫描）
- 技能库可视化：技能清单（来源/模型可调用/最近使用）、地图上的技能库铭牌与技能管理员、任务里提到「技能」会路由到产品运营兼任
- 工位详情卡支持关闭按钮、Esc、点外部关闭；关闭后焦点回到铭牌

### 修复

- 面板整块空白：宿主未注入服务的直接属性访问会抛（`cannot get property ... without inject`），改为只走 `ctx.get()` + 可选方法包装
- 可选服务与 RPC 端点的 getter 抛错也会崩，一并兜住；渲染异常现在显示在面板里并给「重试」
- 工作姿态四帧几乎同图，导致「任务进行时人不动」：桌面/打字/阅读三行重绘（帧差 14→269）

## 0.2.0（首个可发布版本）

### 新功能

- feat: 角色持久身份——岗位绑定常驻子会话，同岗位派活复用并各开一张工单
- feat: 岗位记忆（DSH 一次性子代理不能 prompt 续接，改为自带记忆）
- feat: 岗位记忆上屏（详情区列出每个岗位最近做过什么）
- feat: 命名统一为「那不勒斯事务所」；岗位记忆记下上次结论（lastAssistantMessage）
- feat: 岗位固定人名（马尔科/露琪亚/朱莉娅…），换任务不换人；补 docs/OPERATIONS.md 真机操作手册
- feat(client): 详情卡加关闭按钮，并支持 Esc / 点外面关闭
- feat: 技能库可视化（数据层 + /skills 路由 + 地图上的技能库铭牌与技能管理员 + 面板清单）
- feat: 技能库挂到「产品运营」名下（兼任技能管理员）

### 修复

- fix: liveSnapshot 早退分支补 seats 字段（页面直接读 .length 会抛错）
- fix(talk): 递话失败——rootOf(一次性子代理) 返回它自己，不能拿它当发送方
- fix: 人设改为从岗位职责生成（8 个在岗岗位都有）；岗位枚举与下拉口径对齐
- fix(art): 工作姿态四帧几乎同图，导致'任务进行时人不动'
- fix(client): 面板整块空白——宿主服务直接属性访问会抛
- fix(client): 可选服务与 RPC 端点的 getter 也会抛，一并兜住

### 重构

- refactor(bridge): 抽出 verbs.js（工具名→动作），bridge 599→574 行
- refactor(bridge): 抽出 work.js（工单定位/新建、岗位座位与记忆、落盘），bridge 574→520 行
- refactor(bridge): 抽出 roster.js（名册/快照/范围/座位视角），bridge 520→387 行

### 文档

- docs: 只留一张当前截图，删掉旋转/旧布局的失效预览图

### 杂项

- chore: 声明 engines.dsh 支持版本，清掉运行态调试工单
- chore: provider 字段只放 provider 名（复用由 reused 表示），去掉多余代码块
- chore: 产品中文名统一为「事务所」（面板头/locale/文档）

### 检查点

- checkpoint: 并行改动合入（水面背景/工单折叠/工位固定、范围过滤历史工单、上下文读数、移交幂等），42 测试全绿

### 其他

- baseline: 真实 agent 办公室（派活/递话/叫停/移交 + 像素平面图）
- Publish current office features and bilingual README
- Make English the default README and link the Chinese edition
- Add MIT license and link both README editions
- Merge remote-tracking branch 'origin/master'
- Expand office characters and fix sprite rendering in DSH
