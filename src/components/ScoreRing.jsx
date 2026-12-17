import { scoreLabel } from '../lib/score'

export default function ScoreRing({ score }) {
  const r = 70
  const c = 2 * Math.PI * r
  const pct = score == null ? 0 : score / 100
  const color = score == null ? '#334155' : score >= 70 ? '#818cf8' : score >= 50 ? '#fbbf24' : '#f87171'
  return (
    <div className="flex flex-col items-center py-4">
      <div className="relative h-44 w-44">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle cx="80" cy="80" r={r} fill="none" stroke="#1e293b" strokeWidth="12" />
          <circle
            cx="80" cy="80" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
            style={{ transition: 'stroke-dashoffset .6s ease, stroke .3s' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-5xl font-bold tabular-nums">{score ?? '--'}</span>
          <span className="text-xs text-slate-400">修復分數</span>
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-300">{scoreLabel(score)}</p>
    </div>
  )
}
