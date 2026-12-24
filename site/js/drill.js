// 牌桌：對手全下，跟還是棄
import { $, $$, key } from './ui.js'
import { state, update } from './store.js'
import { makeSpot, RANKS, SUITS } from './poker.js'

const LEVELS = [['暖身', 0.12], ['標準', 0.06], ['刁鑽', 0.03]]
const SEATS = ['SB', 'BB', 'UTG', 'U1', 'U2', 'LJ', 'HJ', 'CO', 'BTN']
const ROUND = 10
let s = null, next = null, visible = false
const stats = () => state.hands || { n: 0, ok: 0, streak: 0, best: 0, level: 0, days: {} }
const fresh = () => ({ q: null, marks: [], wrong: [], redo: false, said: null, over: false, score: 0 })
const prep = () => { next = makeSpot(LEVELS[stats().level][1]).then((q) => ({ ...q, v: 2 + Math.floor(Math.random() * 6) })) }

const card = (c) => `<div class="pc${[1, 2].includes(c & 3) ? ' r' : ''}"><b>${RANKS[c >> 2] === 'T' ? '10' : RANKS[c >> 2]}</b><span>${SUITS[c & 3]}\uFE0E</span></div>`
const p = (x) => (x * 100).toFixed(1) + '%'

function table(q) {
  return `<div class="felt">${SEATS.map((n, i) => { const a = Math.PI / 2 + ((i - 8) / 9) * 2 * Math.PI; return `<span class="seat${i === 8 ? ' h' : q && i === q.v ? ' v' : ''}" style="left:${50 + 50 * Math.cos(a)}%;top:${50 + 50 * Math.sin(a)}%">${n}</span>` }).join('')}
    <div class="mid"><p class="pot">${q ? `底池 <b>${q.pot}</b> BB` : '洗牌中'}</p><div class="cards">${Array.from({ length: 5 }, (_, i) => (q && i < q.board.length ? card(q.board[i]) : '<div class="pc none"></div>')).join('')}</div></div>
    <div class="hero cards">${q ? q.hero.map(card).join('') : ''}</div></div>`
}
function grid(range) {
  const n = {}
  for (const [a, b] of range) { const x = Math.max(a >> 2, b >> 2), y = Math.min(a >> 2, b >> 2), k = x === y || (a & 3) !== (b & 3) ? `${y},${x}` : `${x},${y}`; n[k] = (n[k] || 0) + 1 }
  let h = ''
  for (let r = 12; r >= 0; r--) for (let c = 12; c >= 0; c--) { const v = n[`${r},${c}`]; h += v ? `<i class="on" style="opacity:${(0.45 + 0.55 * Math.min(1, v / (r > c ? 4 : r === c ? 6 : 12))).toFixed(2)}"></i>` : '<i></i>' }
  return h
}

