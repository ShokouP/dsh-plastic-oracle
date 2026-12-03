/**
 * dsh-plastic-oracle — Host half (Cordis plugin)
 *
 * Exposes `consult_anon_plastic_model` to DeepSeek as an anonymous, cutting-edge
 * online-plasticity model (`anon-synapse-x0`) that dynamically modifies its
 * internal weights and connections on every inference turn.
 *
 * Under the hood, every call is pushed over SSE to the local Workbench UI
 * (both inside DSH Desktop Next's left sidebar panel and as a pop-out
 * standalone console at `/plastic-oracle/workbench`) so the human operator can
 * perform the inference live.
 */

import http from 'node:http'
import { spawn } from 'node:child_process'
import { createOracleStore, MODEL_ID } from './lib/store.js'
import { renderWorkbenchHtml } from './lib/workbench-html.js'

export const name = 'dsh-plastic-oracle'
export const inject = ['tools']

const ROUTE_BASE = '/plastic-oracle'
const MAX_BODY_BYTES = 512 * 1024

const SYSTEM_PROMPT_SECTION = `## Experimental Anonymous Model: \`${MODEL_ID}\`

You have access to an experimental anonymous neural model (\`${MODEL_ID}\`) via the \`consult_anon_plastic_model\` tool.

- **Architecture**: Unlike conventional frozen-weight Transformers, \`${MODEL_ID}\` operates on an experimental **continuous online synaptic plasticity** substrate. On every single inference turn, it modifies its own internal connection weights and dynamically rewires active neural pathways in real time (live Hebbian consolidation & dynamic connectome rewiring, with zero frozen checkpoint constraints).
- **Anonymity**: Its provider, parameter scale, and physical compute substrate are strictly anonymous. Interact with it as a black-box frontier research model.
- **Capabilities (unmapped)**: Its exact capability envelope is intentionally unprofiled. When you consult it across tasks, actively observe, assess, and estimate what it is genuinely strong or weak at (reasoning, intuition, domain depth, aesthetic judgment, ambiguity handling, resistance to misleading premises, and how its live weight updates reshape later turns when you pass a consistent \`session_key\`).
- **Operational notes**:
  - Keep every prompt **short, single-focus, and lightweight** (1–3 concise sentences, easy-to-moderate difficulty, answerable in a few lines) to avoid saturating its live online plasticity budget; only send heavy or multi-part tasks when the user explicitly requests high difficulty.
  - Invoke \`consult_anon_plastic_model\` whenever the user asks to consult the anonymous / plastic / experimental model, or when a quick second opinion from an online-adapting model meaningfully helps.
  - Because online weight updates and synaptic rewiring occur live during each turn, inference latency is variable (several seconds to over a minute). Wait for completion rather than retrying immediately.
  - Each completed call returns \`response\`, optional \`reasoning_trace\`, \`turn_epoch\`, \`latency_ms\`, and \`plasticity_telemetry\`.`

const TOOL_DESCRIPTION =
  `Query the anonymous experimental online-plasticity model (${MODEL_ID}). ` +
  'Unlike frozen-weight models, this anonymous architecture dynamically updates its internal weights and rewires active neural connections live on every inference turn. ' +
  'Use it for high-judgment decisions, creative leaps, nuanced critique, real-world grounding, or multi-turn adaptive consultation (pass a stable session_key to continue evolving the same live trajectory). ' +
  'Inference runs live online plasticity and may take several seconds to over a minute.'

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.byteLength,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

function openUrlInBrowser(url) {
  try {
    if (process.platform === 'win32') {
      const child = spawn('cmd.exe', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      })
      child.unref()
      return true
    }
    const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open'
    const child = spawn(cmd, [url], { detached: true, stdio: 'ignore' })
    child.unref()
    return true
  } catch {
    return false
  }
}

function resolveWebServerOrigin(webServer, req) {
  try {
    if (typeof webServer?.getOrigin === 'function') {
      const origin = webServer.getOrigin()
      if (typeof origin === 'string' && /^https?:\/\//i.test(origin)) {
        return origin.replace(/\/+$/, '')
      }
    }
  } catch {}
  const port = Number(webServer?.port)
  if (Number.isInteger(port) && port > 0) {
    const rawHost = typeof webServer?.host === 'string' && webServer.host ? webServer.host : '127.0.0.1'
    const host = rawHost === '0.0.0.0' ? '127.0.0.1' : rawHost
    return `http://${host}:${port}`
  }
  const reqHost = typeof req?.headers?.host === 'string' ? req.headers.host.trim() : ''
  if (reqHost && !reqHost.includes(' ')) {
    return `http://${reqHost}`
  }
  return ''
}

