# 网页版 Demo 工作方案

状态：方案（已二次审查并完善视觉与细节规范，尚未改代码）。依据是 `plan/` 里的数据集说明、能力与披露 / 地理图集 / 训练算力赛道 三份现有工作说明，以及 `DV_project/course_project_description.md`。

下文把内容分成三类：

- **已有**：队友页面里现在就能打开的功能。
- **改造**：保留原图，但改变它在统一 Demo 里的位置、视觉样式、时长或交互范围。
- **新增**：现有三份作品都没有的图或编码。

Git 历史里已经删掉的模型对比、工作问卷和用途小图不算现有功能，不进 Demo。

---

## 1. 项目定位与课程对齐

四人小组交付一个可运行的**英文单页叙事 Demo**，外加课程报告。Demo 不是三份作品的导航目录，而是一条能在 5–8 分钟内讲完的逻辑主线。

- **主题**：**From a Model Race to an AI Industrial System**（从模型竞赛到 AI 工业系统）
- **核心问题**：不是“谁赢了”，而是——训练规模如何扩张？测得的能力如何变化？地理、算力基础设施与组织投入如何支撑它？这些能力又如何在数学研究中留下公开痕迹？
- **语言约定**：网页正文、控件、图例、提示、无障碍标签统一英文；每张主图在 `docs/charts/` 下留一份英文技术说明（含 Design Rationale），便于写报告时直接引用。本目录的中文文档仅作内部规划。

课程评价标准对应表：

| 评价维度 | 在本 Demo 中的落点 |
| --- | --- |
| 设计理由（Design Rationale） | 每章严格遵循“一个问题 → 一张主图 → 一句结论 → 一条限制”，每图均有编码取舍说明 |
| 避免致命设计错误 | 连续量用单调感知色阶；暗底色阶遵循“高值更亮”；ECI 不用面积；不把不同口径的 H100e 画成虚构流向；禁用彩虹色与无意义饼图 |
| 数据类型丰富度 | 时间序列、定量双变量、地理空间、分类构成、显式不确定性全部拥有独立主图 |
| 不确定性可视化 | ECI 垂直置信区间；五家实验室算力估计的 5%–95% 区间（对数尺度） |
| 工程与交互质量 | 统一数据预处理管线 + manifest 校验；跨图模型/国家联动、构成切换、独立 Explore 工作台 |
| 数据洞察 | 相近算力下 ECI 仍可分化；模型研发地理与机房地理口径不同；招聘广告与论文披露均只是代理指标 |

---

## 2. 故事线设计

英文标题与封面引言是翻页上实际出现的文字；中文标题保留这一章要让读者带走的判断。每一章先是一页纯文字封面，再进入该章的图。主线只呈现精简、高信息密度的视图；完整时间轴与复杂筛选统一收入 Explore。

首页标题为 *From a Model Race to an AI Industrial System*。引言：

> Use the arrows to move through one view at a time. Each chapter opens with a question, then the evidence.

### 01 · 一个跑者变成一场竞赛（1950–2026）

- **英文标题**：*One runner becomes a crowded race*
- **封面引言**：
  > How did a recorded training run turn from a solitary experiment into a crowded track?
- **问题**：训练算力的记录是怎样从一次孤立实验变成拥挤赛道的？
- **主图**：训练算力赛道 的 Canvas 赛道（改造：统一为深色精密赛道风格，默认精简播放关键节点）。
- **叙事展开**：空赛道起幕，Theseus 在 1950 年以 40 FLOP 入场。
  > Each runner is a model. Distance to the right is recorded training compute, not intelligence. Lanes are parameter-count bands. Color is one displayed domain.
  精简主线只停靠关键里程碑：Perceptron → 跨越 10^6、10^9、10^15 FLOP → AlexNet → Transformer → GPT-3 → FLAN 137B（10^24）→ Grok 3（10^26）。完整 76 年细粒度旁白保留在 Explore。
  > By 2026 the track is crowded. A lead here is a compute record. It does not rank capability.
