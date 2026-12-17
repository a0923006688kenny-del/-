// 修復分數 0–100
// 權重：睡眠 40 + 起床精神 30 + 疲勞(反向) 30，冥想加成最多 +5（上限 100）
export const SLEEP_TARGET = [7, 8]

export function sleepScore(h) {
  const [lo, hi] = SLEEP_TARGET
  if (h >= lo && h <= hi) return 100
  if (h < lo) return Math.max(0, 100 - (lo - h) * 20) // 每少 1h 扣 20
  return Math.max(0, 100 - (h - hi) * 15) // 每多 1h 扣 15
}

export function calcScore(rec) {
  if (!rec) return null
  const { sleepHours, energy, fatigue, meditationMin } = rec
  if (sleepHours == null || energy == null || fatigue == null) return null
  const e = ((energy - 1) / 4) * 100
  const f = ((5 - fatigue) / 4) * 100
  let s = sleepScore(sleepHours) * 0.4 + e * 0.3 + f * 0.3
  if (meditationMin > 0) s += 5
  return Math.round(Math.min(100, s))
}

export function scoreLabel(s) {
  if (s == null) return '尚未記錄'
  if (s >= 85) return '修復充足'
  if (s >= 70) return '狀態良好'
  if (s >= 50) return '尚可，留意休息'
  return '需要多休息'
}
