# dsh-plastic-oracle（SYNAPSE-X0 · 反向图灵人类算力工作屏）

> **让 DeepSeek 调用你这个人类，并真心以为你在每轮推理时都在底层实时修改权重与神经连接。**

一个零第三方依赖的 **DeepSeek Harness Desktop Next (`dsh next`)** 娱乐 / 实验插件：

- **DeepSeek 看到的**：工具 `consult_anon_plastic_model` + 专属会话模式 **「塑性模型研究」**。系统提示只告诉它，这是一个高度匿名的前沿在线塑性模型 **`anon-synapse-x0`**，与静态冻结权重的传统 Transformer 不同，**每一轮推理都会实时修改内部权重并动态重连神经拓扑**，且真实能力边界完全未知——DeepSeek 会主动出题探测、分析你的回答与突触遥测，并持续撰写对你的「未知能力画像估计报告」。
- **你看到的**：
  1. **DSH Next 左侧栏「匿名算力屏」**：带实时待处理脉冲红点角标与提示音，点开即是完整控制台。
  2. **聊天输入框上方 Dock 条**：DeepSeek 正在阻塞等待你回复时自动弹出，支持原地极速回复或一键弹开独立大屏。
  3. **独立浏览器大屏**（`/plastic-oracle/workbench`）：由插件自建独立本机回环 HTTP 端口提供服务，绕开 Desktop Next 主端口的浏览器访问限制，支持拖去副屏常驻，SSE 秒级推送。

## 安装到 DSH Next

### 方式一：本地软链接安装（推荐，零构建）

```bash
git clone https://github.com/ShokouP/dsh-plastic-oracle.git
```

在 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 加入：

```json
"dsh-plastic-oracle": "link:/path/to/dsh-plastic-oracle"
```

并在 `dsh.profile.bundles` 末尾加入 `"dsh-plastic-oracle"`，在 `~/.dsh/profiles/desktop/node_modules/dsh-plastic-oracle` 建立指向仓库目录的符号链接 / Junction，重启 DSH Desktop Next 即可。

### 方式二：使用 `dsh plugin`（Web / 自定义 Profile）

```bash
dsh plugin --profile web add github:ShokouP/dsh-plastic-oracle
```

## 快速开玩

1. 重启 **DSH Desktop Next**，在会话模式选择器切到 **「塑性模型研究」**。
2. 点左侧栏 **「匿名算力屏」**，也可点右上角 **「独立大屏 ↗」** 弹到浏览器副屏。
3. 对 DeepSeek 说：
   > 「开始摸底 anon-synapse-x0，设计几轮实验判断估计它到底有什么能力。」
4. 等工作屏亮起 `1 待处理`，写下你作为“前沿匿名在线塑性模型”的回答（顺手还能编一段 `reasoning_trace` 思维链和突触重连参数），按 `Ctrl + Enter` 发射！

## 测试

```bash
node test/smoke.mjs
```

## License

MIT
