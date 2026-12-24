// 共有土地多數決：全部用分數算，不經過小數
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a }
export const F = (n, d = 1n) => { n = BigInt(n); d = BigInt(d); const g = gcd(n, d) || 1n; return { n: n / g, d: d / g } }
export const add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d)
export const cmp = (a, b) => { const x = a.n * b.d - b.n * a.d; return x > 0n ? 1 : x < 0n ? -1 : 0 }
export const num = (f) => Number((f.n * 10n ** 12n) / f.d) / 1e12
export const show = (f) => (f.d === 1n ? `${f.n}` : `${f.n}/${f.d}`)
const HALF = F(1, 2), TWO3 = F(2, 3), ONE = F(1)

export function toShare(a, b) {
  const x = String(a ?? '').replace(/[,\s]/g, ''), y = String(b ?? '').replace(/[,\s]/g, '')
  return /^\d+$/.test(x) && /^\d+$/.test(y) && BigInt(y) > 0n && BigInt(x) > 0n && BigInt(x) <= BigInt(y) ? F(x, y) : null
}
const passes = (heads, share, total) => (cmp(share, TWO3) > 0 ? 'share' : heads * 2 > total && cmp(share, HALF) > 0 ? 'both' : null)

// rows: [{ n 姓名, a 分子, b 分母, s: 'y'|'?'|'n' }]
export function judge(rows) {
  const list = rows.map((r, i) => ({ i, name: (r.n || '').trim() || `第 ${i + 1} 位`, s: r.s, f: toShare(r.a, r.b) }))
  const ok = list.filter((r) => r.f), bad = list.filter((r) => !r.f), sum = ok.reduce((t, r) => add(t, r.f), F(0))
  const yes = ok.filter((r) => r.s === 'y'), share = yes.reduce((t, r) => add(t, r.f), F(0)), pass = passes(yes.length, share, ok.length)
  // 還差誰：人數和持分都是先談持分大的最快，所以照持分排序往下加就是最少人的組合
  const reach = (pool) => {
    let h = yes.length, s = share; const pick = []
    for (const r of [...pool].sort((x, y) => cmp(y.f, x.f))) { pick.push(r); h++; s = add(s, r.f); const by = passes(h, s, ok.length); if (by) return { pick, by, share: s, heads: h } }
    return null
  }
  const open = ok.filter((r) => r.s === '?'), no = ok.filter((r) => r.s === 'n')
  const next = pass ? null : reach(open)
  return { total: ok.length, bad, sum, gap: cmp(sum, ONE), yes, share, pass, next, hard: pass || next ? null : reach([...open, ...no]), open, no }
}

const half = (t) => t.replace(/[０-９／，　]/g, (c) => ({ '／': '/', '，': ',', '　': ' ' }[c] || String.fromCharCode(c.charCodeAt(0) - 0xfee0)))
export function parsePaste(text) {
  const out = []
  for (const line of half(text).split(/\r?\n/)) {
    if (!line.trim()) continue
    let a, b, rest = line
    const m1 = line.match(/(\d[\d,]*)\s*分之\s*(\d[\d,]*)/), m2 = line.match(/(\d+)\s*\/\s*(\d+)/)
    if (m1) { [a, b] = [m1[2], m1[1]]; rest = line.replace(m1[0], ' ') } else if (m2) { [a, b] = [m2[1], m2[2]]; rest = line.replace(m2[0], ' ') } else if (/全部/.test(line)) { a = b = '1'; rest = line.replace('全部', ' ') }
    const name = rest.split(/[\t,]| {2,}/).map((x) => x.trim()).filter((x) => x && !/^[\d.]+$/.test(x))[0]
    if (a) out.push({ n: name || '', a: a.replace(/,/g, ''), b: b.replace(/,/g, ''), s: '?' })
  }
  return out
}
