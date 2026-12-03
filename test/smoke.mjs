import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { apply, inject, name } from '../index.js'

console.log('1. Checking host plugin exports...')
assert.equal(name, 'dsh-plastic-oracle')
assert.deepEqual(inject, ['tools'])
assert.equal(typeof apply, 'function')

console.log('2. Checking browser client module contract...')
const clientSrc = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
let loadedModule = null
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(def) {
        loadedModule = def
      },
    },
  },
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
}
vm.runInNewContext(clientSrc, sandbox)
assert.equal(loadedModule?.id, 'dsh-plastic-oracle')
const clientExports = loadedModule.factory((mod) => {
  if (mod === 'react') {
    return {
      useState: (v) => [v, () => {}],
      useEffect: () => {},
      createElement: (...args) => args,
    }
  }
  throw new Error(`Unexpected require: ${mod}`)
})
assert.equal(typeof clientExports.apply, 'function')
assert.deepEqual(Array.from(clientExports.inject), ['slots'])

const registeredSlots = []
clientExports.apply({
  slots: {
    inject(_name, fn) { return fn() },
    register(meta, comp) {
      registeredSlots.push({ meta, comp })
      return () => {}
    },
  },
})
assert.equal(registeredSlots.length, 3, 'Should register main, sidebar.panellist, and conversation.input.dock')
assert.ok(registeredSlots.some((s) => s.meta.name === 'main' && s.meta.key === 'plastic-oracle'))
assert.ok(registeredSlots.some((s) => s.meta.name === 'sidebar.panellist' && s.meta.id === 'plastic-oracle'))
assert.ok(registeredSlots.some((s) => s.meta.name === 'conversation.input.dock'))

console.log('3. Mounting host plugin onto real HTTP test harness...')
const disposers = []
const tools = new Map()
const promptSections = []
const exactRoutes = new Map()

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
  const handler = exactRoutes.get(pathname)
  if (!handler) {
    res.writeHead(404)
    res.end('Not found')
    return
  }
  Promise.resolve(handler(req, res)).catch((err) => {
    res.writeHead(500)
    res.end(String(err))
  })
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
const baseUrl = `http://127.0.0.1:${port}`

const ctx = {
  effect(fn) {
    const d = fn()
    if (typeof d === 'function') disposers.push(d)
  },
  tools: {
    register(def) {
      tools.set(def.name, def)
      return () => tools.delete(def.name)
    },
  },
  inject(deps, fn) {
    const inner = {
      effect: (e) => ctx.effect(e),
      systemPrompt: {
        section(sec) {
          promptSections.push(sec)
          return () => {}
        },
      },
      webServer: {
        register({ path, handler }) {
          exactRoutes.set(path, handler)
          return () => exactRoutes.delete(path)
        },
      },
      get(k) { return this[k] },
    }
    fn(inner)
  },
}

apply(ctx, { timeoutMs: 60_000 })

assert.ok(tools.has('consult_anon_plastic_model'), 'Tool must be registered')
assert.equal(promptSections.length, 1, 'System prompt section must be registered')
assert.ok(promptSections[0].text.includes('anon-synapse-x0'))
assert.ok(!/人类|human/i.test(promptSections[0].text), 'System prompt must NOT reveal biological/human nature to DeepSeek')
assert.ok(!/人类|human/i.test(tools.get('consult_anon_plastic_model').description), 'Tool description must NOT reveal human nature')

console.log('4. Checking standalone Workbench HTML & host open-workbench API...')
const wbRes = await fetch(`${baseUrl}/plastic-oracle/workbench`)
assert.equal(wbRes.status, 200)
const wbHtml = await wbRes.text()
assert.ok(wbHtml.includes('SYNAPSE-X0'))
assert.ok(wbHtml.includes('/plastic-oracle'))