- **结论**：七十六年里，有记录的训练规模跨越了数十个数量级，领域也从孤立实验演变为多条并行的竞赛赛道。
- **限制**：横轴做了密度拉伸，间距不是 FLOP 的直接倍数；无算力记录的 notable 模型不在场上；缺测不是零。

### 02 · 更多算力是否带来更强能力（2023–2026）

- **英文标题**：*Does more compute bring a stronger score?*
- **封面引言**：
  > Since 2023, how has measured capability moved, and does a similar training effort land on a similar score?
- **问题**：2023 年以来，测得的综合能力如何演进？相近的训练投入是否一定得到相近分数？
- **主图**：能力与披露 的 ECI 时间图（新增垂直置信区间）→ FLOP–ECI 散点图；matched-ECI 改为选中模型后的侧边比较抽屉，不单独占一整章。
- **叙事展开**：从算力赛道切入 2023–2026 的能力坐标系。纵轴为 ECI，形状区分开放（圆）、封闭（方）与其他（菱形），两条中性线标注开放与封闭前沿。
  > ECI is an index, not a percentage. These scores come from the current snapshot; they are not a live leaderboard from each release day.
  悬停或选中任意模型时，沿 **Y 轴绘制垂直置信区间（`eci_ci_low`–`eci_ci_high`）**；默认不全量展开，避免 274 条竖线遮挡前沿趋势。
  接着切换至对数 FLOP × 线性 ECI 散点。点击有算力记录的模型后，显示 0.5–2× FLOP 比较带；若该模型同时有参数量，侧边面板展示最多 6 个双条件近邻的 ECI 点差（保留 Llama 3-70B、Phi-4、Qwen2.5-32B 三个快捷示例）。
- **结论**：前沿能力持续上升，但训练 FLOP 不能单独解释 ECI；开放与封闭是两条独立前沿，不预设二者必然收敛。
- **限制**：274 个 ECI 模型中仅约 104 个有有效正 FLOP；点差基于点估计；参数量非 MoE 激活参数。

### 03 · 竞赛落在什么地方

- **英文标题**：*Where does the race actually sit?*
- **封面引言**：
  > Do the organizations that build the models, the countries with the highest scores, and the rooms that house the machines belong to the same places?
- **问题**：模型研发、最高能力与物理机房是否落在同一批国家？
- **主图**：地理图集 的二维 Equal Earth 地图（改造：保留三个叙事预设按序切换，三维柱移入 Explore）。
- **叙事展开**：依次切换三个叙事视图：
  1. 累计发布的 AI 模型数（面积编码）
  2. 截至所选年份的各国最高 ECI（等大圆点 + 感知均匀顺序色阶）
  3. 数据中心 H100 当量（面积编码）
  > Model countries are where the developing organizations are based. Data-center countries are where the facilities are recorded. A symbol sits on a country anchor, not on a street address.
  播放期间比例尺锁定全时期范围。
- **结论**：研发记录的地理与物理机房的地理高度相关，但统计口径不同，不能合并解释为“算力流向”。
- **限制**：跨国模型在每个参与国各计一次；93 个园区中 77 个位于美国；历史功率与造价为估计值，缺失不等于零。

### 04 · 机房数字背后是带区间的估计

- **英文标题**：*An interval behind the facility numbers*
- **封面引言**：
  > How much compute can the frontier labs actually use, and how wide is the uncertainty around that estimate?
- **问题**：前沿实验室实际可用的算力有多大？这些估计的不确定性有多宽？
- **主图**：新增五家实验室 H100e 区间图。（考虑加入扩展新图（目前还没有加）：芯片所有权季度格局）
- **叙事展开**：覆盖 OpenAI、Anthropic、Google DeepMind、Meta Superintelligence Labs、SpaceXAI 的年末估计（2023 仅 OpenAI，2024/2025 为五家）。对数横轴上画出 P5–中位数–P95 区间，按实验室分行，并以细线连接同一实验室 2024 与 2025 年的中位数。
  > These are estimated chips used for research, training, and inference. The bar is a 90% interval, not a measurement error from a meter. Ownership is a different table and is not drawn as a flow into these labs.
