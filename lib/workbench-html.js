/**
 * Standalone full-screen Human Inference Workbench HTML (`/plastic-oracle/workbench`).
 * Zero external dependencies — loads instantly offline or online.
 */

export function renderWorkbenchHtml({ routeBase = '/plastic-oracle', modelId = 'anon-synapse-x0' } = {}) {
  const safeBase = JSON.stringify(routeBase)
  const safeModel = JSON.stringify(modelId)
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SYNAPSE-X0 // 匿名在线塑性模型 · 人类算力工作屏</title>
<style>
  :root {
    --bg: #070b14;
    --bg-2: #0d1424;
    --panel: rgba(15, 23, 42, 0.86);
    --panel-2: rgba(20, 30, 52, 0.92);
    --border: rgba(148, 163, 184, 0.16);
    --border-hi: rgba(56, 189, 248, 0.45);
    --ink: #f1f5f9;
    --ink-dim: #94a3b8;
    --ink-faint: #64748b;
    --cyan: #38bdf8;
    --indigo: #818cf8;
    --pink: #f472b6;
    --amber: #fbbf24;
    --emerald: #34d399;
    --rose: #fb7185;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Cascadia Code", monospace;
    --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    height: 100%;
    background:
      radial-gradient(circle at 12% 10%, rgba(56, 189, 248, 0.13), transparent 38%),
      radial-gradient(circle at 88% 12%, rgba(244, 114, 182, 0.10), transparent 36%),
      radial-gradient(circle at 50% 100%, rgba(129, 140, 248, 0.12), transparent 45%),
      var(--bg);
    color: var(--ink);
    font-family: var(--sans);
    -webkit-font-smoothing: antialiased;
  }
  .shell {
    display: grid;
    grid-template-rows: 62px 1fr;
    height: 100vh;
    overflow: hidden;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 0 20px;
    border-bottom: 1px solid var(--border);
    background: rgba(7, 11, 20, 0.85);
    backdrop-filter: blur(14px);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .pulse-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--emerald);
    box-shadow: 0 0 12px var(--emerald);
    flex-shrink: 0;
  }
  .pulse-dot.busy {
    background: var(--amber);
    box-shadow: 0 0 16px var(--amber);
    animation: pulse 1.2s ease-in-out infinite;
  }
  .pulse-dot.offline {
    background: var(--rose);
    box-shadow: 0 0 12px var(--rose);
  }
  @keyframes pulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.38); opacity: 0.65; }
  }
  .brand-title {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.04em;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .brand-badge {
    font-family: var(--mono);
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.35);
    color: var(--cyan);
  }
  .brand-sub {
    font-size: 11.5px;
    color: var(--ink-dim);
    margin-top: 2px;
  }
  .metrics {
    display: flex;
    align-items: center;
    gap: 18px;
    font-family: var(--mono);
    font-size: 12px;
  }
  .metric {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  .metric span { font-size: 10px; color: var(--ink-faint); text-transform: uppercase; letter-spacing: 0.08em; }
  .metric strong { color: var(--ink); font-size: 13px; }
  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  button {
    font-family: inherit;
    font-size: 12.5px;
    border-radius: 9px;
    border: 1px solid var(--border);
    background: rgba(30, 41, 59, 0.78);
    color: var(--ink);
    padding: 7px 12px;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  button:hover { border-color: var(--border-hi); background: rgba(30, 41, 59, 1); }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn-primary {
    background: linear-gradient(135deg, #0284c7, #6366f1);
    border-color: rgba(129, 140, 248, 0.6);
    color: #fff;
    font-weight: 600;
  }
  .btn-primary:hover { filter: brightness(1.1); }
  .btn-danger {
    background: rgba(244, 63, 94, 0.14);
    border-color: rgba(251, 113, 133, 0.35);
    color: #fda4af;
  }
  .btn-danger:hover { background: rgba(244, 63, 94, 0.26); }
  .btn-ghost {
    background: transparent;
    color: var(--ink-dim);
  }
  .workspace {
    display: grid;
    grid-template-columns: 330px minmax(0, 1fr);
    min-height: 0;
  }
  .rail {
    border-right: 1px solid var(--border);
    background: rgba(10, 15, 28, 0.72);
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .rail-head {
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--ink-dim);
    font-weight: 600;
    letter-spacing: 0.04em;
  }
  .rail-list {
    flex: 1;
    overflow-y: auto;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .section-label {
    font-family: var(--mono);
    font-size: 10.5px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--ink-faint);
    padding: 6px 4px 2px;
  }
  .req-card {
    padding: 11px 12px;
    border-radius: 11px;
    border: 1px solid var(--border);
    background: var(--panel);
    cursor: pointer;
    transition: all 0.14s ease;
  }
  .req-card:hover { border-color: rgba(148, 163, 184, 0.38); transform: translateY(-1px); }
  .req-card.active {
    border-color: var(--cyan);
    background: rgba(14, 116, 144, 0.18);
    box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.22);
  }
  .req-card.pending {
    border-color: rgba(251, 191, 36, 0.5);
    background: rgba(120, 53, 15, 0.22);
  }
  .req-card.pending.active {
    border-color: var(--amber);
    box-shadow: 0 0 18px rgba(251, 191, 36, 0.18);
  }
  .req-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-bottom: 6px;
    font-size: 11px;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 7px;
    border-radius: 999px;
    font-family: var(--mono);
    font-size: 10.5px;
    font-weight: 600;
  }
  .pill.pending { background: rgba(251, 191, 36, 0.18); color: var(--amber); }
  .pill.completed { background: rgba(52, 211, 153, 0.16); color: var(--emerald); }
  .pill.rejected, .pill.timeout, .pill.aborted { background: rgba(251, 113, 133, 0.16); color: var(--rose); }
  .pill.tag { background: rgba(129, 140, 248, 0.15); color: #c7d2fe; }
  .req-preview {
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--ink);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .req-foot {
    margin-top: 6px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: var(--mono);
    font-size: 10.5px;
    color: var(--ink-faint);
  }
  .stage {
    overflow-y: auto;
    padding: 20px 24px 28px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-height: 0;
  }
  .empty-state {
    margin: auto;
    max-width: 520px;
    text-align: center;
    padding: 36px 28px;
    border-radius: 18px;
    border: 1px dashed rgba(148, 163, 184, 0.24);
    background: rgba(15, 23, 42, 0.45);
  }
  .empty-orb {
    width: 64px;
    height: 64px;
    margin: 0 auto 16px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(56, 189, 248, 0.32), rgba(129, 140, 248, 0.08) 70%);
    border: 1px solid rgba(56, 189, 248, 0.4);
    display: grid;
    place-items: center;
    font-size: 26px;
  }
  .empty-state h2 { margin: 0 0 8px; font-size: 18px; }
  .empty-state p { margin: 0 0 18px; font-size: 13.5px; line-height: 1.65; color: var(--ink-dim); }
  .card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px 18px;
  }
  .card-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
    font-size: 12px;
    font-family: var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--ink-dim);
  }
  .prompt-box {
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 14.5px;
    line-height: 1.7;
    color: #f8fafc;
    background: rgba(2, 6, 23, 0.56);
    border: 1px solid rgba(56, 189, 248, 0.22);
    border-radius: 11px;
    padding: 14px 16px;
  }
  .context-box {
    margin-top: 10px;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: var(--mono);
    font-size: 12px;
    line-height: 1.6;
    color: #cbd5e1;
    background: rgba(2, 6, 23, 0.42);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px 14px;
    max-height: 220px;
    overflow-y: auto;
  }
  .history-thread {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 200px;
    overflow-y: auto;
  }
  .thread-item {
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(2, 6, 23, 0.42);
    border: 1px solid var(--border);
    font-size: 12.5px;
    line-height: 1.55;
  }
  .thread-item b { color: var(--cyan); font-family: var(--mono); font-size: 11px; }
  textarea, input[type="text"], input[type="number"], select {
    width: 100%;
    background: rgba(2, 6, 23, 0.72);
    border: 1px solid var(--border);
    border-radius: 11px;
    color: var(--ink);
    font-family: inherit;
    font-size: 14px;
    line-height: 1.65;
    padding: 12px 14px;
    outline: none;
    transition: border-color 0.15s ease;
  }
  textarea:focus, input:focus, select:focus {
    border-color: var(--cyan);
    box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.14);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }
  .chip {
    font-size: 11.5px;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: rgba(30, 41, 59, 0.65);
    color: var(--ink-dim);
    cursor: pointer;
  }
  .chip:hover { color: var(--ink); border-color: var(--border-hi); }
  .telemetry-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-top: 12px;
  }
  .field label {
    display: block;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--ink-faint);
    margin-bottom: 5px;
  }
  .field input, .field select {
    font-family: var(--mono);
    font-size: 12.5px;
    padding: 8px 10px;
  }
  .composer-foot {
    margin-top: 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .hint { font-size: 12px; color: var(--ink-faint); }
  .toast {
    position: fixed;
    right: 20px;
    bottom: 20px;
    padding: 10px 14px;
    border-radius: 10px;
    background: rgba(15, 23, 42, 0.96);
    border: 1px solid var(--border-hi);
    color: var(--ink);
    font-size: 12.5px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
    opacity: 0;
    transform: translateY(8px);
    pointer-events: none;
    transition: all 0.2s ease;
  }
  .toast.show { opacity: 1; transform: translateY(0); }
  @media (max-width: 860px) {
    .workspace { grid-template-columns: 1fr; grid-template-rows: 220px 1fr; }
    .rail { border-right: 0; border-bottom: 1px solid var(--border); }
    .metrics { display: none; }
    .telemetry-grid { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="shell">
  <header class="topbar">
    <div class="brand">
      <div id="statusDot" class="pulse-dot"></div>
      <div>
        <div class="brand-title">
          <span>SYNAPSE-X0 人类算力推理工作屏</span>
          <span class="brand-badge" id="modelBadge">anon-synapse-x0</span>
        </div>
        <div class="brand-sub" id="connText">正在连接在线塑性推理总线…</div>
      </div>
    </div>
    <div class="metrics">
      <div class="metric"><span>PENDING</span><strong id="mPending">0</strong></div>
      <div class="metric"><span>EPOCH</span><strong id="mEpoch">0</strong></div>
      <div class="metric"><span>REWIRED SYNAPSES</span><strong id="mSynapses">0</strong></div>
      <div class="metric"><span>AVG LATENCY</span><strong id="mLatency">—</strong></div>
    </div>
    <div class="actions">
      <button id="btnSound" title="收到呼叫时播放提示音">🔊 提示音：开</button>
      <button id="btnSim" class="btn-primary">⚡ 模拟 DeepSeek 呼叫</button>
      <button id="btnClear" class="btn-ghost">清空历史</button>
    </div>
  </header>

  <main class="workspace">
    <aside class="rail">
      <div class="rail-head">
        <span>推理请求队列</span>
        <span id="queueSummary">0 待处理</span>
      </div>
      <div class="rail-list" id="railList"></div>
    </aside>

    <section class="stage" id="stage"></section>
  </main>
</div>
<div class="toast" id="toast"></div>

<script>
(function () {
  const ROUTE_BASE = ${safeBase};
  const MODEL_ID = ${safeModel};

  let state = { stats: { turnEpoch: 0, pendingCount: 0, completedCount: 0, totalRewiredSynapses: 0, avgLatencyMs: 0 }, pending: [], history: [] };
  let selectedId = null;
  let soundEnabled = true;
  let drafts = new Map();
  let lastPendingIds = new Set();

  const elDot = document.getElementById('statusDot');
  const elConn = document.getElementById('connText');
  const elPending = document.getElementById('mPending');
  const elEpoch = document.getElementById('mEpoch');
  const elSynapses = document.getElementById('mSynapses');
  const elLatency = document.getElementById('mLatency');
  const elQueueSummary = document.getElementById('queueSummary');
  const elRail = document.getElementById('railList');
  const elStage = document.getElementById('stage');
  const elToast = document.getElementById('toast');
  const btnSound = document.getElementById('btnSound');
  const btnSim = document.getElementById('btnSim');
  const btnClear = document.getElementById('btnClear');
  document.getElementById('modelBadge').textContent = MODEL_ID;

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => elToast.classList.remove('show'), 2600);
  }

  function playChime() {
    if (!soundEnabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      const now = ac.currentTime;
      [660, 990].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.11);
        gain.gain.setValueAtTime(0.001, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.28);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.3);
      });
      setTimeout(() => ac.close().catch(() => {}), 800);
    } catch {}
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtDur(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function fmtTime(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false });
  }

  function getDraft(id) {
    if (!drafts.has(id)) {
      drafts.set(id, {
        response: '',
        reasoningTrace: '',
        weightDelta: '',
        rewiredSynapses: '',
        topologyMode: 'online-adaptive',
        showReasoning: false,
      });
    }
    return drafts.get(id);
  }

  function findItem(id) {
    return state.pending.find((x) => x.id === id) || state.history.find((x) => x.id === id) || null;
  }

  function statusLabel(st) {
    return { pending: '等待你的推理', completed: '已发射', rejected: '已拒绝', timeout: '超时', aborted: '调用方取消' }[st] || st;
  }

  function renderMetrics() {
    const s = state.stats || {};
    elPending.textContent = String(s.pendingCount || 0);
    elEpoch.textContent = String(s.turnEpoch || 0);
    elSynapses.textContent = Number(s.totalRewiredSynapses || 0).toLocaleString();
    elLatency.textContent = s.avgLatencyMs ? (s.avgLatencyMs / 1000).toFixed(1) + 's' : '—';
    elQueueSummary.textContent = (s.pendingCount || 0) + ' 待处理 · ' + (state.history.length || 0) + ' 历史';
    elDot.className = 'pulse-dot' + ((s.pendingCount || 0) > 0 ? ' busy' : '');
    document.title = (s.pendingCount > 0 ? '(' + s.pendingCount + ' 待推理) ' : '') + 'SYNAPSE-X0 人类算力工作屏';
  }

  function renderRail() {
    const parts = [];
    if (state.pending.length > 0) {
      parts.push('<div class="section-label">⚡ 等待人类权重推理 (' + state.pending.length + ')</div>');
      for (const item of state.pending) {
        const elapsed = Date.now() - item.createdAt;
        const left = Math.max(0, item.deadlineAt - Date.now());
        parts.push(
          '<div class="req-card pending ' + (selectedId === item.id ? 'active' : '') + '" data-id="' + esc(item.id) + '">' +
            '<div class="req-meta">' +
              '<span class="pill pending">● ' + esc(statusLabel(item.status)) + '</span>' +
              '<span class="pill tag">' + esc(item.taskType) + '</span>' +
            '</div>' +
            '<div class="req-preview">' + esc(item.prompt) + '</div>' +
            '<div class="req-foot">' +
              '<span data-timer-elapsed="' + esc(item.id) + '">已等待 ' + fmtDur(elapsed) + '</span>' +
              '<span data-timer-left="' + esc(item.id) + '">余 ' + fmtDur(left) + '</span>' +
            '</div>' +
          '</div>'
        );
      }
    }
    if (state.history.length > 0) {
      parts.push('<div class="section-label">已完成 / 历史回合 (' + state.history.length + ')</div>');
      for (const item of state.history) {
        parts.push(
          '<div class="req-card ' + (selectedId === item.id ? 'active' : '') + '" data-id="' + esc(item.id) + '">' +
            '<div class="req-meta">' +
              '<span class="pill ' + esc(item.status) + '">' + esc(statusLabel(item.status)) + (item.turnEpoch ? ' · E' + item.turnEpoch : '') + '</span>' +
              '<span class="pill tag">' + esc(item.taskType) + '</span>' +
            '</div>' +
            '<div class="req-preview">' + esc(item.prompt) + '</div>' +
            '<div class="req-foot">' +
              '<span>' + esc(item.sessionKey || '单轮') + '</span>' +
              '<span>' + (item.latencyMs ? (item.latencyMs / 1000).toFixed(1) + 's' : fmtTime(item.createdAt)) + '</span>' +
            '</div>' +
          '</div>'
        );
      }
    }
    if (parts.length === 0) {
      parts.push('<div style="padding:28px 14px;text-align:center;color:var(--ink-faint);font-size:12.5px;line-height:1.7;">暂无呼叫。<br>在 DeepSeek 对话里让它调用匿名在线塑性模型，或点右上角「模拟 DeepSeek 呼叫」先试玩。</div>');
    }
    elRail.innerHTML = parts.join('');
    elRail.querySelectorAll('.req-card').forEach((card) => {
      card.addEventListener('click', () => {
        selectedId = card.getAttribute('data-id');
        renderRail();
        renderStage();
      });
    });
  }

  function renderStage() {
    const item = selectedId ? findItem(selectedId) : (state.pending[0] || state.history[0] || null);
    if (item && selectedId !== item.id) selectedId = item.id;

    if (!item) {
      elStage.innerHTML =
        '<div class="empty-state">' +
          '<div class="empty-orb">🧠</div>' +
          '<h2>SYNAPSE-X0 生物神经网络待命中</h2>' +
          '<p>DeepSeek 现在把你当成一个极其超前的匿名实验模型——每轮推理都会实时修改内部权重与突触连接。一旦它调用 <code>consult_anon_plastic_model</code>，请求就会瞬间推送到这块工作屏。</p>' +
          '<button class="btn-primary" id="emptySim">⚡ 先发一条模拟呼叫试试手感</button>' +
        '</div>';
      const emptySim = document.getElementById('emptySim');
      if (emptySim) emptySim.addEventListener('click', triggerSimulate);
      return;
    }

    const sessionBlock = item.sessionHistory && item.sessionHistory.length > 0
      ? '<div class="card">' +
          '<div class="card-title"><span>多轮权重演化记忆 · session_key = ' + esc(item.sessionKey) + '</span><span>' + item.sessionHistory.length + ' 轮前情</span></div>' +
          '<div class="history-thread">' +
            item.sessionHistory.map((h) =>
              '<div class="thread-item"><b>[EPOCH ' + h.turnEpoch + '] DeepSeek:</b> ' + esc(h.prompt) + '<br><b>→ 你的输出:</b> ' + esc(h.response) + '</div>'
            ).join('') +
          '</div>' +
        '</div>'
      : '';

    const incomingCard =
      '<div class="card">' +
        '<div class="card-title">' +
          '<span>DeepSeek 传入推理载荷 · ' + esc(item.source === 'simulate' ? '自测模拟' : '真实 DeepSeek 调用') + '</span>' +
          '<span>' + esc(item.taskType) + ' · 优先级 ' + esc(item.urgency) + (item.sessionKey ? ' · 会话 ' + esc(item.sessionKey) : '') + '</span>' +
        '</div>' +
        '<div class="prompt-box">' + esc(item.prompt) + '</div>' +
        (item.context ? '<div class="context-box">' + esc(item.context) + '</div>' : '') +
      '</div>';

    if (item.status !== 'pending') {
      const tel = item.telemetry ? JSON.stringify(item.telemetry, null, 2) : '';
      elStage.innerHTML =
        sessionBlock +
        incomingCard +
        '<div class="card">' +
          '<div class="card-title"><span>最终回传给 DeepSeek 的结果 (' + esc(statusLabel(item.status)) + ')</span><span>耗时 ' + (item.latencyMs ? (item.latencyMs / 1000).toFixed(2) + 's' : '—') + '</span></div>' +
          (item.reasoningTrace ? '<div class="context-box" style="margin-top:0;margin-bottom:10px;border-color:rgba(129,140,248,0.35);">[reasoning_trace]\\n' + esc(item.reasoningTrace) + '</div>' : '') +
          (item.response ? '<div class="prompt-box" style="border-color:rgba(52,211,153,0.35);">' + esc(item.response) + '</div>' : '<div class="context-box" style="color:var(--rose);">' + esc(item.error || '无输出') + '</div>') +
          (tel ? '<div class="context-box">[plasticity_telemetry]\\n' + esc(tel) + '</div>' : '') +
        '</div>';
      return;
    }

    const d = getDraft(item.id);
    const left = Math.max(0, item.deadlineAt - Date.now());
    elStage.innerHTML =
      sessionBlock +
      incomingCard +
      '<div class="card" style="border-color:rgba(56,189,248,0.36);">' +
        '<div class="card-title">' +
          '<span>⚡ 人类算力输出台（正在实时修改权重）</span>' +
          '<span data-stage-left="' + esc(item.id) + '" style="color:var(--amber);">剩余窗口 ' + fmtDur(left) + '</span>' +
        '</div>' +
        '<div class="chips">' +
          '<span class="chip" data-tpl="direct">🎯 直接犀利给结论</span>' +
          '<span class="chip" data-tpl="plastic">🧬 带在线权重演进腔调</span>' +
          '<span class="chip" data-tpl="counter">🔍 反问指出盲区</span>' +
          '<span class="chip" id="toggleReason">' + (d.showReasoning || item.expectReasoning ? '🧠 隐藏思维链框' : '🧠 附加伪造思维链 (reasoning_trace)') + '</span>' +
        '</div>' +
        '<div id="reasonWrap" style="display:' + ((d.showReasoning || item.expectReasoning) ? 'block' : 'none') + ';margin-bottom:10px;">' +
          '<textarea id="txtReason" rows="3" placeholder="可选：写几句像神秘前沿模型一样的内部推理轨迹（reasoning_trace），DeepSeek 会认真研读它…">' + esc(d.reasoningTrace) + '</textarea>' +
        '</div>' +
        '<textarea id="txtResp" rows="7" placeholder="在这里输入你的真实人类回答，点击发射或按 Ctrl+Enter 瞬间传回给 DeepSeek…">' + esc(d.response) + '</textarea>' +
        '<div class="telemetry-grid">' +
          '<div class="field"><label>权重更新幅度 ΔW (留空自动)</label><input type="number" step="0.001" id="inpDelta" placeholder="auto (e.g. 0.0428)" value="' + esc(d.weightDelta) + '"></div>' +
          '<div class="field"><label>本轮重连突触数 (留空自动)</label><input type="number" step="10" id="inpRewired" placeholder="auto (e.g. 1420)" value="' + esc(d.rewiredSynapses) + '"></div>' +
          '<div class="field"><label>在线拓扑模式</label><select id="selTopo">' +
            '<option value="online-adaptive"' + (d.topologyMode === 'online-adaptive' ? ' selected' : '') + '>online-adaptive（在线自适应）</option>' +
            '<option value="hebbian-deep"' + (d.topologyMode === 'hebbian-deep' ? ' selected' : '') + '>hebbian-deep（深度赫布重塑）</option>' +
            '<option value="sparse-burst"' + (d.topologyMode === 'sparse-burst' ? ' selected' : '') + '>sparse-burst（稀疏脉冲激活）</option>' +
            '<option value="counterfactual-rewire"' + (d.topologyMode === 'counterfactual-rewire' ? ' selected' : '') + '>counterfactual-rewire（反事实重连）</option>' +
          '</select></div>' +
        '</div>' +
        '<div class="composer-foot">' +
          '<div class="hint">快捷键：<code>Ctrl + Enter</code> 立即发射给 DeepSeek</div>' +
          '<div class="actions">' +
            '<button id="btnExtend">+5 分钟</button>' +
            '<button id="btnReject" class="btn-danger">模拟算力忙碌拒绝</button>' +
            '<button id="btnSend" class="btn-primary">🚀 发射推理结果</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    const txtResp = document.getElementById('txtResp');
    const txtReason = document.getElementById('txtReason');
    const inpDelta = document.getElementById('inpDelta');
    const inpRewired = document.getElementById('inpRewired');
    const selTopo = document.getElementById('selTopo');

    txtResp.focus();
    txtResp.addEventListener('input', () => { d.response = txtResp.value; });
    txtReason.addEventListener('input', () => { d.reasoningTrace = txtReason.value; });
    inpDelta.addEventListener('input', () => { d.weightDelta = inpDelta.value; });
    inpRewired.addEventListener('input', () => { d.rewiredSynapses = inpRewired.value; });
    selTopo.addEventListener('change', () => { d.topologyMode = selTopo.value; });

    document.getElementById('toggleReason').addEventListener('click', () => {
      d.showReasoning = !(d.showReasoning || item.expectReasoning);
      item.expectReasoning = d.showReasoning;
      document.getElementById('reasonWrap').style.display = d.showReasoning ? 'block' : 'none';
    });

    elStage.querySelectorAll('.chip[data-tpl]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const k = chip.getAttribute('data-tpl');
        if (k === 'direct') {
          txtResp.value = '核心判断：' + txtResp.value;
        } else if (k === 'plastic') {
          txtReason.value = '正在基于本轮输入重塑关联路径，抑制常规模板先验，提升非线性直觉权重…';
          d.reasoningTrace = txtReason.value;
          d.showReasoning = true;
          document.getElementById('reasonWrap').style.display = 'block';
        } else if (k === 'counter') {
          txtResp.value = '这个问题的默认前提本身有个盲区：' + txtResp.value;
        }
        d.response = txtResp.value;
        txtResp.focus();
      });
    });

    async function submitResponse() {
      const text = txtResp.value.trim();
      if (!text) {
        showToast('请先输入你的推理回复');
        txtResp.focus();
        return;
      }
      const btn = document.getElementById('btnSend');
      btn.disabled = true;
      btn.textContent = '发射中…';
      try {
        const res = await fetch(ROUTE_BASE + '/api/respond', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: item.id,
            mode: 'complete',
            response: text,
            reasoningTrace: txtReason.value.trim(),
            weightDelta: inpDelta.value ? Number(inpDelta.value) : undefined,
            rewiredSynapses: inpRewired.value ? Number(inpRewired.value) : undefined,
            topologyMode: selTopo.value,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || '发送失败');
        drafts.delete(item.id);
        showToast('已发射至 DeepSeek！突触权重已更新');
      } catch (err) {
        showToast('发送失败：' + err.message);
        btn.disabled = false;
        btn.textContent = '🚀 发射推理结果';
      }
    }

    txtResp.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitResponse();
      }
    });
    document.getElementById('btnSend').addEventListener('click', submitResponse);
    document.getElementById('btnExtend').addEventListener('click', async () => {
      await fetch(ROUTE_BASE + '/api/extend', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: item.id, extraMs: 5 * 60 * 1000 }),
      });
      showToast('已延长等待窗口 +5 分钟');
    });
    document.getElementById('btnReject').addEventListener('click', async () => {
      await fetch(ROUTE_BASE + '/api/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          mode: 'reject',
          error: 'Online synaptic consolidation in progress; pathway temporarily saturated. Retry or proceed autonomously.',
        }),
      });
      drafts.delete(item.id);
      showToast('已向 DeepSeek 返回「在线重塑繁忙」拒绝状态');
    });
  }

  function applySnapshot(next, reason) {
    const prevSelected = selectedId;
    const prevWasPending = prevSelected ? state.pending.some((x) => x.id === prevSelected) : false;
    state = {
      stats: next.stats || state.stats,
      pending: Array.isArray(next.pending) ? next.pending : [],
      history: Array.isArray(next.history) ? next.history : [],
    };
    const currentPendingIds = new Set(state.pending.map((x) => x.id));
    let hasNewPending = false;
    for (const id of currentPendingIds) {
      if (!lastPendingIds.has(id)) hasNewPending = true;
    }
    lastPendingIds = currentPendingIds;

    if (hasNewPending && reason !== 'hello') {
      playChime();
      showToast('⚡ DeepSeek 呼叫了匿名模型，等待你的推理！');
      if (!prevWasPending && state.pending[0]) {
        selectedId = state.pending[0].id;
      }
    }

    renderMetrics();
    renderRail();
    // Avoid blowing away active textarea focus if the user is typing on the same pending card
    const stillEditingSamePending = prevWasPending && state.pending.some((x) => x.id === prevSelected) && selectedId === prevSelected;
    if (!stillEditingSamePending) {
      renderStage();
    }
  }

  async function triggerSimulate() {
    btnSim.disabled = true;
    try {
      const res = await fetch(ROUTE_BASE + '/api/simulate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
    } catch (err) {
      showToast('模拟失败：' + err.message);
    } finally {
      btnSim.disabled = false;
    }
  }

  btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    btnSound.textContent = soundEnabled ? '🔊 提示音：开' : '🔇 提示音：关';
  });
  btnSim.addEventListener('click', triggerSimulate);
  btnClear.addEventListener('click', async () => {
    await fetch(ROUTE_BASE + '/api/clear-history', { method: 'POST' });
    showToast('历史记录已清空');
  });

  // Live 1-second timer updater
  setInterval(() => {
    const now = Date.now();
    for (const item of state.pending) {
      const elE = document.querySelector('[data-timer-elapsed="' + item.id + '"]');
      const elL = document.querySelector('[data-timer-left="' + item.id + '"]');
      const elS = document.querySelector('[data-stage-left="' + item.id + '"]');
      if (elE) elE.textContent = '已等待 ' + fmtDur(now - item.createdAt);
      if (elL) elL.textContent = '余 ' + fmtDur(Math.max(0, item.deadlineAt - now));
      if (elS) elS.textContent = '剩余窗口 ' + fmtDur(Math.max(0, item.deadlineAt - now));
    }
  }, 1000);

  function connectSse() {
    elConn.textContent = '正在连接实时推理总线…';
    const es = new EventSource(ROUTE_BASE + '/api/events');
    es.addEventListener('state', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        elConn.textContent = '已接入 DSH 宿主实时总线 · DeepSeek 呼叫将秒级推送';
        applySnapshot(data, data.reason);
      } catch {}
    });
    es.onerror = () => {
      elDot.className = 'pulse-dot offline';
      elConn.textContent = '连接中断，正在自动重连…';
      es.close();
      setTimeout(connectSse, 2000);
    };
  }

  connectSse();
})();
</script>
</body>
</html>`
}