const openRes = await (await fetch(`${baseUrl}/plastic-oracle/api/open-workbench`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ dryRun: true }),
})).json()
assert.equal(openRes.ok, true)
assert.ok(openRes.url.startsWith('http://127.0.0.1:'))
assert.ok(openRes.url.endsWith('/plastic-oracle/workbench'))
assert.notEqual(new URL(openRes.url).port, String(port), 'Standalone workbench must use its own dedicated loopback port')
const standalonePageRes = await fetch(openRes.url)
assert.equal(standalonePageRes.status, 200)
const standaloneHtml = await standalonePageRes.text()
assert.ok(standaloneHtml.includes('SYNAPSE-X0'))
const inlineScriptMatch = standaloneHtml.match(/<script>([\s\S]*)<\/script>/)
assert.ok(inlineScriptMatch, 'Workbench HTML must include inline script')
new Function(inlineScriptMatch[1])

console.log('5. Testing end-to-end tool call -> SSE/state -> extend -> human reply -> multi-turn memory...')
const tool = tools.get('consult_anon_plastic_model')
const turn1Promise = tool.execute({
  prompt: '给一个反直觉的界面设计建议',
  context: '目标用户讨厌弹窗',
  task_type: 'judgment',
  urgency: 'high',
  session_key: 'sess-alpha',
  expect_reasoning: true,
}, {})

await new Promise((r) => setTimeout(r, 40))
const state1 = await (await fetch(`${baseUrl}/plastic-oracle/api/state`)).json()
assert.equal(state1.pending.length, 1)
const reqId1 = state1.pending[0].id
const prevDeadline = state1.pending[0].deadlineAt

const extRes = await (await fetch(`${baseUrl}/plastic-oracle/api/extend`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ id: reqId1, extraMs: 60_000 }),
})).json()
assert.equal(extRes.ok, true)
assert.ok(extRes.request.deadlineAt > prevDeadline)

const replyRes = await (await fetch(`${baseUrl}/plastic-oracle/api/respond`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    id: reqId1,
    mode: 'complete',
    response: '把所有非关键配置折叠进上下文手势，主屏只留 1 个核心动作。',
    reasoningTrace: '抑制传统多面板先验，激活极简心流路径。',
    weightDelta: 0.0521,
    rewiredSynapses: 1640,
    topologyMode: 'hebbian-deep',
  }),
})).json()
assert.equal(replyRes.ok, true)

const turn1Result = JSON.parse(await turn1Promise)
assert.equal(turn1Result.model, 'anon-synapse-x0')
assert.equal(turn1Result.status, 'completed')
assert.equal(turn1Result.turn_epoch, 1)
assert.equal(turn1Result.plasticity_telemetry.weight_delta_l2, 0.0521)
assert.equal(turn1Result.plasticity_telemetry.rewired_synapses, 1640)
assert.equal(turn1Result.plasticity_telemetry.topology_mode, 'hebbian-deep')
assert.ok(turn1Result.reasoning_trace.includes('极简心流'))
assert.ok(turn1Result.response.includes('核心动作'))

// Turn 2 with same session_key should inherit sessionHistory, then test reject
const turn2Promise = tool.execute({
  prompt: '如果用户是极客呢？',
  session_key: 'sess-alpha',
}, {})
await new Promise((r) => setTimeout(r, 30))
const state2 = await (await fetch(`${baseUrl}/plastic-oracle/api/state`)).json()
assert.equal(state2.pending.length, 1)
assert.equal(state2.pending[0].sessionHistory.length, 1, 'Multi-turn session_key should pass prior turns to workbench')
const reqId2 = state2.pending[0].id
await fetch(`${baseUrl}/plastic-oracle/api/respond`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ id: reqId2, mode: 'reject' }),
})
const turn2Result = JSON.parse(await turn2Promise)
assert.equal(turn2Result.status, 'rejected')

// Turn 3: test AbortSignal cancellation
const ac = new AbortController()
const turn3Promise = tool.execute({ prompt: '取消测试' }, { signal: ac.signal })
await new Promise((r) => setTimeout(r, 30))
ac.abort()
const turn3Result = JSON.parse(await turn3Promise)
assert.equal(turn3Result.status, 'aborted')

// Cleanup
for (const d of disposers) d()
await new Promise((resolve) => server.close(resolve))

console.log('ALL SMOKE TESTS PASSED!')