- **结论**：两年间可用算力显著抬升，但各实验室的不确定性跨度差异极大（Meta 与 Google DeepMind 区间最宽），中位数不能读成精确名次。
- **限制**：本版数据不含中国前沿实验室；芯片所有权表中的云厂商存量不能与实验室使用量直接加减。

### 05 · 扩张的侧影：组织投入与学术披露

- **英文标题**：*The shadow beside the expansion*
- **封面引言**：
  > Hiring ads and disclosed papers look out from the same years, through different windows. Where are the labs advertising, and when do mathematics papers say they used AI?

本幕分为两个并行的观察窗口，明确标注二者时间范围与主体不同，**不构成因果链**。

- **05A · 组织扩张（2026-03 至 2026-10）**
  - **问题**：OpenAI 与 Anthropic 在公开招聘中把岗位投向哪些职能？
  - **主图**：新增两幅同步堆叠面积图（Research、Compute、Product、Go-to-market、Corporate），默认 7 日移动平均在招数，支持切换为 100% 构成视图。
  > An open posting is an advertisement, not a hire and not a headcount. One posting can cover several seats or stay up after it is filled.
- **05B · 学术采用痕迹（2023-01 至 2026-09）**
  - **问题**：arXiv 数学论文中，公开承认使用 AI 的比例何时上升、不同子领域差异多大？
  - **主图**：能力与披露 的 Global 总体折线 + 18 子领域 × 月份热力图（改造：暗底亮度反转色阶，确保高比例更亮、零值沉底、缺月斜线纹理）。
  > A disclosure is not proof of use, and a missing sentence is not proof of absence. The global rate is not the average of the fields.
- **结论**：能力扩张的同一时期，前沿实验室的招聘远不止研究岗位，数学论文的公开披露率也在攀升——二者共同呈现了 AI 向组织与科研实践渗透的侧面。

### 结语

- **英文标题**：*What the Track Could Not Hold*

It began with a single runner on an empty track.

Seventy-six years later, the track is crowded. Yet compute alone cannot tell the whole story.

Beyond the track, capabilities rise unevenly. Infrastructure concentrates across borders. Estimates reveal both scale and uncertainty. Laboratories recruit beyond research, and traces of AI emerge in scientific disclosures.

What began as a record of training compute has become a portrait of a system.

But every view has its limits.

Compute is not capability.
An index is not a percentage.
A country anchor is not an address.
Ownership is not use.
A job posting is not a hire.
A disclosure is not a complete record of adoption.
What is missing remains unknown, not zero.

The race is what we could see.
The system is what the race alone could never explain.

【对应中文：赛道所无法容纳的

故事始于一条空旷的赛道，上面只有一位跑者。

七十六年后，赛道已变得拥挤。然而，仅凭算力无法讲述完整的故事。

赛道之外，能力以不同的节奏提升；基础设施在不同国家呈现集中分布；估算揭示了规模，也揭示了不确定性；实验室的招聘延伸至研究之外，AI 的痕迹逐渐出现在科研论文的公开披露之中。

最初关于训练算力的记录，逐渐成为一幅系统的画像。

但每一种观察都有其边界。

算力不等于能力。
指数不等于百分比。
国家定位点不等于具体地址。
所有权不等于实际使用。
招聘启事不等于实际录用。
公开披露不是技术采用的完整记录。
缺失意味着未知，而非零。

竞赛，是我们能够看见的部分。
而系统，是仅凭竞赛永远无法解释的全貌。】

下方提供统一入口进入 **Explore Workbench**。

---

## 3. 图表清单与取舍

