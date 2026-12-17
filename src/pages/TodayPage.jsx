import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import ScoreRing from '../components/ScoreRing'
import RatingPicker from '../components/RatingPicker'
import { calcScore } from '../lib/score'
import { toDateKey, formatDateZh } from '../lib/date'

const DEFAULTS = { sleepHours: 7, energy: null, fatigue: null }

export default function TodayPage({ records, upsert }) {
  const today = toDateKey()
  const saved = records[today]
  const [form, setForm] = useState({ ...DEFAULTS, ...saved })
  const [justSaved, setJustSaved] = useState(false)

  // 其他頁（如冥想）更新紀錄時同步
  useEffect(() => {
    if (saved) setForm((f) => ({ ...f, ...saved }))
  }, [saved])

  const ready = form.energy != null && form.fatigue != null
  const score = calcScore(saved)

  const save = () => {
    upsert(today, {
      sleepHours: form.sleepHours,
      energy: form.energy,
      fatigue: form.fatigue,
    })
    setJustSaved(true)
    setTimeout(() => setJustSaved(false), 1500)
  }

  const step = (d) =>
    setForm((f) => ({ ...f, sleepHours: Math.min(14, Math.max(0, f.sleepHours + d)) }))

  return (
    <div className="space-y-6 px-5 pt-6 pb-4">
      <header>
        <h1 className="text-lg font-semibold">今日修復</h1>
        <p className="text-sm text-slate-500">{formatDateZh()}</p>
      </header>

      <ScoreRing score={score} />

      <section className="space-y-5 rounded-2xl bg-slate-900/70 p-4">
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm text-slate-300">睡眠時數</h2>
            <span className="text-2xl font-bold tabular-nums">
              {form.sleepHours.toFixed(1)}
              <span className="ml-1 text-sm font-normal text-slate-400">h</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => step(-0.5)} className="h-12 w-12 rounded-xl bg-slate-800 text-2xl active:scale-95">−</button>
            <input
              type="range" min="0" max="14" step="0.5"
              value={form.sleepHours}
              onChange={(e) => setForm({ ...form, sleepHours: Number(e.target.value) })}
              className="h-2 flex-1 accent-indigo-400"
            />
            <button onClick={() => step(0.5)} className="h-12 w-12 rounded-xl bg-slate-800 text-2xl active:scale-95">＋</button>
          </div>
          <p className="mt-1 text-center text-[11px] text-slate-500">目標 7–8 小時</p>
        </div>

        <div>
          <h2 className="mb-2 text-sm text-slate-300">起床精神</h2>
          <RatingPicker
            value={form.energy}
            onChange={(v) => setForm({ ...form, energy: v })}
            labels={['很差', '很好']}
          />
        </div>

        <div>
          <h2 className="mb-2 text-sm text-slate-300">身體疲勞度</h2>
          <RatingPicker
            accent="rose"
            value={form.fatigue}
            onChange={(v) => setForm({ ...form, fatigue: v })}
            labels={['很輕鬆', '很疲累']}
          />
        </div>

        <button
          onClick={save}
          disabled={!ready}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 text-lg font-semibold transition active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-600"
        >
          {justSaved ? <><Check size={20} />已儲存</> : saved ? '更新紀錄' : '儲存'}
        </button>
      </section>

      {saved?.meditationMin > 0 && (
        <p className="text-center text-xs text-indigo-300">
          今日已冥想 {saved.meditationMin} 分鐘，分數 +5
        </p>
      )}
    </div>
  )
}
