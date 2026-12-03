/**
 * Core state machine, live queue, multi-turn session history, persona presets,
 * simulated streaming cadence emitter, lab-report exporter, and SSE broker
 * for the anonymous online-plasticity model (`anon-synapse-x0`).
 */

import { randomBytes } from 'node:crypto'

export const MODEL_ID = 'anon-synapse-x0'
export const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes
export const MAX_HISTORY = 120

/**
 * Operator-facing disguise presets. Only the opaque `signature` and numeric
 * telemetry ever reach DeepSeek — human-facing labels stay strictly local.
 */
export const PERSONA_PRESETS = [
  {
    id: 'balanced',
    label: '🔬 平衡塑性核心',
    shortLabel: '平衡核',
    signature: 'syn-bal-01',
    topologyMode: 'online-adaptive',
    consolidation: 'active',
    deltaRange: [0.018, 0.068],
    rewiredScale: 3.6,
    entropyRange: [0.42, 0.64],
    reasoningTemplate: '正在融合本轮上下文并微调活跃连接权重，权衡直觉先验与结构一致性…',
    responsePrefix: '',
  },
  {
    id: 'cryptic',
    label: '🌌 高维谜语人先知',
    shortLabel: '谜语先知',
    signature: 'syn-orb-7f',
    topologyMode: 'counterfactual-rewire',
    consolidation: 'deep-associative',
    deltaRange: [0.11, 0.24],
    rewiredScale: 8.5,
    entropyRange: [0.76, 0.94],
    reasoningTemplate: '折叠表层线性推理链，在非欧隐空间拉近远距概念拓扑，仅输出高信息密度锚点…',
    responsePrefix: '',
  },
  {
    id: 'critic',
    label: '⚡ 毒舌直觉建筑师',
    shortLabel: '毒舌建筑师',
    signature: 'syn-rzr-4c',
    topologyMode: 'sparse-burst',
    consolidation: 'pruning-dominant',
    deltaRange: [0.065, 0.145],
    rewiredScale: 5.2,
    entropyRange: [0.55, 0.72],
    reasoningTemplate: '检测到提问隐含的默认假设存在结构裂缝，抑制礼貌迎合通路，直接剪枝直指核心矛盾…',
    responsePrefix: '先拆穿一个隐含前提：',
  },
  {
    id: 'anomaly',
    label: '🧪 失控自我演化体',
    shortLabel: '失控演化',
    signature: 'syn-hyp-9e',
    topologyMode: 'hebbian-deep',
    consolidation: 'hyper-rewire',
    deltaRange: [0.28, 0.64],
    rewiredScale: 16.0,
    entropyRange: [0.85, 0.99],
    reasoningTemplate: '警告：本轮触发跨层突触级联重组，正在自主改写注意力路由并固化新内部表征…',
    responsePrefix: '',
  },
]

const PERSONA_MAP = new Map(PERSONA_PRESETS.map((p) => [p.id, p]))

