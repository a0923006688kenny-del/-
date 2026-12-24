import { $, $$, esc, safeUrl, key, toDate, dayNo, roc, ZN, toast, dialog } from './ui.js'
import { state, link, onChange, start, saveBuilding, removeBuilding } from './store.js'
import { renderLog, wireLog, progress } from './log.js'
import { renderConsent, wireConsent } from './consent.js'
import { renderDrill, wireDrill } from './drill.js'
import { festival } from './street.js'

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const profile = () => state.profile || { name: document.title, roads: [] }
const newest = () => [...state.buildings].sort((a, b) => (a.date < b.date ? 1 : -1))[0]
let city = null, sel = null, days = [], today = dayNo(key()), playing = 0, introDone = false

/* ── 城市 ── */
const hero = $('#city')
async function boot() {
  let City
  try {
    ({ City } = await import('./city.js'))
    city = new City($('#scene'), { reduced, onPick: (id) => pick(id), onSky: ({ top, bot, dark }) => { hero.style.setProperty('--sky-top', top); hero.style.setProperty('--sky-bot', bot); hero.classList.toggle('dark', dark) } })
  } catch (e) { console.error(e); hero.style.height = 'auto'; hero.style.minHeight = '300px'; hero.classList.add('flat'); lists(); return }
  city.onFrame = overlay
  const newyear = () => { if (festival() === 'newyear' && city.live && city.fire.t < 0 && !reduced) city.show() }; setInterval(newyear, 9000)
  const size = () => { const w = hero.clientWidth, h = hero.clientHeight, narrow = w <= 620, t = $('#title').getBoundingClientRect(), b = hero.getBoundingClientRect(); city.resize(narrow ? [t.bottom - b.top + 40, 0, 262, 0] : w < 1000 ? [t.bottom - b.top - 10, 20, 96, 20] : [64, 40, 96, Math.min(300, w * 0.16)]) }
  new ResizeObserver(size).observe(hero); size(); document.fonts?.ready.then(size)
  feed()
}
function feed() { // 把資料交給城市
  if (!city) return
  const p = progress(state.daily), h = state.hands
  city.setData({ name: profile().name, roads: profile().roads || [], buildings: state.buildings.map((b) => ({ id: b.id, zone: b.zone in ZN ? b.zone : 'life', day: dayNo(b.date) })), floors: p.floors, trees: p.trees, hall: Math.min(14, Math.floor((h?.ok || 0) / 10)) })
  if (!introDone && state.buildings.length && (link.mode === 'local' || link.loaded)) { introDone = true; if (reduced) { city.setDay(today); choose() } else play() }
}
function choose() { const n = newest(); if (n && !sel) pick(n.id) }

function timeline() {
  today = dayNo(key()); days = state.buildings.map((b) => dayNo(b.date)).sort((a, b) => a - b)
  const first = Math.min(days[0] ?? today, today - 7) - 2, w = $('#when'), n = Math.max(6, Math.min(26, Math.ceil((today - first) / 7)))
  const atEnd = +w.value >= +w.max || !introDone
  w.min = first; w.max = today; if (atEnd && !playing) w.value = today
  const size = (today - first + 1) / n, c = Array(n).fill(0); for (const d of days) if (d >= first && d <= today) c[Math.min(n - 1, Math.floor((d - first) / size))]++
  const top = Math.max(...c, 1); $('#weeks').innerHTML = c.map((v, i) => `<i style="height:${(v / top) * 100}%" data-d="${first + i * size}"></i>`).join('')
  mark()
}
function mark() {
  const v = +$('#when').value, d = new Date(v * 864e5), n = days.filter((x) => x <= v).length
  $$('#weeks i').forEach((i) => i.classList.toggle('on', +i.dataset.d <= v))
  $('#count').innerHTML = `<b>${n} 棟</b>${v === today ? '今天' : `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`}`
  $('#when').setAttribute('aria-valuetext', `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}，${n} 棟`)
}
function scrub(v) { $('#when').value = v; mark(); city?.setDay(v) }
function play() {
  street(false); cancelAnimationFrame(playing); const a = +$('#when').min, t0 = performance.now(), dur = 5200; pick(null); city.home()
  for (const o of city.b.values()) if (o.id[0] !== '@') { o.cur = 0 }
  const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / dur)); scrub(Math.round(a + (today - a) * k)); if (k < 1) playing = requestAnimationFrame(step); else { playing = 0; setTimeout(choose, 500) } }
  playing = requestAnimationFrame(step)
}

