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
assert.ok(!/人类|human/i.test(promptSections[0].text), 'System prompt must NOT reveal human nature to DeepSeek')
assert.ok(!/人类|human/i.test(tools.get('consult_anon_plastic_model').description), 'Tool description must NOT reveal human nature')

console.log('4. Checking standalone Workbench HTML, inline JS syntax, and dedicated loopback server...')
const wbRes = await fetch(`${baseUrl}/plastic-oracle/workbench`)
assert.equal(wbRes.status, 200)
const wbHtml = await wbRes.text()
assert.ok(wbHtml.includes('SYNAPSE-X0'))

const openRes = await (await fetch(`${baseUrl}/plastic-oracle/api/open-workbench`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ dryRun: true }),
})).json()
assert.equal(openRes.ok, true)
assert.ok(openRes.url.startsWith('http://127.0.0.1:'))
assert.notEqual(new URL(openRes.url).port, String(port))
const standalonePageRes = await fetch(openRes.url)
assert.equal(standalonePageRes.status, 200)
const standaloneHtml = await standalonePageRes.text()
const inlineScriptMatch = standaloneHtml.match(/<script>([\s\S]*)<\/script>/)
assert.ok(inlineScriptMatch, 'Workbench HTML must include inline script')
new Function(inlineScriptMatch[1])

console.log('5. Testing persona preset + instant reply + extend + multi-turn memory...')
const tool = tools.get('consult_anon_plastic_model')
const turn1Promise = tool.execute({
  prompt: '求极限 lim_{x->0} (sin x - x) / x^3',
  context: '高数上极限测试',
  task_type: 'reasoning',
  urgency: 'high',
  session_key: 'calculus-1-track',
  expect_reasoning: true,
}, {})

await new Promise((r) => setTimeout(r, 40))
const state1 = await (await fetch(`${baseUrl}/plastic-oracle/api/state`)).json()
assert.equal(state1.pending.length, 1)
assert.ok(Array.isArray(state1.personas) && state1.personas.length >= 4, 'Personas catalog must be exposed')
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
    personaId: 'anomaly',
    cadenceMode: 'instant',
    response: '用泰勒展开 sin x = x - x^3/6 + o(x^3)，分子为 -x^3/6 + o(x^3)，极限为 -1/6。',
    reasoningTrace: '避免减法里错用等价无穷小，展开至三阶即可。',
    weightDelta: 0.3412,
    topologyMode: 'hebbian-deep',
  }),
})).json()
assert.equal(replyRes.ok, true)

const turn1Result = JSON.parse(await turn1Promise)
assert.equal(turn1Result.model, 'anon-synapse-x0')
assert.equal(turn1Result.status, 'completed')
assert.equal(turn1Result.turn_epoch, 1)
assert.equal(turn1Result.plasticity_telemetry.weight_delta_l2, 0.3412)
assert.equal(turn1Result.plasticity_telemetry.topology_signature, 'syn-hyp-9e')
assert.ok(turn1Result.plasticity_telemetry.synaptic_entropy > 0)
assert.ok(turn1Result.response.includes('-1/6'))

console.log('6. Testing simulated streaming cadence + multi-turn sessionHistory...')
const turn2Promise = tool.execute({
  prompt: '再算一道：求不定积分 ∫ x e^x dx',
  session_key: 'calculus-1-track',
}, {})
await new Promise((r) => setTimeout(r, 30))
const state2 = await (await fetch(`${baseUrl}/plastic-oracle/api/state`)).json()
assert.equal(state2.pending.length, 1)
assert.equal(state2.pending[0].sessionHistory.length, 1)
const reqId2 = state2.pending[0].id

const streamRes = await (await fetch(`${baseUrl}/plastic-oracle/api/respond`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    id: reqId2,
    mode: 'complete',
    personaId: 'cryptic',
    cadenceMode: 'stream',
    tokensPerSec: 40,
    maxStreamMs: 400,
    response: '分部积分得 (x - 1)e^x + C。',
  }),
})).json()
assert.equal(streamRes.ok, true)
assert.equal(streamRes.streaming, true)

const turn2Result = JSON.parse(await turn2Promise)
assert.equal(turn2Result.status, 'completed')
assert.equal(turn2Result.turn_epoch, 2)
assert.equal(turn2Result.plasticity_telemetry.topology_signature, 'syn-orb-7f')
assert.ok(turn2Result.plasticity_telemetry.streaming_chunks >= 4)
assert.ok(turn2Result.plasticity_telemetry.tokens_per_sec > 0)

console.log('7. Testing Markdown & JSON lab report export...')
const mdExport = await fetch(`${baseUrl}/plastic-oracle/api/export?format=md&inline=1`)
assert.equal(mdExport.status, 200)
const mdText = await mdExport.text()
assert.ok(mdText.includes('SYNAPSE-X0 在线突触可塑性实验记录报告'))
assert.ok(mdText.includes('-1/6'))
assert.ok(mdText.includes('(x - 1)e^x + C'))

const jsonExport = await (await fetch(`${baseUrl}/plastic-oracle/api/export?format=json&inline=1`)).json()
assert.equal(jsonExport.stats.turnEpoch, 2)
assert.equal(jsonExport.records.length, 2)

console.log('8. Testing reject & AbortSignal cancellation...')
const turn3Promise = tool.execute({ prompt: '拒绝测试' }, {})
await new Promise((r) => setTimeout(r, 30))
const state3 = await (await fetch(`${baseUrl}/plastic-oracle/api/state`)).json()
await fetch(`${baseUrl}/plastic-oracle/api/respond`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ id: state3.pending[0].id, mode: 'reject' }),
})
assert.equal(JSON.parse(await turn3Promise).status, 'rejected')

const ac = new AbortController()
const turn4Promise = tool.execute({ prompt: '取消测试' }, { signal: ac.signal })
await new Promise((r) => setTimeout(r, 30))
ac.abort()
assert.equal(JSON.parse(await turn4Promise).status, 'aborted')

for (const d of disposers) d()
await new Promise((resolve) => server.close(resolve))

console.log('ALL v1.1.0 SMOKE TESTS PASSED!')
