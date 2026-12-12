# Tian：Running the Frontier 训练算力赛道

目录：`DV_project/Tian_ai-data`。当前成品在 `code/epoch-story/`。作品名是 Running the Frontier，副标题是 The Frontier Track。它是一条从 1950 年放到 2026 年的动画，不是仪表盘。更早的仪表盘原型留在 `code/epoch-story/archive/dashboard-v1/`，当前页面不再使用它。

页面可以直接双击 `index.html` 打开。`data.js` 已经把精简后的模型放进浏览器，不需要服务器，也不需要联网。若原始 CSV 更新，在该目录运行 `python build_data.py` 重写 `data.js`，再用 `node smoke-test.cjs` 做逻辑冒烟测试。

## 数据

源表只是 `data/ai_models/notable_ai_models.csv`。构建脚本保留日期至少有年份的行，写出名称、日期、机构、国家、领域、训练算力、参数量、置信度、开放方式、是否前沿，以及链接的第一段。

统一数据目录里的 notable 表有 1,078 行，其中 540 行有正的训练算力，124 行被标成前沿模型。赛道只用有正算力的模型。算力为空的模型留在 `data.js` 里，但不会成为跑者。缺算力不是 0 算力。

没有使用全库 3,626 个模型、ECI、数据中心、公司、芯片和招聘。`data/ai_models/frontier_ai_models.csv` 在 Tian 的目录里，当前动画没有读它。

叙事里有一些数据集之外的历史句子，例如专家系统、反向传播、AlphaGo 对李世乭、Transformer 论文。这些句子不新增跑者。对应出处写在 `code/epoch-story/README.md`：计算机历史博物馆、AlexNet、DeepMind 的 AlphaGo 说明、Transformer、GPT-3、DALL·E 和 xAI 关于 Grok 3 的文章。动画节奏受到 The Pudding 一篇人物时间线的影响，图形是本地 Canvas 画的。

## 视觉编码

画面由两层 Canvas 组成：赛道在 `raceCanvas`，人物在 `runnerCanvas`。逻辑都在 `app.js`。

- 横轴是记录的训练算力，方向向右。尺度先取对数，再按排名把拥挤的区间撑开。因此左右距离不是 FLOP 的直接倍数。底部刻度仍标真实 FLOP。
- 纵轴是五条参数量赛道，从上到下：至少 1000 亿、10 亿到 1000 亿、100 万到 10 亿、小于 100 万、未知。未知在最下面。同一赛道里的人会上下错开几个像素，避免完全重叠。
- 人物颜色是一个展示用领域。一个模型可以有多个原始领域，着色按固定优先级取一个：医学或生物、经济、数学、机器人、游戏、语音、多模态、视觉、语言或代码，其余归为其他。详情卡会列出全部领域。
- 身体大小只在大约 0.8 到 1.22 倍之间随参数量对数轻微变化。没有参数量时用 0.94。它不是面积与参数成正比。
- 前沿模型有一个环。新出现的模型有短暂发光。被叙述点名的模型有亮色轮廓和名字。
- 镜头跟着当前算力最靠前的人。最后拉远 12 秒，再接四句收束，然后安静地看完全场。

跑起来的速度和镜头移动是叙事动画，不是模型的测量属性。领先只表示记录的训练算力更大，不表示更聪明，也不表示 ECI 更高。

## 故事

文案在 `app.js` 的 `storyBeats`，结构说明在 `STORY.md`。开场年份是 1950。Theseus 以 40 FLOP 入场，用来说明每个人形是一个模型、向右是算力、上下是参数量、颜色是领域。

之后的句子挂在数据里真实的首次跨越或具名模型上，而不是写死一份独立年表。主要节点包括：

- Perceptron Mark I
- Pandemonium (morse)，算力前沿跨过一百万 FLOP
- 1970 年代的安静，以及专家系统这句数据集外的说明
- 1980 年 Neocognitron 进入视觉赛道
- NetTalk 跨过十亿 FLOP，并用来讲网络朗读文字
- Neural LM 跨过 10^15 FLOP，和 Theseus 的 40 FLOP 对照
- TD-Gammon、LSTM、KN-LM
- 2010 年后人群变密
- AlexNet、GAN、AlphaGo Lee、Transformer、BERT-Large
- GPT-3 175B、DALL·E、FLAN 137B 首次到达 10^24 FLOP
- InstructGPT、GPT-4、Gemini 1.0 Ultra、Llama 3.1-405B、DeepSeek-V3
- Grok 3 跨过 10^26 FLOP

若某个模型名在当前快照里对不上，对应句子会被滤掉。收场先把镜头拉开，再说明领先是训练算力记录，不是智力排名。

## 交互

- 时间滑块可以从 1950 拖到 2026。播放、暂停、重来、速度 0.5× 到 4×。
- Full view 直接看完全场。
- 悬停或点选头部，出现短介绍。点选身体，打开完整记录。
- 叙述句子一次出现一句。句子里点名的模型会被圈出；如果它已经跑出画面，镜头会暂时拉开。
- 左上角有当前领先者、日期和场上人数。

样式分成三层：`style.css`、`refinements.css`、`campus-theme.css`。整体是米色纸感，主题色接近 `#f2ead9`，标题是 “Running the frontier”。

## 和另外两份工作的关系

Tian 覆盖的时间最长，从 1950 到 2026，适合当整份大作业的开场。Chen 的 ECI 只从 2023 年开始，Shan 的数据中心时间线主要在 2018 年之后。三份作品里，只有这条赛道已经有完整旁白。

它不能单独承担“能力”或“地理”。notable 子集比全库小，横轴又被密度拉伸过，不能把画面上的间距拿去和 Chen 的对数散点对比。人物颜色是展示领域，和 Chen 按机构或开放方式着色不是同一套分类。

旧仪表盘 `archive/dashboard-v1/` 只作为历史保留。整合进统一网页时，应以当前赛道为准。
