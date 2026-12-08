import { useState } from 'react'
import { ChoicePicker } from './ChoicePicker'
import { choiceLabel, EMPTY_SUBMISSION, type Submission } from '../lib/gameData'
import { apiConfigured, rosterApi } from '../lib/api'
import { SEASON_ID, SEASON_NAME, SPLITS_OPTIONS, type SplitsInterest } from '../lib/season'

function browserIdentity() {
  const key = `only-flasks-roster-identity-${SEASON_ID}`
  let token = localStorage.getItem(key)
  if (!token) {
    token = crypto.randomUUID()
    localStorage.setItem(key, token)
  }
  return token
}

const LEADERSHIP_OPTIONS = ['Strategy prep', 'Calls & assignments', 'Log review', 'Recruitment', 'Roster & admin']
const GUILD_GOALS = ['RWF', 'Hall of Fame', 'Top 500 (US)', 'CE minimum', 'Do our best']

export function Poll() {
  const [form, setForm] = useState<Submission>(EMPTY_SUBMISSION)
  const [discordName, setDiscordName] = useState('')
  const [splitsInterest, setSplitsInterest] = useState<SplitsInterest | ''>('')
  const [leadership, setLeadership] = useState(false)
  const [leadershipAreas, setLeadershipAreas] = useState<string[]>([])
  const [leadershipOther, setLeadershipOther] = useState('')
  const [attendance, setAttendance] = useState(false)
  const [guildGoal, setGuildGoal] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const toggle = (value: string, values: string[], update: (next: string[]) => void) =>
    update(values.includes(value) ? values.filter(item => item !== value) : [...values, value])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    const labels = [form.choice_1, form.choice_2, form.choice_3].map(choice => choiceLabel(choice))
    if (labels.some(label => !label) || new Set(labels).size !== 3) return setMessage('Choose three different class/spec combinations.')
    if (!splitsInterest) return setMessage('Choose whether you are interested in splits.')
    const notes = [
      `Splits: ${splitsInterest}`,
      `Leadership: ${leadership ? ([...leadershipAreas, leadershipOther.trim() ? `Other — ${leadershipOther.trim()}` : ''].filter(Boolean).join(', ') || 'Interested') : 'No'}`,
      `90% attendance: ${attendance ? 'Yes' : 'No'}`,
      `Guild goal: ${guildGoal || 'No preference'}`,
      form.notes.trim() ? `Additional comments: ${form.notes.trim()}` : '',
    ].filter(Boolean).join('\n')

    setSaving(true)
    setMessage('')
    try {
      await rosterApi.submit({
        ...form,
        notes,
        discord_name: discordName.trim(),
        identity_token: browserIdentity(),
        splits_interest: splitsInterest,
        leadership_areas: leadership ? [...leadershipAreas, ...(leadershipOther.trim() ? [`Other — ${leadershipOther.trim()}`] : [])] : [],
        attendance_90: attendance,
        guild_goal: guildGoal || 'No preference',
        additional_comments: form.notes.trim(),
      })
      window.dispatchEvent(new Event('roster-submitted'))
      setMessage(`Saved for ${SEASON_NAME}. You can update this response later from this browser.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save.')
    }
    setSaving(false)
  }

  return <form onSubmit={save} className="panel season-border rounded-2xl p-5 sm:p-8">
    <p className="rune text-xs font-bold text-season-300">Season 3 preferences</p>
    <h2 className="mt-2 text-3xl font-black">Your next chapter starts here</h2>
    <p className="mt-2 text-sm text-stone-400">Rank your three class and spec choices for {SEASON_NAME}.</p>
    <label className="mt-6 block text-sm font-bold text-stone-300">Discord name<input required maxLength={60} className="mt-2 w-full rounded-lg border border-stone-700 bg-stone-950 p-3" value={discordName} onChange={event => setDiscordName(event.target.value)} /></label>
    <label className="mt-4 block text-sm font-bold text-stone-300">Character name<input required maxLength={40} className="mt-2 w-full rounded-lg border border-stone-700 bg-stone-950 p-3" value={form.character_name} onChange={event => setForm({ ...form, character_name: event.target.value })} /></label>
    <div className="mt-5 space-y-4">{([1, 2, 3] as const).map(rank => { const key = `choice_${rank}` as const; return <ChoicePicker key={rank} rank={rank} value={form[key]} onChange={value => setForm({ ...form, [key]: value })} /> })}</div>

    <section className="mt-6 rounded-xl border border-stone-700 bg-black/20 p-4 sm:p-5">
      <p className="rune text-xs font-bold text-season-300">Raid expectations</p>
      <h3 className="mt-2 text-xl font-black">What works for you?</h3>

      <fieldset className="mt-5 rounded-xl border border-stone-700 bg-stone-950/35 p-4">
        <legend className="px-2 text-sm font-black text-stone-200"><span className="mr-2 text-season-400">1.</span>Are you interested in splits?</legend>
        <p className="mb-3 text-xs text-stone-400">Would you join split raids in Season 3? Choose one. This is not a commitment.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {SPLITS_OPTIONS.map(option => <label key={option} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${splitsInterest === option ? 'border-season-500 bg-season-500/10 text-season-100' : 'border-stone-700 bg-stone-950/60 text-stone-300'}`}><input required type="radio" name="splits-interest" className="h-4 w-4 accent-season-500" checked={splitsInterest === option} onChange={() => setSplitsInterest(option)} /><span className="font-bold">{option}</span></label>)}
        </div>
      </fieldset>

      <div className="mt-4 rounded-xl border border-stone-700 bg-stone-950/35 p-4">
        <p className="text-sm font-black text-stone-200"><span className="mr-2 text-season-400">2.</span>Leadership interest</p>
        <label className={`mt-3 flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${leadership ? 'border-season-500 bg-season-500/10' : 'border-stone-700 bg-stone-950/60'}`}><input type="checkbox" className="h-4 w-4 accent-season-500" checked={leadership} onChange={event => { setLeadership(event.target.checked); if (!event.target.checked) { setLeadershipAreas([]); setLeadershipOther('') } }} /><span className="font-bold">I’m interested in helping</span></label>
      {leadership && <fieldset className="mt-3 rounded-lg border border-stone-800 bg-black/20 p-3">
        <legend className="px-1 text-sm font-bold text-stone-400">How can you help? <span className="font-normal">(select any)</span></legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {LEADERSHIP_OPTIONS.map(option => <label key={option} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-stone-300 hover:bg-white/5"><input type="checkbox" className="h-4 w-4 accent-season-500" checked={leadershipAreas.includes(option)} onChange={() => toggle(option, leadershipAreas, setLeadershipAreas)} />{option}</label>)}
          <label className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-stone-300"><span className="font-bold">Other</span><input maxLength={120} className="min-w-0 flex-1 rounded-md border border-stone-700 bg-stone-950 px-2 py-1.5 outline-none focus:border-season-500" value={leadershipOther} onChange={event => setLeadershipOther(event.target.value)} placeholder="How else?" /></label>
        </div>
      </fieldset>}
      </div>

      <div className="mt-4 rounded-xl border border-stone-700 bg-stone-950/35 p-4">
        <p className="text-sm font-black text-stone-200"><span className="mr-2 text-season-400">3.</span>Attendance</p>
        <label className={`mt-3 flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${attendance ? 'border-emerald-700 bg-emerald-950/20' : 'border-stone-700 bg-stone-950/60'}`}><input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={attendance} onChange={event => setAttendance(event.target.checked)} /><span className="font-bold">I can maintain 90% attendance for the tier</span></label>
      </div>

      <fieldset className="mt-4 rounded-xl border border-stone-700 bg-stone-950/35 p-4">
        <legend className="px-2 text-sm font-black text-stone-200"><span className="mr-2 text-season-400">4.</span>Guild goal</legend>
        <p className="mb-3 text-xs text-stone-500">What level should we aim for?</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {GUILD_GOALS.map(option => <label key={option} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm transition ${guildGoal === option ? 'border-season-500 bg-season-500/10 text-season-100' : 'border-stone-700 bg-stone-950/60 text-stone-300'}`}><input type="radio" name="guild-goal" className="h-4 w-4 accent-season-500" checked={guildGoal === option} onChange={() => setGuildGoal(option)} /><span className="font-bold">{option}</span></label>)}
        </div>
      </fieldset>

      <label className="mt-4 block rounded-xl border border-stone-700 bg-stone-950/35 p-4 text-sm font-black text-stone-200"><span className="mr-2 text-season-400">5.</span>Additional comments<textarea maxLength={700} className="mt-3 min-h-20 w-full rounded-lg border border-stone-700 bg-stone-950 p-3 font-normal" value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} placeholder="Anything else raid leaders should know…" /></label>
    </section>

    <button disabled={saving || !apiConfigured} className="mt-5 w-full rounded-lg bg-season-600 px-5 py-3 font-black text-stone-950 disabled:opacity-50">{saving ? 'Saving…' : 'Save My Choices'}</button>
    {message && <p role="status" className="mt-3 text-center text-sm text-season-200">{message}</p>}
  </form>
}