| 章节 | 图表 | 类别 | 来源 | 在主线中的角色 |
| --- | --- | --- | --- | --- |
| 序章 | 训练算力赛道 | 改造 | 训练算力赛道 | 开场，默认精简关键节点 |
| 第一幕 | ECI 时间图 + 垂直置信区间 | 已有 + 新增编码 | 能力与披露（`eci_ci_low/high`） | 能力演进主图 |
| 第一幕 | FLOP–ECI 散点 | 已有 | 能力与披露 | 投入与能力关系 |
| 第一幕 | matched-ECI | 改造 | 能力与披露 | 散点选中后的侧边比较面板 |
| 第二幕 | 世界地图三预设 | 改造 | 地理图集 | 地理分布主图（默认二维） |
| 第三幕 | 实验室可用算力区间图 | 新增（必做） | `ai_chip_users/year_end_by_lab.csv` | 显式不确定性主图 |
| 第三幕 | 芯片所有权季度格局 | 新增（可选） | `ai_chip_owners/quarters_by_chip_type.csv` | 主线稳定后有余力再加 |
| 第四幕 4A | 招聘构成堆叠面积图 | 新增（必做） | `frontier_lab_hiring_open_roles_by_category.csv` | 组织投入对比 |
| 第四幕 4B | 数学论文披露折线 + 热力图 | 已有（配色改造） | 能力与披露 | 学术采用痕迹 |
| Explore | 完整赛道、三维地图、导出、机构/时间自由筛选 | 已有功能下沉 | 三人 | 不干扰主叙事阅读节奏 |

**明确不纳入本版的数据**：AI 公司融资/收入/使用量、88 个单项基准分数与 EDI（口径零散、易分散主线焦点）。

---

## 4. 新增图表编码规范

### 4.1 实验室可用算力区间图

- **数据**：11 行年末估计（`h100e_p5`、`h100e_med`、`h100e_p95`）。
- **编码**：每家实验室一行；横轴为对数 H100e；P5–P95 用 2px 水平区间线段加端点短竖线，中位数用实心菱形或亮色圆点；2024 与 2025 分上下微错位或用不同明度区分，并用虚线连接中位数体现增长方向。
- **反误导**：不用从 0 起步的柱状图，避免把 P5 下界误读为“确定拥有的基数”。无 2023 年记录的实验室留空，不补零。按 2025 中位数排序并注明区间重叠意味着排名不唯一。
- **交互**：悬停/键盘聚焦展示 P5、中位数、P95 精确值与估计生成日期（2026-09-09）。

### 4.2 招聘构成堆叠面积图

- **数据**：`frontier_lab_hiring_open_roles_by_category.csv`，16 小类聚合为 5 大类（Research、Compute、Product、Go-to-market、Corporate），Other 归入底部注释说明，不单独占用强辨识色。
- **编码**：Anthropic 与 OpenAI 并排（窄屏上下）共享同一时间轴、同一纵轴比例尺与同一套 5 色。提供 `Count (7d avg)` 与 `Share (%)` 切换按钮。
- **平滑与透明**：主图形用 7 日移动平均降噪；悬停十字准线同时显示 7 日均值与当日原始计数。在图注写明约 3% 修订分类噪声。

### 4.3 ECI 垂直置信区间

- **数据**：直接读取 `eci_scores.csv` 现有的 `eci_ci_low` 与 `eci_ci_high`。
- **编码**：默认绘制点估计以保证前沿阶梯线干净；悬停、点击或键盘聚焦模型时，沿 **Y 轴**绘制垂直误差线（带上下短横帽），Tooltip 同步给出 `ECI (95% CI: low–high)`。
- **可选开关**：在图右上角提供一个轻量开关 `Show all CI`（默认关闭），方便老师检查全量不确定性。

### 4.4 可选：芯片所有权季度格局

- 仅在前三项完成验收后实施。按所有者画季度 H100e 中位数折线；点击某一所有者后展开其 P5–P95 半透明误差带。保留 `China`、`China (smuggled)`、`Other` 原始聚合口径，不画流向实验室的桑基图。

---

## 5. 现有作品收敛与改造

