const KEY = 'sleep-repair:v1'

// 結構：{ [YYYY-MM-DD]: { sleepHours, energy, fatigue, meditationMin?, relax? } }
export function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {}
  } catch {
    return {}
  }
}

export function saveAll(data) {
  localStorage.setItem(KEY, JSON.stringify(data))
}