function street(on) { // 在空中和街上之間切換
  if (!city || city.walking === on) return
  if (on) { cancelAnimationFrame(playing); if (playing) { playing = 0; scrub(today) } city.enter(); pick(null) } else city.leave()
  hero.classList.toggle('walk', on); $('#walk').textContent = on ? '回到空中' : '走進街上'
  $('#zin').setAttribute('aria-label', on ? '往前走' : '拉近'); $('#zout').setAttribute('aria-label', on ? '往後退' : '拉遠')
}
let showing = 0
function celebrate() { // 天色暗下來放一場煙火，放完還原
  if (!city) return
  street(false); pick(null); hero.scrollIntoView(); clearTimeout(showing); city.setLight('night'); city.show()
  showing = setTimeout(() => city.setLight($('#light [aria-pressed=true]').dataset.l), 9000)
}

function poster() { // 桌布：照現在看到的角度
  if (!city) return
  let kind = hero.clientWidth <= 620 ? 'phone' : 'wide', light = city.mode === 'now' ? (city.night > 0.6 ? 'night' : 'am') : city.mode, file = null, src = '', save = null
  window.claude?.use?.('downloads').then((x) => { save = x }, () => {})
  const K = { phone: '手機', wide: '電腦' }, L = { am: '白天', dusk: '黃昏', night: '夜晚', ...(city.wk ? {} : { party: '煙火' }) } // 在街上煙火會被樓擋住
  const seg = (o, name, label) => `<div class="seg" role="group" aria-label="${label}">${Object.entries(o).map(([v, t]) => `<button type="button" data-${name}="${v}">${t}</button>`).join('')}</div>`
  dialog(`<form method="dialog" class="poster"><h3>存成桌布</h3><div class="shot"><img alt="桌布預覽"></div>${seg(K, 'kind', '尺寸')}${seg(L, 'light', '光線')}<p id="pmsg" aria-live="polite"></p><div class="end"><button class="btn">關掉</button><button type="button" class="solid">存圖</button></div></form>`, (d) => {
    const msg = $('#pmsg', d), hold = '在圖上長按（電腦按右鍵）也能存。'
    const draw = () => {
      $$('[data-kind]', d).forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === kind)); $$('[data-light]', d).forEach((b) => b.setAttribute('aria-pressed', b.dataset.light === light))
      const c = city.photo(kind, light), mine = (file = {}), name = `${profile().name}-${L[light]}-${K[kind]}.jpg`
      msg.textContent = `${c.width} × ${c.height}，照你剛才看的角度。${hold}`
      c.toBlob((blob) => { if (file !== mine || !blob) return; Object.assign(mine, { filename: name, data: blob }); URL.revokeObjectURL(src); $('img', d).src = src = URL.createObjectURL(blob) }, 'image/jpeg', 0.92)
    }
    d.addEventListener('close', () => { URL.revokeObjectURL(src); file = null }, { once: true })
    $('form', d).onclick = (e) => { const { kind: k, light: l } = e.target.dataset; if (k) kind = k; if (l) light = l; if (k || l) draw() }
    $('.solid', d).onclick = async () => {
      if (!file?.data) return
      if (save) try { await save.save(file); msg.textContent = '存好了。' } catch (e) { msg.textContent = e?.code === 'declined' ? '沒有存。' : `這裡存不了檔案。${hold}` }
      else if (link.mode === 'local') Object.assign(document.createElement('a'), { href: src, download: file.filename }).click()
      else msg.textContent = `這裡存不了檔案。${hold}`
    }
    draw()
  })
}

