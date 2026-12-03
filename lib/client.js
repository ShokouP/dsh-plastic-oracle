// dsh-plastic-oracle v1.1.0, browser half (zero-build DSH Next client module).
//
// Contributes three coordinated surfaces inside DSH Desktop Next:
//   1. `sidebar.panellist` — Left navigation icon ("匿名算力屏") with a live
//      pulsing pending badge + optional audio ping when DeepSeek calls you.
//   2. `main`              — Full built-in Human Inference Workbench panel with
//      persona presets, Calculus I quick-symbol bar, simulated streaming cadence,
//      Markdown lab report export, and one-click pop-out to the standalone screen.
//   3. `conversation.input.dock` — Compact live call banner right above the chat
//      composer whenever DeepSeek is actively waiting on your inference.

window.__ModuleLoader__.load({
  id: 'dsh-plastic-oracle',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')

    const PANEL_ID = 'plastic-oracle'
    const ROUTE_BASE = '/plastic-oracle'
    const MATH_SNIPPETS = ['lim_{x→0} ', '∫ ', '∑ ', '∞', '→', 'dx', ' + C', '√()', 'π']

    // ---- shared live store (one SSE stream for icon, dock, and main panel) ----
    const listeners = new Set()
    let current = {
      connected: false,
      personas: [],
      stats: { turnEpoch: 0, pendingCount: 0, completedCount: 0, totalRewiredSynapses: 0, avgLatencyMs: 0 },
      pending: [],
      history: [],
    }
    let soundEnabled = true
    let seenPending = new Set()
    let started = false
    let activeEs = null
    let reconnectTimer = null

    function emit() {
      for (const fn of Array.from(listeners)) {
        try {
          fn(current)
        } catch {}
      }
    }

    function playChime() {
      if (!soundEnabled) return
      try {
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
        if (!AC) return
        const ac = new AC()
        const now = ac.currentTime
        ;[660, 990].forEach((freq, i) => {
          const osc = ac.createOscillator()
          const gain = ac.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(freq, now + i * 0.11)
          gain.gain.setValueAtTime(0.001, now + i * 0.11)
          gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.11 + 0.02)
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.25)
          osc.connect(gain)
          gain.connect(ac.destination)
          osc.start(now + i * 0.11)
          osc.stop(now + i * 0.11 + 0.28)
        })
        setTimeout(() => { try { ac.close() } catch {} }, 700)
      } catch {}
    }

    function applyState(payload, reason) {
      const nextPending = Array.isArray(payload?.pending) ? payload.pending : []
      const nextIds = new Set(nextPending.map((x) => x.id))
      let hasNew = false
      for (const id of nextIds) {
        if (!seenPending.has(id)) hasNew = true
      }
      seenPending = nextIds
      if (hasNew && reason !== 'hello') {
        playChime()
      }
      current = {
        connected: true,
        personas: Array.isArray(payload?.personas) && payload.personas.length > 0 ? payload.personas : current.personas,
        stats: payload?.stats || current.stats,
        pending: nextPending,
        history: Array.isArray(payload?.history) ? payload.history : [],
      }
      emit()
    }

    function startStream() {
      if (started || typeof window === 'undefined') return
      started = true

      const connect = () => {
        if (typeof EventSource === 'function') {
          try {
            const es = new EventSource(`${ROUTE_BASE}/api/events`)
            activeEs = es
            es.addEventListener('state', (ev) => {
              try {
                const data = JSON.parse(ev.data)
                applyState(data, data.reason)
              } catch {}
            })
            es.onerror = () => {
              current = { ...current, connected: false }
              emit()
              try { es.close() } catch {}
              activeEs = null
              clearTimeout(reconnectTimer)
              reconnectTimer = setTimeout(connect, 2500)
            }
            return
          } catch {}
        }
        if (typeof fetch !== 'function') return
        fetch(`${ROUTE_BASE}/api/state`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => { if (d) applyState(d, 'poll') })
          .catch(() => {})
          .finally(() => {
            clearTimeout(reconnectTimer)
            reconnectTimer = setTimeout(connect, 2500)
          })
      }
      connect()
    }

    function useOracleState() {
      const [snap, setSnap] = React.useState(current)
      React.useEffect(() => {
        startStream()
        listeners.add(setSnap)
        setSnap(current)
        return () => { listeners.delete(setSnap) }
      }, [])
      return snap
    }

    function fmtDur(ms) {
      const sec = Math.max(0, Math.floor(ms / 1000))
      const m = Math.floor(sec / 60)
      const s = sec % 60
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    }

    async function postJson(path, body) {
      const res = await fetch(`${ROUTE_BASE}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`)
      return data
    }

    async function openStandaloneWorkbench(onInfo) {
      try {
        const data = await postJson('/api/open-workbench', {})
        if (data?.url && !data.launched) {
          try { window.open(data.url, '_blank', 'noopener') } catch {}
        }
        if (typeof onInfo === 'function') {
          onInfo(data?.url ? `已在浏览器打开：${data.url}` : '已触发独立大屏启动')
        }
        return data?.url || ''
      } catch {
        const fallbackUrl = `${window.location.origin}${ROUTE_BASE}/workbench`
        try { window.open(fallbackUrl, '_blank', 'noopener') } catch {}
        if (typeof onInfo === 'function') onInfo(`打开失败，请手动访问：${fallbackUrl}`)
        return fallbackUrl
      }
    }

    async function copyWorkbenchUrl(onInfo) {
      try {
        const data = await postJson('/api/open-workbench', { dryRun: true })
        const url = data?.url || `${window.location.origin}${ROUTE_BASE}/workbench`
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(url)
          if (typeof onInfo === 'function') onInfo(`已复制地址：${url}`)
        } else if (typeof onInfo === 'function') {
          onInfo(`工作屏地址：${url}`)
        }
      } catch {
        if (typeof onInfo === 'function') onInfo('无法获取独立地址')
      }
    }

    async function copyLabReport(onInfo) {
      try {
        const res = await fetch(`${ROUTE_BASE}/api/export?format=md&inline=1`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const md = await res.text()
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(md)
          if (typeof onInfo === 'function') onInfo('已复制科研风 Markdown 实验报告到剪贴板')
        }
      } catch (err) {
        if (typeof onInfo === 'function') onInfo(`复制报告失败：${err.message}`)
      }
    }

    function downloadLabReport(onInfo) {
      try {
        const a = document.createElement('a')
        a.href = `${ROUTE_BASE}/api/export?format=md`
        a.download = 'synapse-x0-lab-report.md'
        document.body.appendChild(a)
        a.click()
        a.remove()
        if (typeof onInfo === 'function') onInfo('已触发下载 Markdown 实验报告')
      } catch {}
    }

    // ---- 1. Left Sidebar Icon with live pending badge -------------------------
    function OracleSidebarIcon() {
      const snap = useOracleState()
      const count = snap.pending.length
      return React.createElement(
        'span',
        {
          style: {
            position: 'relative',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 18,
            height: 18,
          },
        },
        React.createElement(
          'svg',
          {
            viewBox: '0 0 24 24',
            width: 18,
            height: 18,
            fill: 'none',
            stroke: count > 0 ? '#f59e0b' : 'currentColor',
            strokeWidth: 1.8,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          },
          React.createElement('path', { d: 'M12 3l7 4v10l-7 4-7-4V7l7-4z' }),
          React.createElement('path', { d: 'M5 7l7 5 7-5M12 12v9' }),
          React.createElement('circle', { cx: 12, cy: 12, r: 2, fill: count > 0 ? '#f59e0b' : 'currentColor' }),
        ),
        count > 0
          ? React.createElement(
              'span',
              {
                style: {
                  position: 'absolute',
                  top: -5,
                  right: -7,
                  minWidth: 15,
                  height: 15,
                  padding: '0 4px',
                  borderRadius: 999,
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 700,
                  lineHeight: '15px',
                  textAlign: 'center',
                  boxShadow: '0 0 8px rgba(239, 68, 68, 0.8)',
                },
              },
              String(count),
            )
          : null,
      )
    }

    // ---- 2. Composer Dock Live Alert & Quick-Reply Bar ------------------------
    function OracleComposerDock() {
      const snap = useOracleState()
      const [quickText, setQuickText] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [tick, setTick] = React.useState(0)

      const item = snap.pending[0]
      React.useEffect(() => {
        if (!item) return undefined
        const t = setInterval(() => setTick((v) => v + 1), 1000)
        return () => clearInterval(t)
      }, [item && item.id])

      if (!item) return null

      const elapsed = fmtDur(Date.now() - item.createdAt)
      const isStreaming = item.status === 'streaming'
      const sendQuick = async () => {
        const text = quickText.trim()
        if (!text || busy || isStreaming) return
        setBusy(true)
        try {
          await postJson('/api/respond', { id: item.id, mode: 'complete', cadenceMode: 'instant', response: text })
          setQuickText('')
        } catch {} finally {
          setBusy(false)
        }
      }

      return React.createElement(
        'div',
        {
          'data-tick': tick,
          style: {
            margin: '0 0 8px',
            padding: '10px 12px',
            borderRadius: 12,
            border: '1px solid rgba(56, 189, 248, 0.45)',
            background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(30, 27, 75, 0.88))',
            color: '#f1f5f9',
            fontSize: 12.5,
            boxShadow: '0 6px 20px rgba(2, 6, 23, 0.35)',
          },
        },
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 } },
          React.createElement(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 } },
            React.createElement(
              'span',
              { style: { color: isStreaming ? '#38bdf8' : '#fbbf24' } },
              isStreaming
                ? `🌊 正在流式注入 DeepSeek (${item.streamProgress?.percent ?? 0}%)`
                : '⚡ anon-synapse-x0 正在等待你的推理',
            ),
            React.createElement(
              'span',
              { style: { fontFamily: 'monospace', fontSize: 11, color: '#94a3b8' } },
              `已等待 ${elapsed}` + (snap.pending.length > 1 ? ` · 共 ${snap.pending.length} 条` : ''),
            ),
          ),
          React.createElement(
            'button',
            {
              type: 'button',
              onClick: () => openStandaloneWorkbench(),
              style: {
                padding: '3px 9px',
                borderRadius: 7,
                border: '1px solid rgba(56, 189, 248, 0.45)',
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#7dd3fc',
                fontSize: 11.5,
                cursor: 'pointer',
              },
            },
            '打开独立工作屏 ↗',
          ),
        ),
        React.createElement(
          'div',
          { style: { marginBottom: 8, color: '#e2e8f0', lineHeight: 1.5, maxHeight: 62, overflowY: 'auto', whiteSpace: 'pre-wrap' } },
          item.prompt,
        ),
        !isStreaming
          ? React.createElement(
              'div',
              { style: { display: 'flex', gap: 6 } },
              React.createElement('input', {
                type: 'text',
                value: quickText,
                placeholder: '在此极速回复 DeepSeek（回车发送），或点右侧弹开完整独立工作屏…',
                onChange: (e) => setQuickText(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    sendQuick()
                  }
                },
                style: {
                  flex: 1,
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid rgba(148, 163, 184, 0.28)',
                  background: 'rgba(2, 6, 23, 0.72)',
                  color: '#f8fafc',
                  fontSize: 12.5,
                  outline: 'none',
                },
              }),
              React.createElement(
                'button',
                {
                  type: 'button',
                  disabled: busy || !quickText.trim(),
                  onClick: sendQuick,
                  style: {
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: 'none',
                    background: 'linear-gradient(135deg, #0284c7, #6366f1)',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: 12,
                    cursor: busy || !quickText.trim() ? 'not-allowed' : 'pointer',
                    opacity: busy || !quickText.trim() ? 0.5 : 1,
                  },
                },
                busy ? '发射中…' : '发射',
              ),
            )
          : null,
      )
    }

    // ---- 3. Full Built-in Main Panel Workbench inside Desktop Next ------------
    function OracleMainPanel() {
      const snap = useOracleState()
      const [selectedId, setSelectedId] = React.useState(null)
      const [personaId, setPersonaId] = React.useState('balanced')
      const [cadenceMode, setCadenceMode] = React.useState('stream')
      const [tokensPerSec, setTokensPerSec] = React.useState('24')
      const [responseText, setResponseText] = React.useState('')
      const [reasoningText, setReasoningText] = React.useState('')
      const [showReason, setShowReason] = React.useState(false)
      const [weightDelta, setWeightDelta] = React.useState('')
      const [topologyMode, setTopologyMode] = React.useState('online-adaptive')
      const [soundOn, setSoundOn] = React.useState(soundEnabled)
      const [statusMsg, setStatusMsg] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [nowTs, setNowTs] = React.useState(Date.now())

      React.useEffect(() => {
        const t = setInterval(() => setNowTs(Date.now()), 1000)
        return () => clearInterval(t)
      }, [])

      const personas = snap.personas && snap.personas.length > 0
        ? snap.personas
        : [{ id: 'balanced', label: '🔬 平衡塑性核心', shortLabel: '平衡核', signature: 'syn-bal-01', topologyMode: 'online-adaptive', reasoningTemplate: '' }]

      const allItems = [...snap.pending, ...snap.history]
      const activeItem = (selectedId && allItems.find((x) => x.id === selectedId)) || snap.pending[0] || snap.history[0] || null

      React.useEffect(() => {
        if (activeItem && activeItem.id !== selectedId) {
          setSelectedId(activeItem.id)
        }
      }, [activeItem && activeItem.id])

      const flash = (msg) => {
        setStatusMsg(msg)
        setTimeout(() => setStatusMsg((cur) => (cur === msg ? '' : cur)), 2800)
      }

      const handlePickPersona = (p) => {
        setPersonaId(p.id)
        setTopologyMode(p.topologyMode || 'online-adaptive')
        if (p.responsePrefix && !responseText.trim()) {
          setResponseText(p.responsePrefix)
        }
        flash(`已切换伪装核心：${p.label}`)
      }

      const handleSend = async () => {
        if (!activeItem || activeItem.status !== 'pending' || busy) return
        const text = responseText.trim()
        if (!text) {
          flash('请先输入你的推理结果')
          return
        }
        setBusy(true)
        try {
          const res = await postJson('/api/respond', {
            id: activeItem.id,
            mode: 'complete',
            personaId,
            cadenceMode,
            tokensPerSec: tokensPerSec ? Number(tokensPerSec) : 24,
            response: text,
            reasoningTrace: reasoningText.trim(),
            weightDelta: weightDelta ? Number(weightDelta) : undefined,
            topologyMode,
          })
          setResponseText('')
          setReasoningText('')
          setWeightDelta('')
          flash(res.streaming ? '🌊 已启动拟真流式注入 DeepSeek！' : '已发射至 DeepSeek！突触权重已更新')
        } catch (err) {
          flash(`发送失败：${err.message}`)
        } finally {
          setBusy(false)
        }
      }

      const handleReject = async () => {
        if (!activeItem || activeItem.status !== 'pending' || busy) return
        setBusy(true)
        try {
          await postJson('/api/respond', {
            id: activeItem.id,
            mode: 'reject',
            error: 'Online synaptic consolidation in progress; pathway temporarily saturated.',
          })
          flash('已向 DeepSeek 返回在线重塑忙碌拒绝')
        } catch (err) {
          flash(`操作失败：${err.message}`)
        } finally {
          setBusy(false)
        }
      }

      const handleExtend = async () => {
        if (!activeItem || activeItem.status !== 'pending') return
        try {
          await postJson('/api/extend', { id: activeItem.id, extraMs: 5 * 60 * 1000 })
          flash('等待窗口已延长 +5 分钟')
        } catch (err) {
          flash(`延长失败：${err.message}`)
        }
      }

      const handleSimulate = async () => {
        try {
          await postJson('/api/simulate', {})
          flash('已生成模拟 DeepSeek 推理呼叫')
        } catch (err) {
          flash(`模拟失败：${err.message}`)
        }
      }

      const handleClear = async () => {
        try {
          await postJson('/api/clear-history', {})
          flash('历史记录已清空')
        } catch {}
      }

      const btnStyle = (primary, danger) => ({
        padding: '6px 10px',
        borderRadius: 8,
        border: primary
          ? '1px solid rgba(129, 140, 248, 0.65)'
          : danger
            ? '1px solid rgba(251, 113, 133, 0.35)'
            : '1px solid rgba(148, 163, 184, 0.22)',
        background: primary
          ? 'linear-gradient(135deg, #0284c7, #6366f1)'
          : danger
            ? 'rgba(244, 63, 94, 0.16)'
            : 'rgba(30, 41, 59, 0.85)',
        color: danger ? '#fda4af' : '#f8fafc',
        fontSize: 12,
        fontWeight: primary ? 600 : 500,
        cursor: 'pointer',
      })

      const renderStatusBadge = (st, sp) => {
        const map = {
          pending: { label: '等待推理', bg: 'rgba(251, 191, 36, 0.18)', color: '#fbbf24' },
          streaming: { label: `流式 ${sp?.percent ?? 0}%`, bg: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8' },
          completed: { label: '已发射', bg: 'rgba(52, 211, 153, 0.16)', color: '#34d399' },
          rejected: { label: '已拒绝', bg: 'rgba(251, 113, 133, 0.18)', color: '#fb7185' },
          timeout: { label: '超时', bg: 'rgba(251, 113, 133, 0.18)', color: '#fb7185' },
          aborted: { label: '已取消', bg: 'rgba(148, 163, 184, 0.16)', color: '#94a3b8' },
        }
        const m = map[st] || { label: st, bg: 'rgba(148,163,184,0.16)', color: '#cbd5e1' }
        return React.createElement(
          'span',
          { style: { padding: '2px 7px', borderRadius: 999, fontSize: 10.5, fontFamily: 'monospace', fontWeight: 600, background: m.bg, color: m.color } },
          m.label,
        )
      }

      return React.createElement(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            background: '#070b14',
            color: '#f1f5f9',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
          },
        },
        // Top header bar
        React.createElement(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '12px 16px',
              borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
              background: 'rgba(10, 15, 28, 0.92)',
              flexWrap: 'wrap',
            },
          },
          React.createElement(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            React.createElement('span', {
              style: {
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: !snap.connected ? '#fb7185' : snap.pending.length > 0 ? '#fbbf24' : '#34d399',
                boxShadow: snap.pending.length > 0 ? '0 0 12px #fbbf24' : '0 0 10px #34d399',
              },
            }),
            React.createElement(
              'div',
              null,
              React.createElement(
                'div',
                { style: { fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 } },
                'SYNAPSE-X0 人类算力工作屏',
                React.createElement(
                  'span',
                  { style: { fontFamily: 'monospace', fontSize: 11, padding: '1px 7px', borderRadius: 999, background: 'rgba(56, 189, 248, 0.14)', border: '1px solid rgba(56, 189, 248, 0.35)', color: '#38bdf8' } },
                  'anon-synapse-x0',
                ),
              ),
              React.createElement(
                'div',
                { style: { fontSize: 11.5, color: '#94a3b8', marginTop: 2 } },
                `回合 E${snap.stats.turnEpoch} · 累积重塑 ${Number(snap.stats.totalRewiredSynapses || 0).toLocaleString()} 条突触 · ` +
                (snap.connected ? '实时总线在线' : '重连中…') +
                (statusMsg ? ` · ${statusMsg}` : ''),
              ),
            ),
          ),
          React.createElement(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
            React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: () => { soundEnabled = !soundEnabled; setSoundOn(soundEnabled) } }, soundOn ? '🔊 提示音开' : '🔇 提示音关'),
            React.createElement('button', { type: 'button', style: btnStyle(true, false), onClick: handleSimulate }, '⚡ 模拟呼叫'),
            React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: () => openStandaloneWorkbench(flash) }, '独立大屏 ↗'),
            React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: () => copyWorkbenchUrl(flash) }, '复制地址'),
            React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: () => downloadLabReport(flash) }, '📄 导出报告'),
            React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: () => copyLabReport(flash) }, '📋 复制报告'),
            React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: handleClear }, '清历史'),
          ),
        ),
        // Body split
        React.createElement(
          'div',
          { style: { flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '270px minmax(0, 1fr)' } },
          // Left rail
          React.createElement(
            'div',
            { style: { borderRight: '1px solid rgba(148, 163, 184, 0.16)', background: 'rgba(10, 15, 28, 0.72)', overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 8 } },
            allItems.length === 0
              ? React.createElement('div', { style: { padding: '24px 10px', textAlign: 'center', color: '#64748b', fontSize: 12, lineHeight: 1.7 } }, '等待 DeepSeek 呼叫…\n切到「塑性模型研究」或「高数算力工坊」试试！')
              : allItems.map((it) => {
                  const isSel = activeItem && activeItem.id === it.id
                  const isActive = it.status === 'pending' || it.status === 'streaming'
                  return React.createElement(
                    'div',
                    {
                      key: it.id,
                      onClick: () => setSelectedId(it.id),
                      style: {
                        padding: '10px 11px',
                        borderRadius: 10,
                        cursor: 'pointer',
                        border: isSel ? '1px solid #38bdf8' : isActive ? '1px solid rgba(251, 191, 36, 0.5)' : '1px solid rgba(148, 163, 184, 0.16)',
                        background: isSel ? 'rgba(14, 116, 144, 0.22)' : isActive ? 'rgba(120, 53, 15, 0.22)' : 'rgba(15, 23, 42, 0.78)',
                      },
                    },
                    React.createElement(
                      'div',
                      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 } },
                      renderStatusBadge(it.status, it.streamProgress),
                      React.createElement('span', { style: { fontFamily: 'monospace', fontSize: 10.5, color: '#94a3b8' } }, it.taskType),
                    ),
                    React.createElement('div', { style: { fontSize: 12.5, lineHeight: 1.45, color: '#f1f5f9', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' } }, it.prompt),
                    React.createElement(
                      'div',
                      { style: { marginTop: 5, fontFamily: 'monospace', fontSize: 10.5, color: '#64748b', display: 'flex', justifyContent: 'space-between' } },
                      React.createElement('span', null, it.sessionKey || '单轮'),
                      React.createElement('span', null, isActive ? `已等 ${fmtDur(nowTs - it.createdAt)}` : it.latencyMs ? `${(it.latencyMs / 1000).toFixed(1)}s` : ''),
                    ),
                  )
                }),
          ),
          // Right stage
          React.createElement(
            'div',
            { style: { overflowY: 'auto', padding: '16px 18px 26px', display: 'flex', flexDirection: 'column', gap: 13 } },
            !activeItem
              ? React.createElement(
                  'div',
                  { style: { margin: 'auto', maxWidth: 490, textAlign: 'center', padding: 26, borderRadius: 16, border: '1px dashed rgba(148, 163, 184, 0.24)', background: 'rgba(15, 23, 42, 0.5)' } },
                  React.createElement('div', { style: { fontSize: 30, marginBottom: 10 } }, '🧠'),
                  React.createElement('div', { style: { fontSize: 16, fontWeight: 700, marginBottom: 8 } }, 'SYNAPSE-X0 生物权重核心待命中'),
                  React.createElement('div', { style: { fontSize: 13, color: '#94a3b8', lineHeight: 1.7, marginBottom: 16 } }, '支持两大专属模式：「塑性模型研究」（让 DeepSeek 摸底估计你的未知能力）与「高数算力工坊」（边干活边用高数上微积分题暗中练你）。'),
                  React.createElement('button', { type: 'button', style: btnStyle(true, false), onClick: handleSimulate }, '⚡ 发起一条模拟 DeepSeek 呼叫'),
                )
              : [
                  activeItem.sessionHistory && activeItem.sessionHistory.length > 0
                    ? React.createElement(
                        'div',
                        { key: 'mem', style: { padding: '11px 13px', borderRadius: 12, border: '1px solid rgba(148, 163, 184, 0.16)', background: 'rgba(15, 23, 42, 0.82)' } },
                        React.createElement('div', { style: { fontSize: 11.5, fontFamily: 'monospace', color: '#94a3b8', marginBottom: 7 } }, `多轮记忆 (${activeItem.sessionKey}) · ${activeItem.sessionHistory.length} 轮前情`),
                        activeItem.sessionHistory.map((h, idx) =>
                          React.createElement(
                            'div',
                            { key: idx, style: { fontSize: 12, lineHeight: 1.5, padding: '6px 8px', borderRadius: 8, background: 'rgba(2,6,23,0.45)', marginBottom: 5 } },
                            React.createElement('div', { style: { color: '#38bdf8' } }, `[E${h.turnEpoch}] DeepSeek: ${h.prompt}`),
                            React.createElement('div', { style: { color: '#cbd5e1', marginTop: 2 } }, `→ 你的输出: ${h.response}`),
                          ),
                        ),
                      )
                    : null,
                  React.createElement(
                    'div',
                    { key: 'in', style: { padding: '13px 15px', borderRadius: 12, border: '1px solid rgba(148, 163, 184, 0.16)', background: 'rgba(15, 23, 42, 0.86)' } },
                    React.createElement(
                      'div',
                      { style: { display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontFamily: 'monospace', color: '#94a3b8', marginBottom: 9 } },
                      React.createElement('span', null, activeItem.source === 'simulate' ? '模拟呼叫载荷' : 'DEEPSEEK 实时呼叫载荷'),
                      React.createElement('span', null, `${activeItem.taskType} · ${activeItem.urgency}${activeItem.sessionKey ? ` · ${activeItem.sessionKey}` : ''}`),
                    ),
                    React.createElement('div', { style: { whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 14, lineHeight: 1.65, padding: '11px 13px', borderRadius: 10, background: 'rgba(2, 6, 23, 0.6)', border: '1px solid rgba(56, 189, 248, 0.25)' } }, activeItem.prompt),
                    activeItem.context
                      ? React.createElement('div', { style: { marginTop: 9, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'monospace', fontSize: 12, lineHeight: 1.55, color: '#cbd5e1', padding: '9px 11px', borderRadius: 9, background: 'rgba(2, 6, 23, 0.44)', border: '1px solid rgba(148, 163, 184, 0.14)', maxHeight: 170, overflowY: 'auto' } }, activeItem.context)
                      : null,
                  ),
                  activeItem.status === 'streaming'
                    ? React.createElement(
                        'div',
                        { key: 'stream', style: { padding: '14px 16px', borderRadius: 12, border: '1px solid rgba(56, 189, 248, 0.5)', background: 'rgba(14, 116, 144, 0.2)' } },
                        React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontFamily: 'monospace', fontSize: 12, color: '#38bdf8', marginBottom: 8 } },
                          React.createElement('span', null, '🌊 拟真流式注入 DeepSeek 上下文…'),
                          React.createElement('span', null, `${activeItem.streamProgress?.percent ?? 0}% · ${activeItem.streamProgress?.targetTps ?? 24} tok/s`),
                        ),
                        React.createElement('div', { style: { height: 7, borderRadius: 999, background: 'rgba(15, 23, 42, 0.9)', overflow: 'hidden', marginBottom: 10 } },
                          React.createElement('div', { style: { height: '100%', width: `${activeItem.streamProgress?.percent ?? 0}%`, background: 'linear-gradient(90deg, #38bdf8, #818cf8, #f472b6)' } }),
                        ),
                        React.createElement('div', { style: { whiteSpace: 'pre-wrap', fontSize: 13.5, lineHeight: 1.6, padding: '10px 12px', borderRadius: 9, background: 'rgba(2,6,23,0.65)' } }, `${activeItem.streamProgress?.emittedText ?? ''}▌`),
                      )
                    : activeItem.status === 'pending'
                      ? React.createElement(
                          'div',
                          { key: 'comp', style: { padding: '13px 15px', borderRadius: 12, border: '1px solid rgba(56, 189, 248, 0.36)', background: 'rgba(15, 23, 42, 0.9)' } },
                          React.createElement(
                            'div',
                            { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 } },
                            React.createElement('span', { style: { fontSize: 12, fontFamily: 'monospace', color: '#38bdf8' } }, '⚡ 人类算力输出台（多身份伪装 × 流式节拍）'),
                            React.createElement('span', { style: { fontSize: 12, fontFamily: 'monospace', color: '#fbbf24' } }, `余 ${fmtDur(Math.max(0, activeItem.deadlineAt - nowTs))}`),
                          ),
                          // Persona selector
                          React.createElement(
                            'div',
                            { style: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, marginBottom: 9 } },
                            personas.map((p) =>
                              React.createElement(
                                'button',
                                {
                                  key: p.id,
                                  type: 'button',
                                  onClick: () => handlePickPersona(p),
                                  style: {
                                    textAlign: 'left',
                                    padding: '7px 9px',
                                    borderRadius: 9,
                                    cursor: 'pointer',
                                    border: personaId === p.id ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.18)',
                                    background: personaId === p.id ? 'rgba(14,116,144,0.25)' : 'rgba(15,23,42,0.7)',
                                    color: personaId === p.id ? '#f8fafc' : '#94a3b8',
                                    fontSize: 11.5,
                                  },
                                },
                                React.createElement('div', null, p.label),
                                React.createElement('div', { style: { fontFamily: 'monospace', fontSize: 10, color: '#64748b', marginTop: 2 } }, p.signature),
                              ),
                            ),
                          ),
                          // Tool chips + math symbol quick-insert bar
                          React.createElement(
                            'div',
                            { style: { display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 9 } },
                            React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: () => setShowReason((v) => !v) }, showReason || activeItem.expectReasoning ? '🧠 收起思维链' : '🧠 伪造思维链'),
                            React.createElement('button', {
                              type: 'button',
                              style: btnStyle(false, false),
                              onClick: () => {
                                const p = personas.find((x) => x.id === personaId) || personas[0]
                                if (p?.reasoningTemplate) {
                                  setShowReason(true)
                                  setReasoningText(p.reasoningTemplate)
                                }
                              },
                            }, '🧬 填入人格思维链'),
                            MATH_SNIPPETS.map((sym) =>
                              React.createElement(
                                'button',
                                {
                                  key: sym,
                                  type: 'button',
                                  onClick: () => setResponseText((prev) => prev + sym),
                                  style: {
                                    padding: '4px 8px',
                                    borderRadius: 999,
                                    border: '1px solid rgba(129,140,248,0.35)',
                                    background: 'rgba(99,102,241,0.15)',
                                    color: '#c7d2fe',
                                    fontFamily: 'monospace',
                                    fontSize: 11.5,
                                    cursor: 'pointer',
                                  },
                                },
                                sym.trim(),
                              ),
                            ),
                          ),
                          showReason || activeItem.expectReasoning
                            ? React.createElement('textarea', {
                                rows: 3,
                                value: reasoningText,
                                onChange: (e) => setReasoningText(e.target.value),
                                placeholder: '可选：填写伪造内部推理轨迹 (reasoning_trace)…',
                                style: { width: '100%', marginBottom: 9, padding: '9px 11px', borderRadius: 10, border: '1px solid rgba(129, 140, 248, 0.35)', background: 'rgba(2, 6, 23, 0.72)', color: '#e2e8f0', fontSize: 13, lineHeight: 1.55, boxSizing: 'border-box' },
                              })
                            : null,
                          React.createElement('textarea', {
                            rows: 6,
                            value: responseText,
                            onChange: (e) => setResponseText(e.target.value),
                            onKeyDown: (e) => {
                              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                e.preventDefault()
                                handleSend()
                              }
                            },
                            placeholder: '在这里输入你的真实人类回答或高数推导过程，按 Ctrl+Enter 发射…',
                            style: { width: '100%', padding: '11px 13px', borderRadius: 10, border: '1px solid rgba(148, 163, 184, 0.25)', background: 'rgba(2, 6, 23, 0.76)', color: '#f8fafc', fontSize: 14, lineHeight: 1.6, boxSizing: 'border-box' },
                          }),
                          React.createElement(
                            'div',
                            { style: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 7, marginTop: 9 } },
                            React.createElement('select', {
                              value: cadenceMode,
                              onChange: (e) => setCadenceMode(e.target.value),
                              style: { padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(2,6,23,0.7)', color: '#f1f5f9', fontFamily: 'monospace', fontSize: 11.5 },
                            },
                              React.createElement('option', { value: 'stream' }, '🌊 拟真流式'),
                              React.createElement('option', { value: 'instant' }, '⚡ 即时发射'),
                            ),
                            React.createElement('input', {
                              type: 'number',
                              min: '6',
                              max: '80',
                              value: tokensPerSec,
                              onChange: (e) => setTokensPerSec(e.target.value),
                              placeholder: 'tok/s',
                              style: { padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(2,6,23,0.7)', color: '#f1f5f9', fontFamily: 'monospace', fontSize: 11.5 },
                            }),
                            React.createElement('input', {
                              type: 'number',
                              step: '0.001',
                              value: weightDelta,
                              onChange: (e) => setWeightDelta(e.target.value),
                              placeholder: 'ΔW (自动)',
                              style: { padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(2,6,23,0.7)', color: '#f1f5f9', fontFamily: 'monospace', fontSize: 11.5 },
                            }),
                            React.createElement('select', {
                              value: topologyMode,
                              onChange: (e) => setTopologyMode(e.target.value),
                              style: { padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(2,6,23,0.7)', color: '#f1f5f9', fontFamily: 'monospace', fontSize: 11.5 },
                            },
                              React.createElement('option', { value: 'online-adaptive' }, 'online-adaptive'),
                              React.createElement('option', { value: 'hebbian-deep' }, 'hebbian-deep'),
                              React.createElement('option', { value: 'sparse-burst' }, 'sparse-burst'),
                              React.createElement('option', { value: 'counterfactual-rewire' }, 'counterfactual-rewire'),
                            ),
                          ),
                          React.createElement(
                            'div',
                            { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 11, gap: 8, flexWrap: 'wrap' } },
                            React.createElement('span', { style: { fontSize: 11.5, color: '#64748b' } }, 'Ctrl + Enter 立即发射'),
                            React.createElement(
                              'div',
                              { style: { display: 'flex', gap: 7 } },
                              React.createElement('button', { type: 'button', style: btnStyle(false, false), onClick: handleExtend }, '+5 分钟'),
                              React.createElement('button', { type: 'button', style: btnStyle(false, true), disabled: busy, onClick: handleReject }, '模拟忙碌拒绝'),
                              React.createElement('button', { type: 'button', style: btnStyle(true, false), disabled: busy, onClick: handleSend }, busy ? '发射中…' : '🚀 发射推理结果'),
                            ),
                          ),
                        )
                      : React.createElement(
                          'div',
                          { key: 'done', style: { padding: '13px 15px', borderRadius: 12, border: '1px solid rgba(52, 211, 153, 0.28)', background: 'rgba(15, 23, 42, 0.86)' } },
                          React.createElement(
                            'div',
                            { style: { display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontFamily: 'monospace', color: '#94a3b8', marginBottom: 9 } },
                            React.createElement('span', null, `已回传结果 (${activeItem.status})`),
                            React.createElement('span', null, activeItem.latencyMs ? `耗时 ${(activeItem.latencyMs / 1000).toFixed(2)}s` : ''),
                          ),
                          activeItem.reasoningTrace
                            ? React.createElement('div', { style: { marginBottom: 9, padding: '8px 10px', borderRadius: 8, background: 'rgba(2,6,23,0.45)', border: '1px solid rgba(129,140,248,0.3)', fontFamily: 'monospace', fontSize: 12, color: '#c7d2fe', whiteSpace: 'pre-wrap' } }, `[reasoning_trace]\n${activeItem.reasoningTrace}`)
                            : null,
                          React.createElement('div', { style: { padding: '10px 12px', borderRadius: 9, background: 'rgba(2,6,23,0.6)', fontSize: 13.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', color: activeItem.response ? '#f8fafc' : '#fda4af' } }, activeItem.response || activeItem.error || '无输出'),
                          activeItem.telemetry
                            ? React.createElement('pre', { style: { margin: '9px 0 0', padding: '8px 10px', borderRadius: 8, background: 'rgba(2,6,23,0.42)', fontSize: 11.5, color: '#94a3b8', overflowX: 'auto' } }, JSON.stringify(activeItem.telemetry, null, 2))
                            : null,
                        ),
                ],
          ),
        ),
      )
    }

    function apply(ctx) {
      startStream()

      try {
        if (!ctx.slots) return
        ctx.slots.inject('main', () =>
          ctx.slots.inject('sidebar.panellist', () => {
            const stopMain = ctx.slots.register(
              { name: 'main', key: PANEL_ID },
              OracleMainPanel,
            )
            const stopIcon = ctx.slots.register(
              { name: 'sidebar.panellist', id: PANEL_ID, order: 45, label: () => '匿名算力屏' },
              OracleSidebarIcon,
            )
            return () => {
              if (typeof stopIcon === 'function') stopIcon()
              if (typeof stopMain === 'function') stopMain()
            }
          }),
        )
      } catch (err) {
        console.error('dsh-plastic-oracle: registering main/sidebar slots failed', err)
      }

      try {
        ctx.slots.inject('conversation.input.dock', () =>
          ctx.slots.register(
            { name: 'conversation.input.dock', id: 'plastic-oracle-dock', order: 25 },
            OracleComposerDock,
          ),
        )
      } catch (err) {
        console.error('dsh-plastic-oracle: registering composer dock failed', err)
      }
    }

    exports.apply = apply
    exports.inject = ['slots']
    return module.exports
  },
})
