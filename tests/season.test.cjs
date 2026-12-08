const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { createHash, randomUUID } = require('node:crypto')

const source = fs.readFileSync('google-apps-script/Code.gs', 'utf8')
const SEASON = 'midnight-season-3'

class Sheet {
  constructor(rows = []) { this.rows = structuredClone(rows) }
  getLastRow() { return this.rows.length }
  getLastColumn() { return Math.max(0, ...this.rows.map(row => row.length)) }
  appendRow(row) { this.rows.push(Array.from(row)) }
  setFrozenRows() {}
  setTabColor() {}
  getRange(row, col, height = 1, width = 1) {
    const range = {
      getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => this.rows[row - 1 + r]?.[col - 1 + c] ?? '')),
      setValues: values => values.forEach((cells, r) => cells.forEach((value, c) => {
        this.rows[row - 1 + r] ??= []
        this.rows[row - 1 + r][col - 1 + c] = value
      })),
      setValue: value => range.setValues([[value]]),
      setBackground: () => range,
      setFontColor: () => range,
      setFontWeight: () => range,
    }
    return range
  }
}

function harness() {
  const oldSheet = new Sheet([['legacy responses'], ['keep this player']])
  const sheets = new Map([['Roster', oldSheet]])
  const cache = new Map([['breakdown', '[{"old_season":true}]']])
  const properties = new Map([['SHEET_ID', 'test-sheet'], ['ADMIN_SECRET', 'test-admin'], ['EDIT_SALT', 'test-salt']])
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => properties.get(name) }) },
    SpreadsheetApp: { openById: () => ({
      getSheetByName: name => sheets.get(name),
      insertSheet: name => { const sheet = new Sheet(); sheets.set(name, sheet); return sheet },
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key), put: (key, value) => cache.set(key, value), remove: key => cache.delete(key) }) },
    Utilities: { getUuid: randomUUID, DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (_, value) => Array.from(createHash('sha256').update(value).digest()) },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: text => ({ setMimeType: () => text }) },
  })
  vm.runInContext(source, context)
  return {
    context, sheets, oldSheet,
    call: (action, payload = {}, season = SEASON) => JSON.parse(context.doPost({ parameter: { action, payload: JSON.stringify({ ...payload, season_id: season }) } })),
  }
}

const submission = {
  discord_name: 'Raider', character_name: 'Example', identity_token: 'browser-identity-token-with-enough-length',
  choice_1: { class_name: 'Mage', spec_name: 'Frost' },
  choice_2: { class_name: 'Mage', spec_name: 'Fire' },
  choice_3: { class_name: 'Mage', spec_name: 'Arcane' },
  splits_interest: 'Maybe', notes: 'Splits: Maybe',
}

test('opening Season 3 starts empty, ignores the old cache, and preserves the old tab', () => {
  const h = harness()
  const oldRows = structuredClone(h.oldSheet.rows)
  h.context.startMidnightSeason3()
  assert.deepEqual(h.call('breakdown').data, [])
  assert.deepEqual(h.call('adminRoster', { admin_secret: 'test-admin' }).data, [])
  assert.equal(h.sheets.get('Midnight Season 3').getLastRow(), 1)
  assert.deepEqual(h.oldSheet.rows, oldRows)
})

test('submissions, updates, and assignments use only Season 3; setup can be rerun safely', () => {
  const h = harness()
  const oldRows = structuredClone(h.oldSheet.rows)
  h.context.startMidnightSeason3()
  assert.equal(h.call('submit', submission).data.updated, false)
  let roster = h.call('adminRoster', { admin_secret: 'test-admin' }).data
  assert.equal(roster[0].splits_interest, 'Maybe')
  assert.equal(h.call('saveAssignment', { admin_secret: 'test-admin', id: roster[0].id, status: 'fill', assigned_rank: 2, officer_notes: 'Second choice' }).ok, true)
  assert.equal(h.call('submit', { ...submission, splits_interest: 'Yes' }).data.updated, true)
  h.context.startMidnightSeason3()
  roster = h.call('adminRoster', { admin_secret: 'test-admin' }).data
  assert.equal(roster.length, 1)
  assert.equal(roster[0].splits_interest, 'Yes')
  assert.equal(roster[0].status, 'fill')
  assert.equal(roster[0].officer_notes, 'Second choice')
  const counts = h.call('breakdown').data
  assert.equal(counts.filter(row => row.rank === 1)[0].choice_count, 1)
  assert.equal(counts.find(row => row.assignment_status === 'fill').spec_name, 'Fire')
  assert.deepEqual(h.oldSheet.rows, oldRows)
})

test('stale clients and invalid splits cannot write; admin access remains protected', () => {
  const h = harness()
  h.context.startMidnightSeason3()
  for (const season of [undefined, 'previous-season']) {
    const result = JSON.parse(h.context.doPost({ parameter: { action: 'submit', payload: JSON.stringify({ ...submission, season_id: season }) } }))
    assert.equal(result.ok, false)
  }
  for (const splits_interest of ['', undefined, 'Early push']) assert.equal(h.call('submit', { ...submission, splits_interest }).ok, false)
  assert.equal(h.call('adminRoster', { admin_secret: 'wrong' }).ok, false)
  assert.equal(h.sheets.get('Midnight Season 3').getLastRow(), 1)
  h.call('submit', submission)
  assert.equal(h.call('submit', { ...submission, identity_token: 'another-browser-identity-token' }).ok, false)
})

test('an unopened season and unexpected headers fail without altering data', () => {
  const h = harness()
  assert.equal(h.call('seasonInfo').ok, false)
  assert.equal(h.sheets.size, 1)
  const conflictingSheet = new Sheet([['unrelated data'], ['preserve me']])
  h.sheets.set('Midnight Season 3', conflictingSheet)
  assert.throws(() => h.context.startMidnightSeason3(), /unexpected columns/)
  assert.deepEqual(conflictingSheet.rows, [['unrelated data'], ['preserve me']])
})
