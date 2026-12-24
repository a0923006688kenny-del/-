export const $ = (s, r = document) => r.querySelector(s)
export const $$ = (s, r = document) => [...r.querySelectorAll(s)]
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const safeUrl = (u) => (/^https:\/\//i.test(u || '') ? u : '')
export const DAY = 864e5
export const key = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const toDate = (k) => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d) }
export const dayNo = (k) => Math.round(Date.UTC(...String(k).split('-').map((v, i) => Number(v) - (i === 1 ? 1 : 0))) / DAY)
export const roc = (d) => `${d.getFullYear() - 1911} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日（${'日一二三四五六'[d.getDay()]}）`
export const ZN = { work: '工作', study: '課業', tool: '工具', life: '生活', park: '公園' }

let tid
export function toast(text, action, fn) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`
  if (action) $('button', t).onclick = () => { fn(); t.classList.remove('on') }
  t.classList.add('on'); clearTimeout(tid); tid = setTimeout(() => t.classList.remove('on'), action ? 7000 : 3200)
}
export function dialog(html, wire) {
  const d = $('#dlg'); d.innerHTML = html; wire(d); d.showModal()
  d.onclick = (e) => { if (e.target === d) d.close() }
}