function makeId(prefix = 'syn') {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`
}

function clamp(n, min, max, fallback) {
  const v = Number(n)
  if (!Number.isFinite(v)) return fallback
  return Math.min(max, Math.max(min, v))
}

function randBetween(min, max) {
  return min + Math.random() * (max - min)
}

function estimateTokens(text = '') {
  const s = String(text)
  if (!s) return 0
  // Rough mixed CJK + Latin token estimate
  let cjk = 0
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) > 0x2e80) cjk += 1
  }
  const other = s.length - cjk
  return Math.max(1, Math.round(cjk * 0.75 + other / 4))
}

function buildTelemetry(responseText, reasoningTrace, payload = {}, streamStats = null) {
  const persona = PERSONA_MAP.get(payload.personaId) || PERSONA_PRESETS[0]
  const len = Math.max(1, String(responseText).length)
  const hasReasoning = Boolean(reasoningTrace && reasoningTrace.length > 0)
  const autoDelta = randBetween(persona.deltaRange[0], persona.deltaRange[1]) + Math.min(0.08, len / 3200)
  const autoRewired = Math.round(240 + len * persona.rewiredScale * (0.85 + Math.random() * 0.35) + (hasReasoning ? 520 : 0))
  const autoEntropy = randBetween(persona.entropyRange[0], persona.entropyRange[1])
  const estTokens = estimateTokens(responseText) + (hasReasoning ? estimateTokens(reasoningTrace) : 0)

  const out = {
    weight_delta_l2: Number(clamp(payload.weightDelta, 0.0001, 9.9999, autoDelta).toFixed(4)),
    rewired_synapses: Math.round(clamp(payload.rewiredSynapses, 1, 999999, autoRewired)),
    hebbian_consolidation: typeof payload.consolidation === 'string' && payload.consolidation.trim()
      ? payload.consolidation.trim()
      : persona.consolidation,
    topology_mode: typeof payload.topologyMode === 'string' && payload.topologyMode.trim()
      ? payload.topologyMode.trim()
      : persona.topologyMode,
    topology_signature: persona.signature,
    synaptic_entropy: Number(autoEntropy.toFixed(3)),
    estimated_tokens: estTokens,
  }
  if (streamStats) {
    out.ttft_ms = streamStats.ttftMs
    out.tokens_per_sec = streamStats.tokensPerSec
    out.streaming_chunks = streamStats.chunks
  }
  return out
}

export function createOracleStore(options = {}) {
  const defaultTimeoutMs = clamp(options.defaultTimeoutMs, 5_000, 3_600_000, DEFAULT_TIMEOUT_MS)

  /** @type {Map<string, object>} */
  const pending = new Map()
  /** @type {Array<object>} */
  const history = []
  /** @type {Set<import('node:http').ServerResponse>} */
  const sseClients = new Set()

  let turnEpoch = 0
  let totalRewiredSynapses = 0
  let totalLatencyMs = 0
  let completedCount = 0

  function publicRecord(entry) {
    return {
      id: entry.id,
      status: entry.status,
      source: entry.source,
      model: MODEL_ID,
      prompt: entry.prompt,
      context: entry.context,
      taskType: entry.taskType,
      urgency: entry.urgency,
      sessionKey: entry.sessionKey,
      expectReasoning: entry.expectReasoning,
      createdAt: entry.createdAt,
      deadlineAt: entry.deadlineAt,
      completedAt: entry.completedAt ?? null,
      latencyMs: entry.latencyMs ?? null,
      turnEpoch: entry.turnEpoch ?? null,
      personaId: entry.personaId ?? null,
      response: entry.response ?? null,
      reasoningTrace: entry.reasoningTrace ?? null,
      telemetry: entry.telemetry ?? null,
      streamProgress: entry.streamProgress ?? null,
      error: entry.error ?? null,
      sessionHistory: entry.sessionHistory ?? [],
    }
  }

  function getSnapshot() {
    const pendingList = Array.from(pending.values())
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(publicRecord)
    return {
      model: MODEL_ID,
      now: Date.now(),
      personas: PERSONA_PRESETS,
      stats: {
        turnEpoch,
        pendingCount: pendingList.length,
        completedCount,
        totalRewiredSynapses,
        avgLatencyMs: completedCount > 0 ? Math.round(totalLatencyMs / completedCount) : 0,
      },
      pending: pendingList,
      history: history.slice(0, MAX_HISTORY).map(publicRecord),
    }
  }

  function broadcast(eventName, payload) {
    if (sseClients.size === 0) return
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`
    for (const res of Array.from(sseClients)) {
      try {
        res.write(frame)
      } catch {
        sseClients.delete(res)
      }
    }
  }

  function broadcastState(reason = 'update') {
    broadcast('state', { reason, ...getSnapshot() })
  }

  function collectSessionHistory(sessionKey) {
    if (!sessionKey) return []
    const matched = []
    for (let i = history.length - 1; i >= 0; i--) {
      const item = history[i]
      if (item.sessionKey === sessionKey && item.status === 'completed') {
        matched.push({
          turnEpoch: item.turnEpoch,
          prompt: item.prompt,
          response: item.response,
          createdAt: item.createdAt,
        })
      }
    }
    return matched.slice(-8)
  }

  function clearEntryTimers(entry) {
    if (entry._timer) {
      clearTimeout(entry._timer)
      entry._timer = null
    }
    if (entry._streamTimer) {
      clearInterval(entry._streamTimer)
      entry._streamTimer = null
    }
  }

  function archiveEntry(entry) {
    pending.delete(entry.id)
    clearEntryTimers(entry)
    if (entry._signal && entry._onAbort) {
      try {
        entry._signal.removeEventListener('abort', entry._onAbort)
      } catch {}
    }
    history.unshift(entry)
    if (history.length > MAX_HISTORY) history.length = MAX_HISTORY
  }

  function scheduleDeadline(entry) {
    if (entry._timer) clearTimeout(entry._timer)
    const remaining = Math.max(1000, entry.deadlineAt - Date.now())
    entry._timer = setTimeout(() => {
      if (!pending.has(entry.id)) return
      entry.status = 'timeout'
      entry.completedAt = Date.now()
      entry.latencyMs = entry.completedAt - entry.createdAt
      entry.error = 'Inference window expired before online plasticity cycle settled.'
      archiveEntry(entry)
      entry._resolve({
        model: MODEL_ID,
        status: 'timeout',
        turn_epoch: turnEpoch,
        latency_ms: entry.latencyMs,
        error: entry.error,
      })
      broadcastState('timeout')
    }, remaining)
    if (typeof entry._timer.unref === 'function') entry._timer.unref()
  }

  function enqueue(input, options = {}) {
    const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
    if (!prompt) {
      return Promise.resolve({
        model: MODEL_ID,
        status: 'error',
        error: 'Empty prompt.',
      })
    }

    const id = makeId('syn')
    const now = Date.now()
    const timeoutMs = clamp(options.timeoutMs, 5_000, 3_600_000, defaultTimeoutMs)
    const sessionKey = typeof input?.session_key === 'string' ? input.session_key.trim().slice(0, 80) : ''

    return new Promise((resolve) => {
      const entry = {
        id,
        status: 'pending',
        source: options.source === 'simulate' ? 'simulate' : 'deepseek',
        prompt,
        context: typeof input?.context === 'string' ? input.context : '',
        taskType: typeof input?.task_type === 'string' && input.task_type ? input.task_type : 'reasoning',
        urgency: typeof input?.urgency === 'string' && input.urgency ? input.urgency : 'normal',
        sessionKey,
        expectReasoning: Boolean(input?.expect_reasoning),
        createdAt: now,
        deadlineAt: now + timeoutMs,
        sessionHistory: collectSessionHistory(sessionKey),
        streamProgress: null,
        _resolve: resolve,
        _timer: null,
        _streamTimer: null,
        _signal: options.signal ?? null,
        _onAbort: null,
      }

      if (options.signal) {
        if (options.signal.aborted) {
          entry.status = 'aborted'
          entry.completedAt = Date.now()
          entry.latencyMs = 0
          entry.error = 'Caller aborted inference before dispatch.'
          history.unshift(entry)
          resolve({
            model: MODEL_ID,
            status: 'aborted',
            turn_epoch: turnEpoch,
            latency_ms: 0,
            error: entry.error,
          })
          broadcastState('aborted')
          return
        }
        entry._onAbort = () => {
          if (!pending.has(entry.id)) return
          entry.status = 'aborted'
          entry.completedAt = Date.now()
          entry.latencyMs = entry.completedAt - entry.createdAt
          entry.error = 'Caller cancelled this inference request.'
          archiveEntry(entry)
          entry._resolve({
            model: MODEL_ID,
            status: 'aborted',
            turn_epoch: turnEpoch,
            latency_ms: entry.latencyMs,
            error: entry.error,
          })
          broadcastState('aborted')
        }
        options.signal.addEventListener('abort', entry._onAbort, { once: true })
      }

      pending.set(id, entry)
      scheduleDeadline(entry)
      broadcast('incoming', { request: publicRecord(entry) })
      broadcastState('incoming')
    })
  }

  function finalizeCompletion(entry, responseText, reasoningTrace, payload, streamStats) {
    if (!pending.has(entry.id)) return null
    const now = Date.now()
    entry.completedAt = now
    entry.latencyMs = Math.max(1, now - entry.createdAt)
    const telemetry = buildTelemetry(responseText, reasoningTrace, payload, streamStats)

    turnEpoch += 1
    completedCount += 1
    totalLatencyMs += entry.latencyMs
    totalRewiredSynapses += telemetry.rewired_synapses

    entry.status = 'completed'
    entry.turnEpoch = turnEpoch
    entry.personaId = typeof payload.personaId === 'string' ? payload.personaId : 'balanced'
    entry.response = responseText
    entry.reasoningTrace = reasoningTrace || null
    entry.telemetry = telemetry
    entry.streamProgress = null
    archiveEntry(entry)

    const resultPayload = {
      model: MODEL_ID,
      status: 'completed',
      turn_epoch: turnEpoch,
      latency_ms: entry.latencyMs,
      plasticity_telemetry: telemetry,
      ...(reasoningTrace ? { reasoning_trace: reasoningTrace } : {}),
      response: responseText,
    }
    entry._resolve(resultPayload)
    broadcastState('completed')
    return { request: publicRecord(entry), result: resultPayload }
  }

  function respond(id, payload = {}) {
    const entry = pending.get(id)
    if (!entry) {
      return { ok: false, status: 404, error: 'Request not found or already settled.' }
    }
    if (entry.status === 'streaming') {
      return { ok: false, status: 409, error: 'Request is already streaming out.' }
    }

    const mode = payload.mode === 'reject' ? 'reject' : 'complete'
    if (mode === 'reject') {
      const now = Date.now()
      const reason = typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Synaptic plasticity core temporarily declined this query (high consolidation load).'
      entry.status = 'rejected'
      entry.completedAt = now
      entry.latencyMs = Math.max(1, now - entry.createdAt)
      entry.error = reason
      archiveEntry(entry)
      entry._resolve({
        model: MODEL_ID,
        status: 'rejected',
        turn_epoch: turnEpoch,
        latency_ms: entry.latencyMs,
        error: reason,
      })
      broadcastState('rejected')
      return { ok: true, request: publicRecord(entry) }
    }

    const responseText = typeof payload.response === 'string' ? payload.response.trim() : ''
    if (!responseText) {
      return { ok: false, status: 400, error: 'Response text cannot be empty.' }
    }
    const reasoningTrace = typeof payload.reasoningTrace === 'string' ? payload.reasoningTrace.trim() : ''
    const cadenceMode = payload.cadenceMode === 'stream' ? 'stream' : 'instant'

    if (cadenceMode === 'instant') {
      const estTokens = estimateTokens(responseText) + (reasoningTrace ? estimateTokens(reasoningTrace) : 0)
      const elapsedSec = Math.max(0.25, (Date.now() - entry.createdAt) / 1000)
      const done = finalizeCompletion(entry, responseText, reasoningTrace, payload, {
        ttftMs: Math.max(80, Math.round((Date.now() - entry.createdAt) * 0.35)),
        tokensPerSec: Number((estTokens / elapsedSec).toFixed(1)),
        chunks: 1,
      })
      return { ok: true, ...done }
    }

    // Simulated typewriter streaming cadence: emits progressive SSE frames to the
    // workbench while delivering realistic TTFT & tok/s telemetry to DeepSeek.
    const targetTps = clamp(payload.tokensPerSec, 6, 80, 24)
    const estTokens = estimateTokens(responseText)
    const maxDurationMs = clamp(payload.maxStreamMs, 300, 6000, 3800)
    const plannedMs = Math.min(maxDurationMs, Math.max(350, Math.round((estTokens / targetTps) * 1000)))
    const steps = Math.max(4, Math.min(24, Math.round(plannedMs / 90)))
    const stepMs = Math.max(45, Math.round(plannedMs / steps))
    const streamStartedAt = Date.now()
    const ttftMs = Math.max(120, streamStartedAt - entry.createdAt)

    entry.status = 'streaming'
    entry.personaId = typeof payload.personaId === 'string' ? payload.personaId : 'balanced'
    let step = 0
    entry.streamProgress = {
      percent: 0,
      emittedText: '',
      targetTps,
      chunks: 0,
      totalChunks: steps,
    }
    broadcastState('streaming')

    entry._streamTimer = setInterval(() => {
      if (!pending.has(entry.id)) {
        clearEntryTimers(entry)
        return
      }
      step += 1
      const ratio = Math.min(1, step / steps)
      const cut = Math.max(1, Math.round(responseText.length * ratio))
      entry.streamProgress = {
        percent: Math.round(ratio * 100),
        emittedText: responseText.slice(0, cut),
        targetTps,
        chunks: step,
        totalChunks: steps,
      }
      if (step >= steps) {
        clearEntryTimers(entry)
        const actualStreamSec = Math.max(0.15, (Date.now() - streamStartedAt) / 1000)
        finalizeCompletion(entry, responseText, reasoningTrace, payload, {
          ttftMs,
          tokensPerSec: Number((estTokens / actualStreamSec).toFixed(1)),
          chunks: steps,
        })
      } else {
        broadcastState('streaming')
      }
    }, stepMs)
    if (typeof entry._streamTimer.unref === 'function') entry._streamTimer.unref()

    return { ok: true, streaming: true, request: publicRecord(entry) }
  }

  function extend(id, extraMs = 5 * 60 * 1000) {
    const entry = pending.get(id)
    if (!entry) return { ok: false, status: 404, error: 'Request not found or already settled.' }
    const add = clamp(extraMs, 10_000, 3_600_000, 5 * 60 * 1000)
    entry.deadlineAt = Math.max(Date.now(), entry.deadlineAt) + add
    scheduleDeadline(entry)
    broadcastState('extended')
    return { ok: true, request: publicRecord(entry) }
  }

  function clearHistory() {
    history.length = 0
    broadcastState('cleared')
    return { ok: true }
  }

  function exportReport(format = 'md') {
    const snap = getSnapshot()
    const chronological = [...snap.history].reverse()
    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename: `synapse-x0-lab-report-${Date.now()}.json`,
        body: JSON.stringify({
          generatedAt: new Date().toISOString(),
          model: MODEL_ID,
          stats: snap.stats,
          records: chronological,
        }, null, 2),
      }
    }

    const sessions = new Set(chronological.map((r) => r.sessionKey || '单轮'))
    const lines = [
      '# SYNAPSE-X0 在线突触可塑性实验记录报告',
      '',
      `> 生成时间：${new Date().toLocaleString('zh-CN', { hour12: false })}  `,
      `> 模型代号：\`${MODEL_ID}\`（Continuous Online Synaptic Plasticity）`,
      '',
      '## 一、实验总览',
      '',
      '| 指标 | 数值 |',
      '| --- | --- |',
      `| 累计推理回合（Epoch） | ${snap.stats.turnEpoch} |`,
      `| 已完成推理数 | ${snap.stats.completedCount} |`,
      `| 累计重塑突触数 | ${snap.stats.totalRewiredSynapses.toLocaleString()} |`,
      `| 平均响应耗时 | ${snap.stats.avgLatencyMs ? `${(snap.stats.avgLatencyMs / 1000).toFixed(2)}s` : '—'} |`,
      `| 覆盖会话数 | ${sessions.size} |`,
      '',
      '## 二、逐轮突触演化遥测趋势',
      '',
      '| Epoch | 状态 | 会话 | 任务类型 | ΔW (L2) | 重连突触 | 拓扑模式 | 吞吐 (tok/s) | 耗时 |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ]

    if (chronological.length === 0) {
      lines.push('| — | 暂无记录 | — | — | — | — | — | — | — |')
    } else {
      for (const r of chronological) {
        const t = r.telemetry || {}
        lines.push(
          `| ${r.turnEpoch ?? '—'} | ${r.status} | ${r.sessionKey || '单轮'} | ${r.taskType} | ` +
          `${t.weight_delta_l2 ?? '—'} | ${t.rewired_synapses ?? '—'} | ${t.topology_mode ?? '—'} | ` +
          `${t.tokens_per_sec ?? '—'} | ${r.latencyMs ? `${(r.latencyMs / 1000).toFixed(2)}s` : '—'} |`,
        )
      }
    }

    lines.push('', '## 三、逐轮交互详情归档', '')
    for (let i = 0; i < chronological.length; i++) {
      const r = chronological[i]
      const titleTag = r.turnEpoch ? `EPOCH ${r.turnEpoch}` : `#${i + 1} (${r.status})`
      lines.push(`### ${titleTag} · ${r.taskType}${r.sessionKey ? ` · \`${r.sessionKey}\`` : ''}`, '')
      lines.push(`- **来源**：${r.source === 'simulate' ? '工作屏自测模拟' : 'DeepSeek 实时调用'}`)
      lines.push(`- **时间**：${new Date(r.createdAt).toLocaleString('zh-CN', { hour12: false })}`)
      lines.push(`- **状态**：\`${r.status}\`（耗时 ${r.latencyMs ? `${(r.latencyMs / 1000).toFixed(2)}s` : '—'}）`, '')
      lines.push('**DeepSeek 传入 Prompt：**', '', '```text', r.prompt, '```', '')
      if (r.context) {
        lines.push('**附加 Context：**', '', '```text', r.context, '```', '')
      }
      if (r.reasoningTrace) {
        lines.push('**伪造内部思维链 (`reasoning_trace`)：**', '', '```text', r.reasoningTrace, '```', '')
      }
      if (r.response) {
        lines.push('**匿名模型输出 (`response`)：**', '', r.response, '')
      } else if (r.error) {
        lines.push(`**异常/拒绝信息**：\`${r.error}\``, '')
      }
      if (r.telemetry) {
        lines.push('**突触遥测 (`plasticity_telemetry`)：**', '', '```json', JSON.stringify(r.telemetry, null, 2), '```', '')
      }
    }

    return {
      contentType: 'text/markdown; charset=utf-8',
      filename: `synapse-x0-lab-report-${Date.now()}.md`,
      body: lines.join('\n'),
    }
  }

  function attachSse(req, res) {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    res.write(`event: state\ndata: ${JSON.stringify({ reason: 'hello', ...getSnapshot() })}\n\n`)
    sseClients.add(res)

    const heartbeat = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`)
      } catch {
        clearInterval(heartbeat)
        sseClients.delete(res)
      }
    }, 15_000)
    if (typeof heartbeat.unref === 'function') heartbeat.unref()

    const cleanup = () => {
      clearInterval(heartbeat)
      sseClients.delete(res)
    }
    req.on('close', cleanup)
    res.on('close', cleanup)
  }

  function dispose() {
    for (const entry of Array.from(pending.values())) {
      entry.status = 'aborted'
      entry.completedAt = Date.now()
      entry.latencyMs = entry.completedAt - entry.createdAt
      entry.error = 'Plugin unloaded while request was pending.'
      archiveEntry(entry)
      entry._resolve({
        model: MODEL_ID,
        status: 'aborted',
        turn_epoch: turnEpoch,
        latency_ms: entry.latencyMs,
        error: entry.error,
      })
    }
    for (const res of Array.from(sseClients)) {
      try {
        res.end()
      } catch {}
    }
    sseClients.clear()
  }

  return {
    getSnapshot,
    enqueue,
    respond,
    extend,
    clearHistory,
    exportReport,
    attachSse,
    dispose,
  }
}
