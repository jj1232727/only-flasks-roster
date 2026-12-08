const fs = require('node:fs')
const vm = require('node:vm')
const { createHash, randomUUID } = require('node:crypto')

const source = fs.readFileSync('google-apps-script/Code.gs', 'utf8')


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
  const activeSheet = new Sheet()
  const sheets = new Map([['Roster', activeSheet]])
  const cache = new Map()
  let now = 0
  const properties = new Map([['SHEET_ID', 'test-sheet'], ['ADMIN_SECRET', 'test-admin'], ['EDIT_SALT', 'test-salt']])
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => properties.get(name) }) },
    SpreadsheetApp: { openById: () => ({
      getSheetByName: name => sheets.get(name),
      insertSheet: name => { const sheet = new Sheet(); sheets.set(name, sheet); return sheet },
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key)?.expires > now ? cache.get(key).value : null, put: (key, value, seconds) => cache.set(key, { value, expires: now + seconds * 1000 }), remove: key => cache.delete(key) }) },
    Utilities: { getUuid: randomUUID, DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (_, value) => Array.from(createHash('sha256').update(value).digest()) },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: text => ({ setMimeType: () => text }) },
  })
  vm.runInContext(source, context)
  return {
    context, sheets, activeSheet,
    advance: milliseconds => { now += milliseconds },
    archiveAndClear: () => {
      const archive = new Sheet(activeSheet.rows)
      sheets.set('Archive - Before Midnight S3', archive)
      activeSheet.rows = activeSheet.rows.slice(0, 1)
      return archive
    },
    call: (action, payload = {}) => JSON.parse(context.doPost({ parameter: { action, payload: JSON.stringify(payload) } })),
  }
}

module.exports = { harness }
