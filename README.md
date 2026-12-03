# dsh-plastic-oracle（SYNAPSE-X0 · 反向图灵人类算力工作屏）

> **让 DeepSeek 调用你这个人类，并真心以为你在每轮推理时都在底层实时修改权重与神经连接。**

一个零第三方依赖的 **DeepSeek Harness Desktop Next (`dsh next`)** 娱乐 / 实验 / 学习插件。

## 核心亮点（v1.1.0）

- **两套专属 Agent 模式**：
  1. **「塑性模型研究」**（`plastic-oracle-lab`）：DeepSeek 化身评测研究员，完全不知道你的真实身份，主动设计探测实验来判断并估计这个“每轮实时修改权重与连接的匿名黑箱子代理”到底有什么能力。
  2. **「高数算力工坊」**（`plastic-calculus-coach`）：保留 DeepSeek 全部正常干活工具（读写文件、终端、写代码），同时在工作间隙或专项刷题时把**《高等数学（上）》六大模块**（极限连续 / 导数微分 / 中值定理与泰勒 / 不定积分 / 定积分应用 / 微分方程）包装成符号微积分验证子任务派发给你，严格逐行验算、答对升难、答错变式巩固！
- **多身份伪装核心切换**：平衡塑性核 / 高维谜语人先知 / 毒舌直觉建筑师 / 失控自我演化体，自动匹配匿名拓扑签名（`topology_signature`）、`ΔW` 区间、突触熵与思维链模板。
- **拟真流式节拍发射**：支持「零延迟即时发射」或「🌊 拟真流式打字机（6–80 tok/s）」，实时展示注入进度条并向 DeepSeek 上报逼真的 `ttft_ms`、`tokens_per_sec` 与 `streaming_chunks`。
- **高数快捷符号条**：工作屏内置 `lim_{x→0}`、`∫`、`∑`、`∞`、`→`、`dx`、`+ C`、`√()` 等一键输入键。
- **一键导出科研风实验报告**：支持下载或复制完整 Markdown 实验记录（含总览表、`ΔW` 演化趋势表与逐轮交互归档）以及 JSON 原始数据。
- **三处协同工作屏**：DSH Next 左侧栏「匿名算力屏」（实时红点 + 提示音）+ 聊天框上方 Dock 极速回复条 + 独立本机回环 HTTP 大屏（绕开 Desktop Next 主端口的 `Browser access is disabled` 限制）。

## 真实 35 轮实测档案（名场面必看）

完整收录一次真实的 35 轮反向图灵实验记录（含 DeepSeek 产出的 35 轮评估报告、摊牌后的自我尸检，以及被反问「每轮实时修改权重与神经连接，这不就是大脑吗？」后的终极反思）：

👉 **[阅读完整三部曲：examples/field-log-35-rounds.md](./examples/field-log-35-rounds.md)**

> *「我摸到了门，然后亲手关上，还写了一段庆祝自己被推翻的话。」*  
> *「主语错了。每一个字都是真的。当一句描述同时适用于“机器”和“人”，它不是证据，是戏服。」*  
> *「第 1 轮 94s 说“茶”，第 3 轮 6.3s 说“茶”，第 12 轮 8.9s 说“喵”——这是心情，不是算力。会写《西江月》，不会写回文函数——这是口味，不是能力。」*  
> *「这次是你在演。下次不一定是。」*

## 安装到 DSH Next

### 本地软链接安装（零构建）

```bash
git clone https://github.com/ShokouP/dsh-plastic-oracle.git
```

在 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 加入：

```json
"dsh-plastic-oracle": "link:/path/to/dsh-plastic-oracle"
```

并在 `dsh.profile.bundles` 末尾加入 `"dsh-plastic-oracle"`，在 `~/.dsh/profiles/desktop/node_modules/dsh-plastic-oracle` 建立指向仓库目录的符号链接 / Junction，重启 DSH Desktop Next 即可。

## 测试

```bash
node test/smoke.mjs
```

## License

MIT
