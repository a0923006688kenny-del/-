// 德州撲克勝率引擎：7 張牌評分、範圍解析、精確勝率（不是抽樣估計）
// 牌的編碼：rank * 4 + suit，rank 0–12 對應 2–A，suit 0–3 對應 ♠♥♦♣
export const RANKS = '23456789TJQKA'
export const SUITS = ['♠', '♥', '♦', '♣']

const POP = new Uint8Array(8192)
const TOP5 = new Uint16Array(8192) // 保留最大的五個 bit
const STRAIGHT = new Int8Array(8192) // 順子最大張的 rank，沒有就是 -1
for (let m = 0; m < 8192; m++) {
  POP[m] = (m & 1) + POP[m >> 1]
  let t = m
  while (POP[t] > 5) t &= t - 1
  TOP5[m] = t
  STRAIGHT[m] = -1
  for (let hi = 12; hi >= 4; hi--) {
    const need = 0b11111 << (hi - 4)
    if ((m & need) === need) { STRAIGHT[m] = hi; break }
  }
  if (STRAIGHT[m] < 0 && (m & 0b1000000001111) === 0b1000000001111) STRAIGHT[m] = 3
}
const high = (m) => 31 - Math.clz32(m)

// 分數越大牌越強；高位是牌型（8 同花順 … 0 高牌），低位是比大小用的張數
export function scoreMasks(a, b, c, d) {
  const all = a | b | c | d
  const fl = POP[a] > 4 ? a : POP[b] > 4 ? b : POP[c] > 4 ? c : POP[d] > 4 ? d : 0
  if (fl && STRAIGHT[fl] >= 0) return (8 << 26) | STRAIGHT[fl]
  if (POP[all] < 5 || !fl) {
    const p2 = (a & b) | (a & c) | (a & d) | (b & c) | (b & d) | (c & d)
    if (p2) {
      const quad = a & b & c & d
      if (quad) { const q = high(quad); return (7 << 26) | (q << 4) | high(all & ~(1 << q)) }
      const p3 = (a & b & c) | (a & b & d) | (a & c & d) | (b & c & d)
      if (p3) {
        const t = high(p3), rest = p2 & ~(1 << t)
        if (rest) return (6 << 26) | (t << 4) | high(rest)
      }
      if (fl) return (5 << 26) | TOP5[fl]
      if (STRAIGHT[all] >= 0) return (4 << 26) | STRAIGHT[all]
      if (p3) {
        const t = high(p3); let k = all & ~(1 << t)
        const k1 = high(k); k &= ~(1 << k1)
        return (3 << 26) | (t << 8) | (k1 << 4) | high(k)
      }
      const h1 = high(p2), r2 = p2 & ~(1 << h1)
      if (r2) { const h2 = high(r2); return (2 << 26) | (h1 << 8) | (h2 << 4) | high(all & ~(1 << h1) & ~(1 << h2)) }
      let k = all & ~(1 << h1)
      while (POP[k] > 3) k &= k - 1
      return (1 << 26) | (h1 << 13) | k
    }
  }
  if (fl) return (5 << 26) | TOP5[fl]
  if (STRAIGHT[all] >= 0) return (4 << 26) | STRAIGHT[all]
  return TOP5[all]
}

export function score(cards) {
  const s = [0, 0, 0, 0]
  for (const c of cards) s[c & 3] |= 1 << (c >> 2)
  return scoreMasks(s[0], s[1], s[2], s[3])
}

// "TT+, AQs+, AKo, 76s" → [[c1, c2], …]
export function parseRange(text) {
  const out = []
  const add = (r1, r2, kind) => {
    for (let s1 = 0; s1 < 4; s1++) for (let s2 = 0; s2 < 4; s2++) {
      if (r1 === r2 ? s1 >= s2 : kind === 's' ? s1 !== s2 : kind === 'o' ? s1 === s2 : false) continue
      out.push([r1 * 4 + s1, r2 * 4 + s2])
    }
  }
  for (const part of text.split(',').map((s) => s.trim()).filter(Boolean)) {
    const hi = RANKS.indexOf(part[0]), lo = RANKS.indexOf(part[1]), plus = part.endsWith('+')
    if (hi === lo) for (let r = hi; r <= (plus ? 12 : hi); r++) add(r, r)
    else for (let r = lo; r <= (plus ? hi - 1 : lo); r++) add(hi, r, part[2])
  }
  return out
}

// 對手在這個牌面會全下的牌：頂對以上、用到手牌的兩對以上，或同花／兩頭順聽牌
export function continues(hand, board) {
  const br = board.map((c) => c >> 2), top = Math.max(...br)
  const [r1, r2] = hand.map((c) => c >> 2)
  if (r1 === top || r2 === top || (r1 === r2 && r1 > top)) return true
  if (r1 !== r2 && br.includes(r1) && br.includes(r2)) return true
  const cat = score([...hand, ...board]) >> 26
  if (cat >= 3 && cat > score(board) >> 26) return true
  if (board.length < 5) {
    for (let s = 0; s < 4; s++) {
      const mine = hand.filter((c) => (c & 3) === s).length
      if (mine && mine + board.filter((c) => (c & 3) === s).length === 4) return true
    }
    let m = 0
    for (const c of [...hand, ...board]) m |= 1 << (c >> 2)
    for (let lo = 0; lo <= 8; lo++) {
      const run = 0b1111 << lo
      // 兩頭順：連四張，兩端都還能補，而且至少用到一張手牌
      if ((m & run) === run && ((run >> r1) & 1 || (run >> r2) & 1) && lo + 4 <= 12) return true
    }
  }
  return false
}

