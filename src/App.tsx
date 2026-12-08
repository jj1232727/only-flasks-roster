import { useState } from 'react'
import { Breakdown } from './components/Breakdown'
import { Poll } from './components/Poll'
import { Admin } from './components/Admin'
import { apiConfigured } from './lib/api'
import { SEASON_NAME } from './lib/season'

type Tab = 'poll' | 'breakdown' | 'admin'

export default function App() {
  const officerMode = new URLSearchParams(window.location.search).get('officer') === '1'
  const [tab, setTab] = useState<Tab>(officerMode ? 'admin' : 'poll')
  return <main className={`mx-auto px-4 py-6 sm:px-6 ${officerMode ? 'max-w-[1680px]' : 'max-w-7xl'}`}>
    <header className="mb-7 flex items-center justify-center gap-4 sm:gap-6">
      <div className="logo-medallion">
        <img src={`${import.meta.env.BASE_URL}only-flasks-logo.png`} alt="" className="logo-medallion-art" />
      </div>
      <div className="text-left">
        <p className="rune text-[10px] font-bold text-season-300 sm:text-xs">Only Flasks</p>
        <h1 className="mt-1 text-2xl font-black leading-tight sm:text-4xl">{SEASON_NAME}</h1>
        <p className="mt-1 text-sm text-stone-300 sm:text-base">A new season. A fresh roster. Your next main.</p>
        <span className="mt-3 inline-flex rounded-full border border-violet-400/40 bg-violet-400/10 px-3 py-1 text-xs font-bold text-violet-200">Season 3 roster poll</span>
      </div>
    </header>
    {!apiConfigured && <div className="mb-5 rounded-xl border border-season-700 bg-season-950/30 p-4 text-season-100"><b>Preview mode:</b> add <code>VITE_APPS_SCRIPT_URL</code> to enable submissions and live roster data.</div>}
    <nav className="mb-5 flex flex-wrap gap-2">{([['poll', 'Submit Choices'], ['breakdown', 'Guild Breakdown'], ...(officerMode ? [['admin', 'Raid Leaders']] : [])] as [Tab, string][]).map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`rounded-lg border px-4 py-2 font-bold ${tab === id ? 'border-season-400 bg-season-500/15 text-season-200' : 'border-stone-700 text-stone-400'}`}>{label}</button>)}</nav>
    <div className={tab === 'poll' ? '' : 'hidden'}><Poll /></div>
    <div className={tab === 'breakdown' ? '' : 'hidden'}><Breakdown /></div>
    {officerMode && <div className={tab === 'admin' ? '' : 'hidden'}><Admin /></div>}
  </main>
}
