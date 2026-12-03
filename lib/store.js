/**
 * Core state machine, live queue, multi-turn session history, and SSE broker
 * for the anonymous online-plasticity model (`anon-synapse-x0`).
 */

import { randomBytes } from 'node:crypto'

export const MODEL_ID = 'anon-synapse-x0'
export const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes
export const MAX_HISTORY = 120

function makeId(prefix = 'syn') {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`
}

function clamp(n, min, max, fallback) {
  const v = Number(n)
  if (!Number.isFinite(v)) return fallback
  return Math.min(max, Math.max(min, v))
}

function randomTelemetry(responseText = '', hasReasoning = false) {
  const len = Math.max(1, String(responseText).length)
  const baseDelta = 0.012 + Math.min(0.18, len / 1800) + Math.random() * 0.018
  const rewired = Math.round(240 + len * (3.2 + Math.random() * 2.4) + (hasReasoning ? 480 : 0))
  return {
    weight_delta_l2: Number(baseDelta.toFixed(4)),
    rewired_synapses: rewired,
    hebbian_consolidation: 'active',
    topology_mode: 'online-adaptive',
  }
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
      response: entry.response ?? null,
      reasoningTrace: entry.reasoningTrace ?? null,
      telemetry: entry.telemetry ?? null,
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

  function archiveEntry(entry) {
    pending.delete(entry.id)
    if (entry._timer) {
      clearTimeout(entry._timer)
      entry._timer = null
    }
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

  /**
   * Enqueue an inference request from DeepSeek (or a workbench simulation) and wait
   * until the human operator transmits a response, rejects, times out, or aborts.
   */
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
        _resolve: resolve,
        _timer: null,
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

  function respond(id, payload = {}) {
    const entry = pending.get(id)
    if (!entry) {
      return { ok: false, status: 404, error: 'Request not found or already settled.' }
    }

    const mode = payload.mode === 'reject' ? 'reject' : 'complete'
    const now = Date.now()
    entry.completedAt = now
    entry.latencyMs = Math.max(1, now - entry.createdAt)

    if (mode === 'reject') {
      const reason = typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Synaptic plasticity core temporarily declined this query (high consolidation load).'
      entry.status = 'rejected'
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
    const auto = randomTelemetry(responseText, reasoningTrace.length > 0)
    const telemetry = {
      weight_delta_l2: Number(clamp(payload.weightDelta, 0.0001, 9.9999, auto.weight_delta_l2).toFixed(4)),
      rewired_synapses: Math.round(clamp(payload.rewiredSynapses, 1, 999999, auto.rewired_synapses)),
      hebbian_consolidation: typeof payload.consolidation === 'string' && payload.consolidation.trim()
        ? payload.consolidation.trim()
        : auto.hebbian_consolidation,
      topology_mode: typeof payload.topologyMode === 'string' && payload.topologyMode.trim()
        ? payload.topologyMode.trim()
        : auto.topology_mode,
    }

    turnEpoch += 1
    completedCount += 1
    totalLatencyMs += entry.latencyMs
    totalRewiredSynapses += telemetry.rewired_synapses

    entry.status = 'completed'
    entry.turnEpoch = turnEpoch
    entry.response = responseText
    entry.reasoningTrace = reasoningTrace || null
    entry.telemetry = telemetry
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
    return { ok: true, request: publicRecord(entry), result: resultPayload }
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
    attachSse,
    dispose,
  }
}
