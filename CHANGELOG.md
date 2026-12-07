# 变更记录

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
