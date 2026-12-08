const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { randomUUID } = require('node:crypto')
const { harness } = require('./helpers/backend.cjs')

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
      return { ok: true, headers: { get: () => 'application/json' }, json: async () => respond(action, payload) }
    },
  })
  vm.runInContext(compiled, context)
  return { api: context.exports.rosterApi, calls }
}

const submission = {
  discord_name: 'Raider', character_name: 'Example', identity_token: 'browser-identity-token-with-enough-length',
  choice_1: { class_name: 'Mage', spec_name: 'Frost' },
  choice_2: { class_name: 'Mage', spec_name: 'Fire' },
  choice_3: { class_name: 'Mage', spec_name: 'Arcane' },
  splits_interest: 'Maybe', notes: 'Splits: Maybe\nLeadership: No\n90% attendance: Yes',
}

test('all splits answers save and return through the unchanged Apps Script', async () => {
  const h = harness()
  const { api, calls } = client(h.call)
  for (const answer of ['Yes', 'Maybe', 'No']) {
    await api.submit({ ...submission, discord_name: answer, splits_interest: answer, notes: `Splits: ${answer}\nLeadership: No` })
  }
  const players = await api.adminRoster('test-admin')
  assert.equal(players.length, 3)
  assert.deepEqual(players.map(player => player.notes.split('\n')[0]), ['Splits: Yes', 'Splits: Maybe', 'Splits: No'])
  const headers = h.activeSheet.rows[0]
  const extras = headers.indexOf('extra_days')
  assert.deepEqual(h.activeSheet.rows.slice(1).map(row => JSON.parse(row[extras])), [['Splits: Yes'], ['Splits: Maybe'], ['Splits: No']])
  assert.ok(calls.every(call => !('season_id' in call.payload) && !('splits_interest' in call.payload)))
  assert.ok(calls.every(call => call.action !== 'seasonInfo'))
  assert.equal(h.sheets.size, 1)
})

test('reusing Roster after an archive/reset starts empty and leaves the archive intact', async () => {
  const h = harness()
  const { api } = client(h.call)
  await api.submit(submission)
  const [oldPlayer] = await api.adminRoster('test-admin')
  await api.saveAssignment('test-admin', { ...oldPlayer, status: 'fill', assigned_rank: 2, officer_notes: 'Preserve this decision' })
  assert.equal((await api.breakdown()).length, 4)
  const before = structuredClone(h.activeSheet.rows)
  const archive = h.archiveAndClear()
  assert.deepEqual(archive.rows, before)
  // The unchanged service retains aggregates for 30 seconds after manual Sheet edits.
  h.advance(31_000)
  assert.deepEqual(await api.breakdown(), [])
  assert.deepEqual(await api.adminRoster('test-admin'), [])
  assert.deepEqual(h.activeSheet.rows, [before[0]])
  const saved = await api.submit({ ...submission, identity_token: 'new-season-browser-identity-token' })
  assert.equal(saved.updated, false)
  const [newPlayer] = await api.adminRoster('test-admin')
  assert.notEqual(newPlayer.id, oldPlayer.id)
  assert.equal(newPlayer.officer_notes, '')
  assert.equal(newPlayer.status, 'roster')
  assert.deepEqual(archive.rows, before)
})

test('same-browser updates and officer decisions still work with the original API', async () => {
  const { api } = client(harness().call)
  await api.submit(submission)
  const [player] = await api.adminRoster('test-admin')
  await api.saveAssignment('test-admin', { ...player, status: 'fill', assigned_rank: 2, officer_notes: 'Second choice' })
  assert.equal((await api.submit({ ...submission, splits_interest: 'No', notes: 'Splits: No' })).updated, true)
  const [updated] = await api.adminRoster('test-admin')
  assert.equal(updated.notes, 'Splits: No')
  assert.equal(updated.status, 'fill')
  assert.equal(updated.officer_notes, 'Second choice')
  assert.equal((await api.breakdown()).find(row => row.assignment_status === 'fill').spec_name, 'Fire')
  await assert.rejects(api.adminRoster('wrong'), /Invalid raid-leader secret/)
  await assert.rejects(api.submit({ ...submission, identity_token: 'different-browser-identity-token' }), /another browser/)
})
