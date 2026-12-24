// 手機跟不上時一級一級降畫質；降了沒變快就還原（例如省電模式本來就鎖 30 格，不是畫質的問題）
export const LEVELS = 3
export class Pace {
  constructor(apply) { this.apply = apply; this.level = 0; this.locked = false; this.was = 0; this.reset() }
  reset() { this.n = 0; this.sum = 0 }
  frame(gap) { // 兩格之間隔了幾毫秒
    if (this.locked || gap > 400 || gap <= 0) return
    this.sum += gap; if (++this.n < 45) return
    const avg = this.sum / this.n; this.reset()
    if (this.was && avg > this.was * 0.88) { this.locked = true; this.was = 0; this.apply(--this.level); return }
    if (avg > 25 && this.level < LEVELS) { this.was = avg; this.apply(++this.level) } else this.was = 0
  }
}
