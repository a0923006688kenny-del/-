import { useState } from 'react'
import TabBar from './components/TabBar'
import TodayPage from './pages/TodayPage'
import MeditatePage from './pages/MeditatePage'
import TrendPage from './pages/TrendPage'
import { useRecords } from './hooks/useRecords'

export default function App() {
  const [tab, setTab] = useState('today')
  const { records, upsert } = useRecords()

  return (
    <div className="mx-auto min-h-full max-w-md pb-24">
      {tab === 'today' && <TodayPage records={records} upsert={upsert} />}
      {tab === 'meditate' && <MeditatePage records={records} upsert={upsert} />}
      {tab === 'trend' && <TrendPage records={records} />}
      <TabBar active={tab} onChange={setTab} />
    </div>
  )
}