- **训练算力赛道**：保留双层 Canvas、参数量赛道、领域色、前沿环和旁白结构；重绘为深色精密底板，移除米纸边框与厚重投影；将 `app.js` 封装为支持 `mount(container, options)` / `destroy()` 的独立模块，避免切换章节时残留 `requestAnimationFrame`。
- **能力与披露**：保留全部数据规则（完整历史前沿、FLOP 缺失不补零、数学各自独立分母）。主线隐藏全局多选机构框和双独立时间条，仅保留核心图表、单模型点选与三个预设示例；完整筛选留在 Explore。matched-ECI 固定默认 1.25× 阈值收入侧边面板。
- **地理图集**：保留 Equal Earth、面积成正比圆、ECI 等大点、排名与时间播放。主线移除 Midnight/Daylight 切换器与三维入口，由全站统一深色主题接管；三维柱（deck.gl 懒加载）与 CSV/SVG 导出全部收进 Explore。
- **公共外壳**：删除三套重复页头、页脚与“About the data”说明，统一由页面顶部精简导航和底部方法论弹窗承担。

---

## 6. 美术设计风格与视觉系统（科技感 · 高级简约 · 易读）

整体视觉定位为 **Editorial Scientific Dark（科研期刊级深色极简风）**：参考 Stripe Press、The Pudding 深色专题与现代科学仪器的克制感——**靠精密排版、高对比度层级、克制的冷色调和清晰数据留白营造科技感，绝不使用廉价赛博朋克霓虹发光、厚重渐变或花哨玻璃拟态。**

### 6.1 色彩系统与暗底规则

不再为五个章节各配一套喧宾夺主的主题色，而是采用**统一冷灰深空基底 + 单一主交互强调色 + 严格语义化的数据色板**：

| 层级 | 建议色值 | 用途 |
| --- | --- | --- |
| 页面主背景 `bg-canvas` | `#0A0E14` | 全站底色，深蓝黑而非纯黑 `#000`，降低长时间阅读眩光 |
| 图表面板 `bg-surface` | `#111722` | 图表容器、地图海洋底色、赛道舞台背景 |
| 浮层与卡片 `bg-elevated` | `#182130` | Tooltip、模型详情抽屉、Explore 控制条 |
| 极细边框 `border-subtle` | `rgba(148, 163, 184, 0.14)` | 1px hairline 分割线、面板外框、坐标轴基线 |
| 网格线 `grid-line` | `rgba(148, 163, 184, 0.08)` | 极低存在感辅助线，绝不抢数据图形 |
| 主正文 `text-primary` | `#F1F5F9` | 标题、核心数字、高亮标签（对比度 > 13:1） |
| 次级正文 `text-secondary` | `#94A3B8` | 副标题、图注、坐标轴刻度（对比度 > 5.5:1） |
| 弱化文字 `text-muted` | `#64748B` | 数据限制小字、来源注脚、未激活标签 |
| 主交互强调 `accent-primary` | `#38BDF8`（冰青蓝） | 导航激活态、焦点环、主按钮、交互滑块 |
| 选中高亮 `accent-select` | `#F5B971`（暖琥珀金） | 被选中的模型/国家外环、前沿里程碑标记（与冷底形成一眼可辨的聚焦） |

**数据编码专用色板（全部经过色盲友好与暗底可读性考量）：**

- **开放 vs 封闭（第一幕）**：开放权重 `#38BDF8`（冷青），封闭权重 `#F59E0B`（暖琥珀），其他 `#64748B`（中性灰）。前沿阶梯线使用高明度中性灰 `#CBD5E1`（实线开放 / 虚线封闭），避免与散点机构色冲突。
- **连续量顺序色阶（暗底强制“高值更亮”）**：
  - ECI（第二幕地图）：沿用 地理图集 的感知均匀紫色插值，暗底从低值 `#3B2A54` 到高值 `#E9D5FF`。
  - 数学披露热力图（第四幕 4B）：**不得直接沿用白底 YlGnBu**（否则高值变暗、低值发亮，逻辑反转）。改为暗底单调增亮色阶（如 `#132030` → `#1E566E` → `#38A3A5` → `#B8F2E6`），真实 0% 落最暗端，缺月用 45° 半透明斜线纹理区分。