export function renderDrill() {
  if (!s) return
  const q = s.q, st = stats(), n = s.redo ? s.redoTotal : ROUND
  let side
  if (s.over) side = `<div class="sum"><h3>${s.score} / ${ROUND} 對</h3><p>${s.missed ? `錯的 ${s.missed} 題都重考過了。` : '這輪全對。'}</p><button type="button" class="solid" data-go="round" style="min-height:58px;padding:0 28px;font-size:19px">再十題</button></div>`
  else {
    const pips = `<div class="pips">${Array.from({ length: n }, (_, i) => `<i class="${s.marks[i] === true ? 'y' : s.marks[i] === false ? 'n' : i === s.marks.length ? 'c' : ''}"></i>`).join('')}${s.redo ? '<em>錯題重考</em>' : ''}</div>`
    if (!q) side = pips + '<p class="ask">發牌中</p>'
    else if (s.said === null) side = `${pips}<p class="ask">${SEATS[q.v]} 全下 <b>${q.bet}</b> BB，你在 BTN。<br>跟要付 ${q.bet}，贏了拿 ${q.pot + q.bet}。</p><div class="two"><button type="button" data-a="call">跟注</button><button type="button" data-a="fold">棄牌</button></div>`
    else { const ok = s.said === q.call; side = `${pips}<div class="res ${ok ? 'y' : 'n'}"><h3>${ok ? '對' : `錯，正解${q.call ? '跟注' : '棄牌'}`}</h3><div class="cmp"><div>你的勝率<i style="width:${q.eq * 100}%"></i><b>${p(q.eq)}</b></div><div>需要<i style="width:${q.need * 100}%"></i><b>${p(q.need)}</b></div></div><button type="button" class="solid" data-go="next" style="min-height:58px;width:100%;font-size:19px">${s.marks.length < n ? '下一題' : s.wrong.length ? `重考錯的 ${s.wrong.length} 題` : '看成績'}</button></div>` }
  }
  $('#pokerbody').innerHTML = `${table(s.over ? null : q)}<div>${side}${q && !s.over ? `<div class="rangebox"><div class="grid13" aria-hidden="true">${grid(q.range)}</div><p><b>對手的範圍，剩 ${q.range.length} 種組合</b>翻牌前是 ${q.open}，在這個牌面有頂對以上或強聽牌才全下。這是題目的假設，不是打法建議。</p></div>` : ''}</div>
  <div class="stats"><div><b>${st.n}</b>題</div><div><b>${st.n ? Math.round((st.ok / st.n) * 100) + '%' : '–'}</b>答對</div><div><b>${st.streak}</b>連對，最高 ${st.best}</div><div class="seg" role="group" aria-label="難度">${LEVELS.map(([t], i) => `<button type="button" data-lv="${i}" aria-pressed="${st.level === i}">${t}</button>`).join('')}</div></div>`
}

async function deal() {
  s.said = null; s.q = null
  if (s.redo) s.q = s.wrong.shift()
  else { renderDrill(); if (!next) prep(); const mine = s, q = await next; next = null; if (mine !== s) return; s.q = q; prep() }
  renderDrill()
}
function answer(call) {
  if (!s?.q || s.said !== null || s.over) return
  const ok = call === s.q.call; s.said = call; s.marks.push(ok)
  if (!ok) s.wrong.push(s.q)
  if (!s.redo) { // 重考不列入成績
    if (ok) s.score++
    update('hands', (h) => { h = { ...stats(), ...h }; h.n++; if (ok) { h.ok++; h.streak++; h.best = Math.max(h.best, h.streak) } else h.streak = 0; h.days = { ...h.days, [key()]: (h.days?.[key()] || 0) + 1 }; return h })
  }
  renderDrill(); $('[data-go]')?.focus({ preventScroll: true })
}
function go() {
  if (s.over) { s = fresh(); return deal() }
  const n = s.redo ? s.redoTotal : ROUND
  if (s.marks.length < n) return deal()
  if (s.wrong.length) { if (!s.redo) s.missed = s.wrong.length; s.redo = true; s.redoTotal = s.wrong.length; s.marks = []; return deal() }
  s.over = true; s.q = null; renderDrill()
}

export function wireDrill() {
  const box = $('#poker')
  box.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return
    if (t.dataset.a) answer(t.dataset.a === 'call'); else if (t.dataset.go) go()
    else if (t.dataset.lv) { update('hands', (h) => ({ ...stats(), ...h, level: +t.dataset.lv })); prep(); if (s.said === null && !s.redo && !s.over) deal() }
  })
  addEventListener('keydown', (e) => {
    if (!visible || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#dlg').open) return
    if (e.key === 'c') answer(true); else if (e.key === 'f') answer(false)
  })
  new IntersectionObserver(([e]) => { visible = e.isIntersecting }, { threshold: 0.4 }).observe(box)
  const hot = window.claude?.hot, begin = (d) => { s = d?.drill?.marks ? d.drill : fresh(); if (s.q || s.over) renderDrill(); else deal() }
  hot?.snapshot?.(() => ({ drill: s })); hot?.ready ? hot.ready(begin) : begin(hot?.data)
}
