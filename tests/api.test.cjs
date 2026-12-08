const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { randomUUID } = require('node:crypto')

function client(respond) {
  const calls = []
  const source = fs.readFileSync('src/lib/api.ts', 'utf8').replace('import.meta.env.VITE_APPS_SCRIPT_URL', "'https://example.com/exec'")
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const context = vm.createContext({
    exports: {}, require: () => ({ SEASON_ID: 'midnight-season-3' }),
    URL, URLSearchParams, AbortController, DOMException,
    window: { setTimeout, clearTimeout }, crypto: { randomUUID },
    fetch: async (_, options) => {
      const action = options.body.get('action')
      const payload = JSON.parse(options.body.get('payload'))
      calls.push({ action, payload })
      return { ok: true, headers: { get: () => 'application/json' }, json: async () => respond(action) }
    },
  })
  vm.runInContext(compiled, context)
  return { api: context.exports.rosterApi, calls }
}

test('new frontend never submits to the old backend', async () => {
  const { api, calls } = client(() => ({ ok: false, error: 'Unknown action.' }))
  await assert.rejects(api.submit({}), /has not opened/)
  assert.deepEqual(calls.map(call => call.action), ['seasonInfo'])
})

test('season check can retry after rollout and every request includes the season', async () => {
  let ready = false
  const { api, calls } = client(action => ready
    ? { ok: true, season_id: 'midnight-season-3', data: action === 'breakdown' ? [] : { updated: false } }
    : { ok: false, error: 'Unknown action.' })
  await assert.rejects(api.submit({}), /has not opened/)
  ready = true
  await api.submit({ splits_interest: 'Yes' })
  await api.breakdown()
  assert.deepEqual(calls.map(call => call.action), ['seasonInfo', 'seasonInfo', 'submit', 'breakdown'])
  assert.ok(calls.every(call => call.payload.season_id === 'midnight-season-3'))
})
