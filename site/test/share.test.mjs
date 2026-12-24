import assert from 'node:assert/strict'
import { judge, parsePaste, show, F, add, cmp } from '../js/share-calc.js'
const R = (t) => t.split(' ').map((x) => { const [n, a, b, s] = x.split(':'); return { n, a, b, s } })

// 剛好一半、剛好三分之二都不算過（條文是「過半數」「逾三分之二」）
assert.equal(judge(R('甲:1:4:y 乙:1:4:y 丙:1:4:n 丁:1:4:n')).pass, null)
assert.equal(judge(R('甲:2:3:y 乙:1:9:n 丙:1:9:n 丁:1:9:n')).pass, null)
// 人數過半、持分過半
assert.equal(judge(R('甲:1:4:y 乙:1:4:y 丙:1:6:y 丁:1:6:n 戊:1:6:n')).pass, 'both')
// 一個人持分逾三分之二，人數不計
assert.equal(judge(R('甲:7:10:y 乙:1:10:n 丙:1:10:n 丁:1:10:n')).pass, 'share')
// 人數過半但持分不到
assert.equal(judge(R('甲:7:10:n 乙:1:10:y 丙:1:10:y 丁:1:10:y')).pass, null)
// 還差誰
let j = judge(R('甲:1:4:y 乙:1:4:y 丙:1:6:? 丁:1:6:? 戊:1:6:n'))
assert.deepEqual(j.next.pick.map((r) => r.name), ['丙']); assert.equal(j.next.by, 'both')
// 未定的全談下來也不夠，要回頭談反對的
j = judge(R('甲:1:10:y 乙:1:10:? 丙:8:10:n'))
assert.equal(j.next, null); assert.deepEqual(j.hard.pick.map((r) => r.name), ['丙'])
// 分數精確：1/3 三次等於 1；0.1+0.2 類的誤差不會出現
assert.equal(show(add(add(F(1, 3), F(1, 3)), F(1, 3))), '1')
assert.equal(judge(R('甲:1:3:y 乙:1:3:y 丙:1:3:n')).pass, 'both')
assert.equal(judge(R('甲:1:3:y 乙:1:3:n')).gap, -1)
assert.equal(judge(R('甲:123456789:987654321:y')).bad.length, 0)
assert.equal(judge(R('甲:3:2:y 乙::4:y')).bad.length, 2)

// 用窮舉驗證「最少再談幾個人」
const { floor, random } = Math
for (let t = 0; t < 3000; t++) {
  const n = 2 + floor(random() * 6), w = Array.from({ length: n }, () => 1 + floor(random() * 9)), W = w.reduce((a, b) => a + b)
  const rows = w.map((x, i) => ({ n: 'p' + i, a: x, b: W, s: 'y?n'[floor(random() * 3)] })), r = judge(rows)
  const ok = (set) => { const s = set.reduce((a, i) => a + w[i], 0); return s * 3 > W * 2 || (set.length * 2 > n && s * 2 > W) }
  const yes = rows.flatMap((x, i) => (x.s === 'y' ? [i] : [])), open = rows.flatMap((x, i) => (x.s === '?' ? [i] : []))
  let best = Infinity
  for (let m = 0; m < 1 << open.length; m++) { const add = open.filter((_, k) => m >> k & 1); if (ok([...yes, ...add])) best = Math.min(best, add.length) }
  assert.equal(!!r.pass, best === 0); assert.equal(r.pass ? 0 : r.next ? r.next.pick.length : Infinity, best)
}
// 貼上
assert.deepEqual(parsePaste('甲\t1/4\n乙\t４分之１\n丙  全部\n\n丁,3/12,50.2').map((r) => [r.n, r.a, r.b]), [['甲', '1', '4'], ['乙', '1', '4'], ['丙', '1', '1'], ['丁', '3', '12']])
console.log('整合試算全部通過')
