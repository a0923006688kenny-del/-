import { useCallback, useState } from 'react'
import { loadAll, saveAll } from '../lib/storage'

export function useRecords() {
  const [records, setRecords] = useState(loadAll)

  // 合併寫入某天的紀錄（不會覆蓋未提供的欄位，如冥想資料）
  const upsert = useCallback((dateKey, patch) => {
    setRecords((prev) => {
      const next = { ...prev, [dateKey]: { ...prev[dateKey], ...patch } }
      saveAll(next)
      return next
    })
  }, [])

  return { records, upsert }
}
