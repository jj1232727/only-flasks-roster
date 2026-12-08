const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

function loadComponent(entry, stored = {}) {
  const modules = new Map()
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename)
    const source = fs.readFileSync(filename, 'utf8').replace('import.meta.env.VITE_APPS_SCRIPT_URL', 'undefined')
    const compiled = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText
    const exports = {}
    modules.set(filename, exports)
    vm.runInNewContext(compiled, {
      exports,
      localStorage: { getItem: key => stored[key] ?? null },
      require: name => {
        if (!name.startsWith('.')) return require(name)
        const base = path.resolve(path.dirname(filename), name)
        const resolved = ['.ts', '.tsx'].map(ext => base + ext).find(file => fs.existsSync(file))
        return load(resolved)
      },
    })
    return exports
  }
  return load(path.resolve(entry))
}

test('form renders only splits options in place of the old extra-day poll', () => {
  const { Poll } = loadComponent('src/components/Poll.tsx')
  const html = renderToStaticMarkup(React.createElement(Poll))
  assert.match(html, /Are you interested in splits\?/)
  assert.equal((html.match(/name="splits-interest"/g) || []).length, 3)
  assert.doesNotMatch(html, /early prog|Alt run|Sales|extra-day/i)
  assert.match(html, /Midnight Season 3/)
})

test('returning visitors never see the previous season browser cache', () => {
  const cached = JSON.stringify({ rows: [{ class_name: 'Mage', spec_name: 'Frost', rank: 1, choice_count: 98765 }] })
  const { Breakdown } = loadComponent('src/components/Breakdown.tsx', { 'only-flasks-breakdown-cache': cached })
  const html = renderToStaticMarkup(React.createElement(Breakdown))
  assert.doesNotMatch(html, /98765/)
  const current = loadComponent('src/components/Breakdown.tsx', { 'only-flasks-breakdown-cache-midnight-season-3': cached })
  assert.match(renderToStaticMarkup(React.createElement(current.Breakdown)), /98765/)
})