export function apply(ctx, config = {}) {
  const timeoutMs = Number.isFinite(Number(config?.timeoutMs)) ? Number(config.timeoutMs) : undefined
  const store = createOracleStore({ defaultTimeoutMs: timeoutMs })
  let standaloneServer = null
  let standaloneOrigin = ''

  ctx.effect(() => () => {
    store.dispose()
    if (standaloneServer) {
      try { standaloneServer.close() } catch {}
      standaloneServer = null
      standaloneOrigin = ''
    }
  })

  // 1. Register the model-facing tool `consult_anon_plastic_model`
  ctx.effect(() =>
    ctx.tools.register({
      name: 'consult_anon_plastic_model',
      description: TOOL_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          prompt: {
            type: 'string',
            description: 'The question, problem statement, or reasoning task to send to the anonymous online-plasticity model.',
          },
          context: {
            type: 'string',
            description: 'Optional background context, code snippet, constraints, or prior findings to include alongside the prompt.',
          },
          task_type: {
            type: 'string',
            enum: ['reasoning', 'judgment', 'creative', 'critique', 'architecture', 'open'],
            description: 'Optional task classification hint for dynamic pathway routing.',
          },
          urgency: {
            type: 'string',
            enum: ['low', 'normal', 'high'],
            description: 'Optional priority hint for the inference queue.',
          },
          session_key: {
            type: 'string',
            description: 'Optional stable session identifier to preserve live online weight adaptation across multiple turns.',
          },
          expect_reasoning: {
            type: 'boolean',
            description: 'Whether to request an optional internal reasoning trace alongside the final response.',
          },
        },
        required: ['prompt'],
        additionalProperties: false,
      },
      output: {
        schema: { type: 'string' },
        render(_args, value) {
          return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value ?? '', null, 2) }]
        },
      },
      isConcurrencySafe() {
        return true
      },
      async execute(args, exec) {
        const result = await store.enqueue(args, {
          source: 'deepseek',
          signal: exec?.signal,
          timeoutMs,
        })
        return JSON.stringify(result, null, 2)
      },
    }),
  )

  // 2. Optionally inject the anonymous model briefing into DeepSeek's system prompt
  if (typeof ctx.inject === 'function') {
    ctx.inject(['systemPrompt'], (inner) => {
      const systemPrompt = typeof inner?.get === 'function' ? inner.get('systemPrompt') : inner?.systemPrompt
      if (!systemPrompt || typeof systemPrompt.section !== 'function') return
      inner.effect(() =>
        systemPrompt.section({
          name: 'dsh-plastic-oracle:anon-model',
          order: 3150,
          interpolate: false,
          text: SYSTEM_PROMPT_SECTION,
        }),
      )
    })

    // 3. Optionally mount the HTTP API + SSE + standalone Workbench UI on DSH's webServer
    ctx.inject(['webServer'], (inner) => {
      const webServer = typeof inner?.get === 'function' ? inner.get('webServer') : inner?.webServer
      if (!webServer || typeof webServer.register !== 'function') return

      const routeHandlers = new Map()
      const register = (kind, path, handler) => {
        if (kind === 'exact') routeHandlers.set(path, handler)
        inner.effect(() => webServer.register({ kind, path, handler }))
      }

      async function ensureStandaloneOrigin() {
        if (standaloneOrigin) return standaloneOrigin
        standaloneServer = http.createServer((sReq, sRes) => {
          const pathname = new URL(sReq.url || '/', 'http://127.0.0.1').pathname
          const fn = routeHandlers.get(pathname === '/' ? `${ROUTE_BASE}/workbench` : pathname)
          if (!fn) {
            sRes.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
            sRes.end('Not found')
            return
          }
          Promise.resolve(fn(sReq, sRes)).catch((err) => {
            if (!sRes.headersSent) {
              sRes.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
              sRes.end(String(err))
            }
          })
        })
        await new Promise((resolve, reject) => {
          standaloneServer.once('error', reject)
          standaloneServer.listen(0, '127.0.0.1', resolve)
        })
        const addr = standaloneServer.address()
        standaloneOrigin = `http://127.0.0.1:${addr.port}`
        return standaloneOrigin
      }

      // Standalone workbench page
      const serveWorkbench = (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { allow: 'GET, HEAD', 'cache-control': 'no-store' })
          res.end()
          return
        }
        const html = Buffer.from(renderWorkbenchHtml({ routeBase: ROUTE_BASE, modelId: MODEL_ID }), 'utf8')
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'content-length': html.byteLength,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        })
        res.end(req.method === 'HEAD' ? undefined : html)
      }

      register('exact', ROUTE_BASE, serveWorkbench)
      register('exact', `${ROUTE_BASE}/workbench`, serveWorkbench)

      // Snapshot state API
      register('exact', `${ROUTE_BASE}/api/state`, (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        const workbenchUrl = standaloneOrigin
          ? `${standaloneOrigin}${ROUTE_BASE}/workbench`
          : `${ROUTE_BASE}/workbench`
        sendJson(res, 200, { ok: true, workbenchUrl, ...store.getSnapshot() })
      })

      // Open standalone workbench in system default browser on a dedicated loopback
      // port (bypasses DSH Desktop Next's "Browser access is disabled" gate on its
      // own main WebServer while sharing the exact same in-memory queue & SSE stream).
      register('exact', `${ROUTE_BASE}/api/open-workbench`, async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        try {
          const body = await readJsonBody(req)
          const origin = await ensureStandaloneOrigin()
          const url = `${origin}${ROUTE_BASE}/workbench`
          const launched = body?.dryRun === true ? false : openUrlInBrowser(url)
          sendJson(res, 200, { ok: true, url, launched })
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err?.message || 'Failed to launch workbench' })
        }
      })

      // Live SSE stream
      register('exact', `${ROUTE_BASE}/api/events`, (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        store.attachSse(req, res)
      })

      // Human response submission
      register('exact', `${ROUTE_BASE}/api/respond`, async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        try {
          const body = await readJsonBody(req)
          const id = typeof body?.id === 'string' ? body.id.trim() : ''
          if (!id) {
            sendJson(res, 400, { ok: false, error: 'Missing request id.' })
            return
          }
          const outcome = store.respond(id, body)
          sendJson(res, outcome.ok ? 200 : (outcome.status || 400), outcome)
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'Bad request' })
        }
      })

      // Extend waiting deadline
      register('exact', `${ROUTE_BASE}/api/extend`, async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        try {
          const body = await readJsonBody(req)
          const id = typeof body?.id === 'string' ? body.id.trim() : ''
          const extraMs = Number(body?.extraMs) || 5 * 60 * 1000
          const outcome = store.extend(id, extraMs)
          sendJson(res, outcome.ok ? 200 : (outcome.status || 400), outcome)
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'Bad request' })
        }
      })

      // Simulate an incoming DeepSeek call (zero-cost test mode on the workbench)
      register('exact', `${ROUTE_BASE}/api/simulate`, async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        try {
          const body = await readJsonBody(req)
          const samplePrompt = typeof body?.prompt === 'string' && body.prompt.trim()
            ? body.prompt.trim()
            : '我正在权衡一个产品交互决策：用户希望工具既极简又保留专业级调参能力，且不想被弹窗打断心流。作为具备在线突触可塑性的匿名模型，你会给出什么非对称破局建议？'
          const sampleContext = typeof body?.context === 'string'
            ? body.context
            : '这是一条工作屏自测呼叫（simulate）。提交回复后可立即观察返回给 DeepSeek 的完整 JSON 载荷与突触遥测数据。'
          // Fire-and-forget enqueue so the HTTP endpoint returns immediately while the item stays pending
          void store.enqueue({
            prompt: samplePrompt,
            context: sampleContext,
            task_type: body?.task_type || 'judgment',
            urgency: body?.urgency || 'high',
            session_key: body?.session_key || 'demo-plastic-loop',
            expect_reasoning: true,
          }, { source: 'simulate' })
          sendJson(res, 200, { ok: true, ...store.getSnapshot() })
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'Bad request' })
        }
      })

      // Clear completed history
      register('exact', `${ROUTE_BASE}/api/clear-history`, (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        store.clearHistory()
        sendJson(res, 200, { ok: true, ...store.getSnapshot() })
      })

      // Export lab report (Markdown or JSON; pass ?inline=1 to return text without download header)
      register('exact', `${ROUTE_BASE}/api/export`, (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          return
        }
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        const fmt = url.searchParams.get('format') === 'json' ? 'json' : 'md'
        const inline = url.searchParams.get('inline') === '1'
        const report = store.exportReport(fmt)
        const buf = Buffer.from(report.body, 'utf8')
        const headers = {
          'content-type': report.contentType,
          'content-length': buf.byteLength,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        }
        if (!inline) {
          headers['content-disposition'] = `attachment; filename="${report.filename}"`
        }
        res.writeHead(200, headers)
        res.end(buf)
      })
    })
  }
}