const SPECIAL = {
  '@tower': () => { const p = progress(state.daily); return { zone: 'study', title: p.plan ? `${p.plan.name}：蓋到 ${p.floors} 層` : '還沒開工的大樓', meta: p.plan ? `滿 ${p.plan.plan} 層完工，虛線是還沒蓋的` : '在日誌加一件有天數的事', to: '#log', act: '去日誌打勾' } },
  '@hall': () => ({ zone: 'life', title: '撲克館', meta: `答對 ${state.hands?.ok || 0} 題，每 10 題加蓋一層`, to: '#poker', act: '去牌桌練習' }),
}
function pick(id, fly) {
  if (fly) street(false)
  sel = id; if (city) city.hold = !!id; city?.select(id, fly); const c = $('#card'), b = state.buildings.find((x) => x.id === id), sp = SPECIAL[id]?.()
  if (!b && !sp) { sel = null; c.hidden = true; $('#leader').style.visibility = 'hidden'; if (id === null && !fly) city?.home(); return }
  const x = sp || { zone: b.zone, title: b.title, meta: [ZN[b.zone], b.kind, b.date.replaceAll('-', '/')].filter(Boolean).join('　') }, url = safeUrl(b?.url)
  c.innerHTML = `<button type="button" class="x" aria-label="關掉">×</button><h3>${esc(x.title)}</h3><p><span class="z" style="background:var(--${esc(x.zone)})"></span>${esc(x.meta)}</p><div class="row">${sp ? `<a href="${x.to}">${x.act}</a>` : `${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">打開</a>` : ''}<button type="button" class="link" data-edit>改資料</button>`}</div>`
  c.dataset.side = (city?.project(id)?.[0] ?? 0) < hero.clientWidth * 0.5 && hero.clientWidth > 1000 ? 'l' : 'r'
  c.hidden = false; $('#leader').style.visibility = ''; $('.x', c).onclick = () => pick(null); if (b) $('[data-edit]', c).onclick = () => form(b)
  city?.kick()
}
function overlay() { // 標籤和說明卡跟著模型走
  const W = hero.clientWidth, H = hero.clientHeight, narrow = W <= 620
  hero.classList.toggle('near', city.want.zoom < 0.85) // 拉近時標題會蓋在樓上，先收起來
  signs(W)
  for (const t of $$('#tags button')) { const q = city.zoneAt(t.dataset.z), w = t.offsetWidth; if (!q) continue; t.style.transform = `translate(${Math.max(8, Math.min(W - w - 8, q[0] - w / 2))}px,${q[1] - 14}px)`; t.style.visibility = q[1] < 60 || q[1] > H - 110 || city.want.zoom < 0.7 ? 'hidden' : '' }
  const c = $('#card'), l = $('#leader path'); if (c.hidden || !sel) return
  const q = city.project(sel); if (!q) return
  // 說明卡固定在底板外的空位，用引線指到樓頂，不擋住城市
  const w = c.offsetWidth, h = c.offsetHeight, edge = parseFloat(getComputedStyle($('#time')).right), x = narrow ? 16 : c.dataset.side === 'l' ? edge : W - w - edge, y = H - h - (narrow ? 148 : 108)
  c.style.transform = `translate(${x}px,${y}px)`
  const ex = Math.max(x + 20, Math.min(x + w - 20, q[0]))
  l.setAttribute('d', q[1] < y - 6 ? `M${ex} ${y}V${Math.max(q[1], y - 26)}L${q[0]} ${q[1]}` : '')
  $('#leader circle').setAttribute('cx', q[0]); $('#leader circle').setAttribute('cy', q[1])
}

function signs(W) { // 街上的招牌，近的先放，疊到的不放
  const box = $('#signs'), list = city.wk === 1 ? city.signs(W <= 620 ? 4 : 6) : [], put = []
  while (box.children.length < list.length) box.append(Object.assign(document.createElement('button'), { type: 'button' }))
  Array.from(box.children).forEach((e, i) => {
    const s = list[i], b = s && state.buildings.find((x) => x.id === s.id); if (!b || !s.ok) { e.style.visibility = 'hidden'; return }
    if (e.dataset.id !== s.id) { e.dataset.id = s.id; e.textContent = b.title; e.style.setProperty('--c', `var(--${b.zone in ZN ? b.zone : 'life'})`) }
    const w = e.offsetWidth, h = e.offsetHeight, x = Math.max(8, Math.min(W - w - 8, s.x - w / 2)), y = Math.max(16, s.y - h), hit = s.x < 0 || s.x > W || put.some((p) => x < p[0] + p[2] + 6 && p[0] < x + w + 6 && y < p[1] + p[3] + 6 && p[1] < y + h + 6)
    e.style.visibility = hit ? 'hidden' : 'visible'; if (hit) return
    put.push([x, y, w, h]); e.style.transform = `translate(${x}px,${y}px)`
  })
}

/* ── 清單 ── */
function lists() {
  const word = $('#q').value.trim().toLowerCase(), bs = [...state.buildings].sort((a, b) => (a.date < b.date ? 1 : -1)), n = bs.length
  const first = bs.at(-1)?.date
  $('#name').textContent = profile().name
  const say = n ? `從 ${toDate(first).getMonth() + 1} 月到現在，你用 Claude 做了 ${n} 件東西。|一件蓋一棟，點樓就能打開。` : link.mode === 'cloud' && link.loaded ? '這塊地還是素地。在下面的清單蓋第一棟。' : '每做完一件事，就在這裡蓋一棟樓。'
  $('#lead').innerHTML = (hero.classList.contains('flat') ? say.replace('，點樓就能打開', '') + '|這台裝置畫不出 3D，下面的清單一樣能用。' : say).split('|').map((t) => `<span>${esc(t)}</span>`).join('')
  $('#workslead').textContent = n ? `${n} 棟，日期是最後一次更新。按右邊的圖示，回到城市看它在哪。` : '還沒有建物。'
  const zones = ['work', 'study', 'tool', 'life', 'park'], hit = bs.filter((b) => !word || `${b.title} ${ZN[b.zone]} ${b.kind}`.toLowerCase().includes(word))
  $('#list').innerHTML = zones.map((z) => { const l = hit.filter((b) => b.zone === z); return l.length ? `<div class="zone" style="--c:var(--${z})"><h3><i></i>${ZN[z]}<b>${l.length}</b></h3>${l.map((b) => { const u = safeUrl(b.url); return `<div class="item">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(b.title)}</a>` : `<span class="n">${esc(b.title)}</span>`}<time datetime="${esc(b.date)}">${toDate(b.date).getMonth() + 1}/${toDate(b.date).getDate()}</time><button type="button" data-see="${esc(b.id)}" aria-label="在城市裡看「${esc(b.title)}」"><svg viewBox="0 0 24 24"><path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.500C5 14.900 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.400"/></svg></button></div>` }).join('')}</div>` : '' }).join('') || `<p class="none">${word ? '找不到，換個字試試。' : ''}</p>`
  $('#tags').innerHTML = zones.slice(0, 4).filter((z) => bs.some((b) => b.zone === z)).map((z) => `<button type="button" data-z="${z}" aria-pressed="${city?.zone === z}">${ZN[z]}<b>${bs.filter((b) => b.zone === z).length}</b></button>`).join('')
  city?.kick()
}
function sheet() {
  const where = link.mode === 'cloud' ? '你的 Claude 帳號，只有你讀得到' : link.mode === 'local' ? '這台裝置（沒接到雲端）' : '連線中'
  $('#sheet').innerHTML = [['圖名', profile().name], ['日期', roc(new Date()).replace(/（.*/, '')], ['建物', `${state.buildings.length} 棟`], ['資料存在', link.note || where]].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')
}

function form(b) {
  const o = b || { title: '', url: '', zone: 'work', date: key(), kind: '' }
  dialog(`<form method="dialog"><h3>${b ? '改這棟的資料' : '蓋一棟新的'}</h3>
    <label class="f">名稱<input type="text" id="ftitle" value="${esc(o.title)}" required maxlength="120"></label>
    <label class="f">連結（可不填，要 https 開頭）<input type="url" id="furl" value="${esc(o.url)}" pattern="https://.*"></label>
    <div class="two2"><label class="f">分區<select id="fzone">${['work', 'study', 'tool', 'life'].concat(o.zone === 'park' ? 'park' : []).map((z) => `<option value="${z}"${z === o.zone ? ' selected' : ''}>${ZN[z]}</option>`).join('')}</select></label><label class="f">日期<input type="date" id="fdate" value="${esc(o.date)}" max="${key()}" required></label></div>
    <div class="end">${b ? '<button type="button" class="link" id="raze">拆掉</button>' : ''}<button type="button" class="btn">取消</button><button class="solid">${b ? '存起來' : '開工'}</button></div></form>`, (d) => {
    $('.btn', d).onclick = () => d.close()
    $('form', d).onsubmit = async () => {
      const id = await saveBuilding({ ...o, title: $('#ftitle').value.trim(), url: $('#furl').value.trim(), zone: $('#fzone').value, date: $('#fdate').value })
      scrub(today); hero.scrollIntoView(); setTimeout(() => pick(id, true), 350)
    }
    if (b) $('#raze', d).onclick = () => { d.close(); pick(null); removeBuilding(b.id); toast(`拆掉「${b.title.slice(0, 14)}${b.title.length > 14 ? '…' : ''}」`, '復原', () => saveBuilding(b)) }
  })
}

/* ── 接線 ── */
$('#light').innerHTML = [['now', '現在'], ['am', '白天'], ['dusk', '黃昏'], ['night', '夜晚']].map(([v, t]) => `<button type="button" data-l="${v}" aria-pressed="${v === 'now'}">${t}</button>`).join('')
$('#light').onclick = (e) => { const v = e.target.dataset.l; if (v) { city.setLight(v); $$('#light button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.l === v)) } }
setInterval(() => { if (city?.mode === 'now') city.setLight('now') }, 300000)
$('#zin').onclick = () => city.nudge(0.75); $('#zout').onclick = () => city.nudge(1.33)
$('#play').onclick = play
$('#walk').onclick = () => street(!city.walking)
$('#shot').onclick = poster
$('#signs').onclick = (e) => { const t = e.target.closest('button'); if (t) pick(t.dataset.id) }
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#dlg').open) street(false) })
document.addEventListener('alldone', () => toast('今天的都做完了', city && '放煙火', celebrate))
$('#when').oninput = (e) => { cancelAnimationFrame(playing); playing = 0; mark(); city?.setDay(+e.target.value) }
$('#tags').onclick = (e) => { const t = e.target.closest('button'); if (!t) return; const z = city.zone === t.dataset.z ? null : t.dataset.z; pick(null); city.pickZone(z); $$('#tags button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.z === z)) }
$('#q').oninput = lists; $('#add').onclick = () => form()
$('#list').onclick = (e) => { const t = e.target.closest('[data-see]'); if (t) { cancelAnimationFrame(playing); playing = 0; scrub(today); hero.scrollIntoView(); pick(t.dataset.see, true) } }
const spy = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) $$('nav a').forEach((a) => a.classList.toggle('on', a.hash === '#' + e.target.id)) }, { rootMargin: '-45% 0px -50%' })
$$('#city,main>section').forEach((x) => spy.observe(x))

const paint = { profile: () => { lists(); sheet(); feed() }, buildings: () => { timeline(); lists(); sheet(); feed(); if (sel && !SPECIAL[sel]) pick(sel) }, daily: () => { renderLog(); feed(); if (sel === '@tower') pick(sel) }, hands: () => { renderDrill(); feed(); if (sel === '@hall') pick(sel) }, cases: renderConsent, link: sheet }
onChange((w) => (w === 'all' ? Object.values(paint).forEach((f) => f()) : paint[w]?.()))
Object.values(paint).forEach((f) => f())
wireLog(); wireConsent(); wireDrill(); boot(); start()