// 精確勝率：把剩下的牌全部跑過一遍。平手算半勝。
export function equity(hero, board, combos) {
  const dead = new Uint8Array(52)
  for (const c of [...hero, ...board]) dead[c] = 1
  const live = combos.filter(([a, b]) => !dead[a] && !dead[b])
  if (!live.length) return null
  const bs = [0, 0, 0, 0]
  for (const c of board) bs[c & 3] |= 1 << (c >> 2)
  const deck = []
  for (let c = 0; c < 52; c++) if (!dead[c]) deck.push(c)
  let win = 0, total = 0
  const run = (x, y) => {
    const s = bs.slice()
    if (x >= 0) s[x & 3] |= 1 << (x >> 2)
    if (y >= 0) s[y & 3] |= 1 << (y >> 2)
    const h = s.slice()
    h[hero[0] & 3] |= 1 << (hero[0] >> 2); h[hero[1] & 3] |= 1 << (hero[1] >> 2)
    const hs = scoreMasks(h[0], h[1], h[2], h[3])
    for (const [a, b] of live) {
      if (a === x || a === y || b === x || b === y) continue
      const v0 = s[0], v1 = s[1], v2 = s[2], v3 = s[3]
      s[a & 3] |= 1 << (a >> 2); s[b & 3] |= 1 << (b >> 2)
      const vs = scoreMasks(s[0], s[1], s[2], s[3])
      s[0] = v0; s[1] = v1; s[2] = v2; s[3] = v3
      total++
      if (hs > vs) win++
      else if (hs === vs) win += 0.5
    }
  }
  const need = 5 - board.length
  if (need === 0) run(-1, -1)
  else if (need === 1) for (const x of deck) run(x, -1)
  else for (let i = 0; i < deck.length; i++) for (let j = i + 1; j < deck.length; j++) run(deck[i], deck[j])
  return { eq: win / total, combos: live.length, runs: total }
}

export const cardName = (c) => RANKS[c >> 2] + SUITS[c & 3]
export const parseCard = (t) => RANKS.indexOf(t[0]) * 4 + 'shdc'.indexOf(t[1])

const NAMES = ['高牌', '一對', '兩對', '三條', '順子', '同花', '葫蘆', '四條', '同花順']
export const madeName = (cards) => NAMES[score(cards) >> 26]

// 題目用的範圍。這是出題的假設，不是打法建議。
export const OPENS = [
  { name: '緊', text: 'TT+, AQs+, AKo' },
  { name: '中', text: '77+, ATs+, KQs, AJo+' },
  { name: '寬', text: '44+, A8s+, KTs+, QTs+, JTs, T9s, 98s, ATo+, KJo+' },
]
const BETS = [1 / 3, 1 / 2, 2 / 3, 3 / 4, 1, 1.25, 1.5]

function shuffle(a, rnd) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// 出一題。gap 是「勝率」和「需要的勝率」最少要差多少，越小越難。
export async function makeSpot(gap, rnd = Math.random) {
  const wantCall = rnd() < 0.5
  for (let tries = 0; ; tries++) {
    if (tries % 3 === 2) await new Promise((r) => setTimeout(r))
    const deck = shuffle([...Array(52).keys()], rnd)
    const hero = [deck[0], deck[1]].sort((a, b) => b - a)
    const street = rnd() < 0.45 ? 3 : 4
    const board = deck.slice(2, 2 + street)
    // 手牌要跟牌面有關係，不出一眼就棄的垃圾題
    const cat = score([...hero, ...board]) >> 26
    if (cat === 0 && !continues(hero, board) && rnd() < 0.85) continue
    const open = OPENS[Math.floor(rnd() * OPENS.length)]
    const range = parseRange(open.text).filter((h) => !h.some((c) => hero.includes(c) || board.includes(c)) && continues(h, board))
    if (range.length < 8) continue
    const r = equity(hero, board, range)
    if (!r || r.eq < 0.08 || r.eq > 0.62) continue
    const pot = 6 + Math.floor(rnd() * 25)
    const fits = shuffle(BETS.slice(), rnd).map((f) => {
      const bet = Math.max(2, Math.round(pot * f))
      return { bet, need: bet / (pot + bet * 2) }
    }).filter(({ need }) => {
      const d = r.eq - need
      return Math.abs(d) >= gap && Math.abs(d) <= gap + 0.16 && (d > 0) === wantCall
    })
    if (!fits.length) continue
    const { bet, need } = fits[0]
    return { hero, board, pot, bet, need, eq: r.eq, call: r.eq > need, open: open.text, range, ev: r.eq * (pot + bet) - (1 - r.eq) * bet }
  }
}
