import { Moon, Wind, LineChart } from 'lucide-react'

export const TABS = [
  { id: 'today', label: '今日修復', Icon: Moon },
  { id: 'meditate', label: '冥想', Icon: Wind },
  { id: 'trend', label: '7 日趨勢', Icon: LineChart },
]

export default function TabBar({ active, onChange }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 border-t border-white/10 bg-[#0b0f17]/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-md">
        {TABS.map(({ id, label, Icon }) => (
          <li key={id} className="flex-1">
            <button
              onClick={() => onChange(id)}
              className={`flex w-full flex-col items-center gap-1 py-3 text-xs ${
                active === id ? 'text-indigo-300' : 'text-slate-500'
              }`}
            >
              <Icon size={22} />
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
