import assert from 'node:assert/strict'
import { scoreMasks, parseRange, equity, parseCard, makeSpot, score } from '../js/poker.js'

// 1. 52 取 7 共 133,784,560 種，各牌型數量是已知的組合數學結果
const n = Array(9).fill(0)
const S = new Uint8Array(52).map((_, c) => c & 3), M = new Uint16Array(52).map((_, c) => 1 << (c >> 2))
const s = [0, 0, 0, 0]
console.time('133,784,560 手')
const rec = (from, left) => {
  for (let c = from; c <= 52 - left; c++) {
    s[S[c]] |= M[c]
    if (left === 1) n[scoreMasks(s[0], s[1], s[2], s[3]) >> 26]++
    else rec(c + 1, left - 1)
    s[S[c]] &= ~M[c]
  }
}
rec(0, 7)
console.timeEnd('133,784,560 手')
assert.deepEqual(n, [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584])

// 2. 範圍解析：對子 6 種、同花 4 種、不同花 12 種
assert.equal(parseRange('AA').length, 6)
assert.equal(parseRange('AKs').length, 4)
assert.equal(parseRange('AKo').length, 12)
assert.equal(parseRange('TT+').length, 30)
assert.equal(parseRange('AQs+').length, 8)
assert.equal(new Set(parseRange('44+, A8s+, KTs+, ATo+').map(String)).size, parseRange('44+, A8s+, KTs+, ATo+').length)

// 3. 比牌細節
const c = (t) => t.split(' ').map(parseCard)
assert.ok(score(c('Ah Kh 2h 5h 9h Ac Ad')) > score(c('As Kc 2h 5h 9h Ac Ad')))
assert.ok(score(c('As 2c 3d 4h 5s Kd Kh')) < score(c('6s 2c 3d 4h 5s Kd Kh')))
assert.equal(score(c('As Ks Qh Jd Tc 2c 3d')), score(c('Ah Kd Qh Jd Tc 2c 3d')))
assert.ok(score(c('As Ad Kc Kd Qh Qs 2c')) > score(c('As Ad Kc Kd Js Jh 2c')))

// 4. 可以手算的勝率：轉牌聽同花 9 張 outs，對手 AA 沒有改良的重複 → 9/44
const t = equity(c('Kh Qh'), c('2h 7h 9c 3s'), [c('As Ac')])
assert.equal(t.runs, 44)
assert.ok(Math.abs(t.eq - 9 / 44) < 1e-9, t.eq)

// 5. 題目自洽
for (const gap of [0.12, 0.06, 0.03]) for (let i = 0; i < 40; i++) {
  const q = await makeSpot(gap)
  assert.ok(Math.abs(q.eq - q.need) >= gap)
  assert.equal(q.call, q.ev > 0)
  assert.equal(new Set([...q.hero, ...q.board]).size, 2 + q.board.length)
}
console.log('撲克引擎全部通過')
