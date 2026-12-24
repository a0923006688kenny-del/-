// 施工日誌：每完成一件，公園多一棵樹；有天數計畫的那件，每天多一層樓
import { $, $$, esc, key, toDate, roc, toast, dialog } from './ui.js'
import { state, update } from './store.js'

const blank = () => ({ items: [], log: {}, base: 0 })
const plan = (d) => d?.items.find((i) => i.plan)
export function progress(d) {
  if (!d) return { floors: 0, trees: 0, plan: null }
  const p = plan(d), days = Object.values(d.log), did = p ? days.filter((x) => x.includes(p.id)).length : 0
  return { plan: p, floors: p ? Math.min(p.plan, (d.base || 0) + did) : 0, did, trees: days.reduce((n, x) => n + x.length, 0) }
}
const back = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return key(d) }

export function renderLog() {
  const d = state.daily || blank(), today = key(), done = d.log[today] || [], p = progress(d)
  $('#logday').textContent = roc(toDate(today)) + (d.items.length ? `，做完 ${done.length} 件，還有 ${d.items.length - done.length} 件。每完成一件，公園就多一棵樹。` : '')
  const total = p.plan?.plan || 90, y = 236 - (p.floors / total) * 220
  $('#logbody').innerHTML = `<div>${d.items.map((it) => {
    const n = Object.values(d.log).filter((x) => x.includes(it.id)).length
    return `<button type="button" class="task" data-id="${esc(it.id)}" aria-pressed="${done.includes(it.id)}"><span class="o"><svg viewBox="0 0 24 24"><path d="M5 13l5 5L20 7"/></svg></span><span><b>${esc(it.name)}</b><small>${n ? `累計 ${n} 天` : '還沒開始'}</small></span><span class="dots" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i class="${(d.log[back(13 - i)] || []).includes(it.id) ? 'y' : ''}"></i>`).join('')}</span></button>`
  }).join('') || '<p class="none">還沒有項目。加幾件你每天想做的事。</p>'}
  <div class="under"><button type="button" class="link" id="edit">改項目</button>${p.plan ? '<button type="button" class="link" id="setbase">' + (p.floors ? '改天數' : '補上之前的天數') + '</button>' : ''}</div></div>
  ${p.plan ? `<div id="rise"><svg viewBox="0 0 96 240" role="img" aria-label="${esc(p.plan.name)} 蓋到第 ${p.floors} 層，共 ${total} 層"><g fill="none" stroke="var(--study)" stroke-width="1.2" stroke-dasharray="4 3"><path d="M20 ${y}V16H76V${y}"/>${Array.from({ length: 8 }, (_, i) => 236 - ((i + 1) * 220) / 9).filter((v) => v < y - 2).map((v) => `<path d="M20 ${v}H76"/>`).join('')}</g><rect x="20" y="${y}" width="56" height="${236 - y}" fill="var(--study)"/><g stroke="var(--bg)" stroke-width=".7">${Array.from({ length: p.floors }, (_, i) => `<path d="M20 ${236 - ((i + 1) * 220) / total}H76"/>`).join('')}</g><path d="M4 236H92" stroke="var(--ink)" stroke-width="2"/></svg>
  <div><strong>${p.floors}</strong><p class="big">層，滿 ${total} 層完工</p><p>${esc(p.plan.name)}，一天蓋一層。${p.floors >= total ? '已經封頂了。' : p.floors ? `照每天一層，還要 ${total - p.floors} 天封頂。` : '今天打勾就蓋第一層。之前已經背過的，按「補上之前的天數」。'}</p></div></div>` : ''}`
}

export function wireLog() {
  $('#logbody').addEventListener('click', (e) => {
    const t = e.target.closest('.task')
    if (t) {
      const id = t.dataset.id, k = key()
      update('daily', (d) => { d ||= blank(); const s = new Set(d.log[k] || []); s.has(id) ? s.delete(id) : s.add(id); if (s.size) d.log[k] = [...s]; else delete d.log[k]; return d })
      const d = state.daily, now = d.log[k] || []; if (now.includes(id) && d.items.every((i) => now.includes(i.id))) document.dispatchEvent(new Event('alldone'))
      $(`.task[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
    } else if (e.target.id === 'edit') editItems()
    else if (e.target.id === 'setbase') setBase()
  })
  // 開著過夜，日期要跟著換
  let seen = key(); setInterval(() => { if (key() !== seen) { seen = key(); renderLog() } }, 60000)
}

function setBase() {
  const p = progress(state.daily)
  dialog(`<form method="dialog"><h3>蓋到第幾天了？</h3><p>填你實際完成的天數，樓會直接長到那一層。之後每天打勾再往上加。</p>
    <label class="f">完成天數<input type="number" id="basen" class="num" min="0" max="${p.plan.plan}" value="${p.floors}" inputmode="numeric" required></label>
    <div class="end"><button type="button" class="btn" value="x">取消</button><button class="solid">存起來</button></div></form>`, (d) => {
    $('.btn', d).onclick = () => d.close()
    $('form', d).onsubmit = () => { const n = Math.max(0, Math.min(p.plan.plan, Math.round(+$('#basen').value || 0))); update('daily', (x) => ({ ...x, base: n - p.did })); toast(`大樓現在 ${n} 層`) }
  })
}

function editItems() {
  const items = (state.daily || blank()).items.map((i) => ({ ...i }))
  const row = (i) => `<div class="it"><input type="text" value="${esc(i.name)}" data-id="${esc(i.id)}" aria-label="項目名稱" maxlength="40"><button type="button" class="rm" aria-label="拿掉">×</button></div>`
  dialog(`<form method="dialog"><h3>每天要做的事</h3><div id="its" style="display:grid;gap:8px">${items.map(row).join('')}</div><button type="button" class="link" id="more" style="justify-self:start">加一件</button><p>拿掉項目不會砍樹，以前完成的紀錄都留著。</p>
    <div class="end"><button type="button" class="btn">取消</button><button class="solid">存起來</button></div></form>`, (d) => {
    $('.btn', d).onclick = () => d.close()
    $('#more', d).onclick = () => { $('#its', d).insertAdjacentHTML('beforeend', row({ id: 'i' + Date.now().toString(36), name: '' })); $$('#its input', d).at(-1).focus() }
    d.addEventListener('click', (e) => e.target.closest('.rm')?.closest('.it').remove())
    $('form', d).onsubmit = () => {
      const next = $$('#its input', d).map((i) => ({ ...items.find((x) => x.id === i.dataset.id), id: i.dataset.id, name: i.value.trim() })).filter((i) => i.name)
      update('daily', (x) => ({ ...(x || blank()), items: next }))
    }
  })
}
