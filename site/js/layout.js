// 地段配置：道路切出街廓，街廓再切成一筆一筆的地
export const BOARD = { w: 122, d: 100 }

// 微微歪斜的路網，像真的地籍圖
const COL = [[-52, 0], [-26, 0.07], [0, -0.05], [27, 0.05], [52, 0]]
const ROW = [[-41, 0], [-14, 0.05], [13.5, -0.045], [41, 0]]
const cross = ([a, b], [c, d]) => { const x = (a + b * c) / (1 - b * d); return [x, c + d * x] }
const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
export const bil = (q, u, v) => lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v)
export const sub = (q, u0, u1, v0, v1) => [bil(q, u0, v0), bil(q, u1, v0), bil(q, u1, v1), bil(q, u0, v1)]
export const center = (q) => [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]

// 凸多邊形往內縮 d
export function inset(poly, d) {
  const n = poly.length, lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz)
    return [p[0] - (dz / l) * d, p[1] + (dx / l) * d, dx, dz]
  })
  return lines.map((b, i) => {
    const a = lines[(i + n - 1) % n], det = a[2] * b[3] - a[3] * b[2]
    const t = ((b[0] - a[0]) * b[3] - (b[1] - a[1]) * b[2]) / det
    return [a[0] + a[2] * t, a[1] + a[3] * t]
  })
}

export function rng(seed) {
  let h = 2166136261
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

const ROAD = 2.5
const block = (c, r, c2 = c) => inset([cross(COL[c], ROW[r]), cross(COL[c2 + 1], ROW[r]), cross(COL[c2 + 1], ROW[r + 1]), cross(COL[c], ROW[r + 1])], ROAD)
const PLAN = { work: [[0, 0], [1, 0], [2, 0], [0, 1]], study: [[3, 1], [3, 0]], tool: [[0, 2], [1, 2]], life: [[2, 2], [3, 2]] }
export const PARK = block(1, 1, 2)

// 每一區依需要切成夠多筆地，切法固定；一區蓋滿時會重切成更多筆
export function makePlan(counts) {
  const zones = {}
  for (const [zone, cells] of Object.entries(PLAN)) {
    const blocks = cells.map(([c, r]) => block(c, r))
    const cols = Math.max(3, Math.ceil((counts[zone] || 0) / (cells.length * 2) + 0.3))
    const lots = []
    blocks.forEach((q, bi) => {
      const rnd = rng(zone + bi), mid = 0.46 + rnd() * 0.08
      const cuts = Array.from({ length: cols + 1 }, (_, i) => (i === 0 || i === cols ? i / cols : (i + (rnd() - 0.5) * 0.34) / cols))
      for (let i = 0; i < cols; i++) for (const row of [0, 1]) {
        lots.push({ zone, key: `${bi}-${i}-${row}`, quad: sub(q, cuts[i], cuts[i + 1], row ? mid : 0, row ? 1 : mid) })
      }
    })
    // 蓋的順序：打散，讓空地分布自然
    const rnd = rng(zone + 'order')
    const order = lots.map((l) => [rnd(), l]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
    zones[zone] = { blocks, lots: order, center: center(blocks.map(center)) }
  }
  return zones
}

export const ROADS = [
  ...[COL[1], COL[3]].map((l) => [[l[0] + l[1] * -45, -45], [l[0] + l[1] * 45, 45]]),
  [[COL[2][0] + COL[2][1] * -45, -45], [COL[2][0] + COL[2][1] * -16, -16]], [[COL[2][0] + COL[2][1] * 16, 16], [COL[2][0] + COL[2][1] * 45, 45]], // 中間被公園隔開
  ...ROW.slice(1, -1).map((l) => [[-56, l[0] + l[1] * -56], [56, l[0] + l[1] * 56]]),
  [[-54.5, -45], [-54.5, 45]], [[54.5, -45], [54.5, 45]], [[-56, -43.5], [56, -43.5]], [[-56, 43.5], [56, 43.5]],
]
