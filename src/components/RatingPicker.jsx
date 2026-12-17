// 1–5 大按鈕選擇器
export default function RatingPicker({ value, onChange, labels, accent = 'indigo' }) {
  const on = accent === 'rose' ? 'bg-rose-500 text-white' : 'bg-indigo-500 text-white'
  return (
    <div>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => onChange(n)}
            className={`h-14 rounded-xl text-xl font-semibold transition active:scale-95 ${
              value === n ? on : 'bg-slate-800 text-slate-300'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      {labels && (
        <div className="mt-1 flex justify-between px-1 text-[11px] text-slate-500">
          <span>{labels[0]}</span>
          <span>{labels[1]}</span>
        </div>
      )}
    </div>
  )
}