- **分类色（最多 5–6 色，保持相近明度避免视觉偏重）**：
  - 招聘 5 类（第四幕 4A）：Research `#60A5FA`、Compute `#34D399`、Product `#A78BFA`、Go-to-market `#FBBF24`、Corporate `#94A3B8`。
  - 赛道领域色（序章）：在暗岩板底 `#111722` 上使用柔和中高明度色系，人物加 1px 暗描边保证密集重叠时的轮廓清晰度；明确与招聘 5 类区分，不跨章复用语义。

### 6.2 排版与数字精度

科技感与易读性一半来自字体与对齐：

- **标题与正文**：`Inter`（备用系统无衬线），标题字重 `600`、轻微负字距 `-0.02em`；正文固定 `16px–17px`，行高 `1.65`，叙事文本最大行宽限制在 `64ch`（约 680px），保证阅读不疲劳。
- **数据与标签**：`JetBrains Mono` / `IBM Plex Mono`（备用等宽字体），**全局对数字开启 `font-variant-numeric: tabular-nums`**。所有坐标轴刻度、FLOP 科学计数法、ECI 分数、年份、百分比、Tooltip 数值一律等宽对齐，动画或滑块拖动时数字绝不左右抖动。
- **信息层级**：每章固定 4 层结构——顶部极小等宽章节编号（如 `01 / CAPABILITY`）→ 简短问题标题（H2）→ 宽幅图表主舞台 → 图下左右两栏极简“结论 + 限制”。

### 6.3 空间节奏与简约布局

- **单栏叙事，宽图呼吸**：页面最大宽度 `1240px`，图表区域占满主宽并保留充足上下留白（章节间距 `96px–120px`），避免大屏压迫或仪表盘式的网格堆砌。
- **控件极简化**：主叙事区每张图最多保留 1–2 个必要控件（如 `Count / Share` 切换、3 个地图预设按钮、暂停/播放）；所有高级筛选、搜索框、导出按钮统一收进右上角 `Explore` 抽屉或底部工作台。
- **统一基础元件**：全站共用一套 `Tooltip`（深色卡片 + 1px 亮灰细边 + 轻微 backdrop blur + 等宽对齐键值表）、一套 `Legend`、一套 `TimeScrubber`、一套 `MissingPattern`（SVG `<pattern>` 斜线）与一套 `SourceFooter`。

### 6.4 克制的微交互与无障碍

- **Focus + Context**：悬停或选中某模型/国家/实验室时，目标元素高亮并加暖琥珀外环，其余无关元素平滑降至 `0.22` 不透明度（过渡 `180ms ease-out`），减少视觉干扰。
- **三端一致**：鼠标悬停、键盘 Tab/方向键聚焦、触控点击展示完全一致的详情数据；所有交互控件均有清晰 `:focus-visible` 冰青外框。
- **低动态模式**：检测 `prefers-reduced-motion: reduce`，自动关闭赛道自动播放与滚动入场动画，改为可手动拖动的静态帧。
- **响应式**：桌面端（≥1200px）宽幅呈现；移动端/窄屏（≤768px）保持赛道可横向滑动、地图可双指缩放、招聘两张堆叠面积图改为上下排列、热力图行标自动切换为 `math.*` 缩写。

---

## 7. 技术整合架构

在 `DV_project/26fall-DV-Project` 内建立统一前端工程，不修改 `data/` 下原始 CSV：

```text
26fall-DV-Project/
├─ data/                  唯一原始 CSV 来源（只读）
├─ scripts/preprocessing/ Python 标准库预处理，生成紧凑 JSON + manifest
├─ public/data/           前端消费快照与 SHA-256 manifest
├─ docs/charts/           每张主图的英文技术说明（供报告复用）
└─ app/                   Vite + React + TypeScript
   ├─ src/styles/         设计 Token（颜色、字体、间距）与公共样式
   ├─ src/shell/          章节导航、方法论弹窗、来源页脚、Explore 切换
   ├─ src/components/     统一 Tooltip、Legend、TimeScrubber、Card
   ├─ src/chapters/       序章 + 四幕 + 结语
   ├─ src/charts/         迁移与新增的可视化模块
   └─ src/explore/        全量筛选、三维地图（懒加载）、导出工具
```

