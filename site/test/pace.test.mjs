// 降畫質的判斷：慢就降、降了沒用就還原、夠快就不動
import assert from 'node:assert/strict'
import { Pace, LEVELS } from '../js/pace.js'
const run = (gapAt, frames = 2000) => { const seen = []; let level = 0; const p = new Pace((l) => { level = l; seen.push(l) }); for (let i = 0; i < frames; i++) p.frame(gapAt(level, i)); return { seen, level, locked: p.locked } }

assert.deepEqual(run(() => 16.7).seen, [], '每秒 60 格不該降')
assert.deepEqual(run(() => 8.3).seen, [], '每秒 120 格不該降')
assert.deepEqual(run((l) => [48, 30, 18, 14][l]).seen, [1, 2], '降到夠快就停')
const cap = run(() => 33.3); assert.deepEqual([cap.seen, cap.level, cap.locked], [[1, 0], 0, true], '省電模式鎖 30 格：試一次就還原，不再試')
assert.equal(run((l) => [90, 70, 55, 45][l]).level, LEVELS, '真的很慢就降到底')
assert.deepEqual(run((l, i) => (i % 50 ? 16 : 5000)).seen, [], '切出去再回來的空檔不算')
console.log('pace 通過')