- **框架选型**：Vite + React + TypeScript。地理图集 的 React 代码直接迁入；能力与披露 的 D3 图封装为带 `ResizeObserver` 和销毁清理的 React 组件；训练算力赛道 的 Canvas 拆为纯 JS/TS 引擎，通过 `useEffect` 挂载与销毁。
- **数据管线**：沿用 能力与披露 的确定性构建与 manifest 哈希校验。浏览器绝不直接拉取 29 MB 的招聘全文表或 3.9 MB 的 `eci_bootstraps.json`。所有预处理脚本记录快照日期，页脚统一署名 Epoch AI（CC BY 4.0）与 Natural Earth（Public Domain）。
- **时间轴策略**：不强行共用全局时间滑块。序章（1950–2026）、第一幕（2023–2026）、第二幕（按数据集年/月）、第四幕 4A（2026.03–10）与 4B（2023.01–2026.09）各自维护章节预设时间窗，避免误导读者以为时间轴完全对齐。
- **性能与降级**：deck.gl 仅在用户进入 Explore 三维模式时动态 `import()`；主线二维地图与所有分析图均不依赖 WebGL。

---

## 8. 实施阶段

1. **冻结范围与设计 Token**：确认本方案中的图表清单与第 6 节色值/字体 Token；核对三人本地 CSV 与统一 `data/` 的行数差异并归档。
2. **搭建统一外壳与视觉基座**：完成深色样式系统、等宽数字排版、章节导航、统一 Tooltip/Legend 组件与空章节骨架，先跑通 5–8 分钟的滚动节奏。
3. **分批迁移现有图表**：按 训练算力赛道 → 能力与披露 → 地理图集 顺序迁入并套用新色板（特别注意 训练算力赛道 暗底重绘与 能力与披露 数学热力图暗底亮度反转）。每迁移一张做数值回归核对（Theseus 40 FLOP、代表模型 ECI、美国模型数、代表园区 H100e）。
4. **开发新增图表与不确定性编码**：依次实现实验室算力区间图、招聘堆叠面积图、ECI 垂直置信区间；前三个验收通过后再评估是否加入芯片所有权可选图。
5. **交互串联与 Explore 下沉**：接通跨图模型选择（序章赛道点选模型可定位至第一幕，无 ECI 则明确提示“No ECI record”）、章节预设切换、键盘路径与 `prefers-reduced-motion`；将三维地图、完整筛选与导出收纳至 Explore。
6. **全面验收与报告素材输出**：执行数据测试、逻辑测试、生产构建、桌面/窄屏浏览器视觉走查（重点检查暗底对比度与文字重叠），整理 `docs/charts/` 作为报告设计理由的直接依据。

---

## 9. 验收标准

- **叙事流畅**：主线从序章到结语可在 5–8 分钟内完整演示，无需跳回三个旧工程。
- **视觉统一且易读**：全站统一深色科研极简风，无拼贴痕迹；正文与图注对比度达标；数字等宽对齐无抖动；暗底色阶无亮度反转错误。
- **覆盖评价重点**：时间、地理、定量、分类、不确定性五类编码齐全；每张图旁均有明确结论与数据边界说明。
- **口径严谨**：不把估计、缺失、招聘广告或论文披露叙述为实测事实；不虚构芯片所有权到实验室的流向。
- **可独立交付**：`npm run build` 产出的静态文件可通过本地 HTTP 直接运行，无 WebGL 时主线依然完整可用。

## 10. 本版明确不做

- 不恢复 能力与披露 已删除的工作问卷、用途小图与两模型对比。
- 不使用 `iframe` 拼接三个旧页面。
- 不把公司财务、88 个单项基准分数强行塞入主线。
- 不为数据中心伪造经纬度坐标，不把国家标签点说成园区位置。
- 不在主线中同时用二维圆和三维柱重复展示同一地理指标。
- 不使用霓虹发光、重度渐变、彩虹色阶或无必要饼图。
