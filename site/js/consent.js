// 共有土地多數決試算（畫面）
import { $, $$, esc, toast, dialog } from './ui.js'
import { state, update } from './store.js'
import { judge, parsePaste, num, show, toShare } from './share-calc.js'

const SAMPLE = () => ({ name: '假設案例', area: '1200', sample: true, rows: [['甲', 1, 4, 'y'], ['乙', 1, 4, 'y'], ['丙', 1, 6, '?'], ['丁', 1, 6, '?'], ['戊', 1, 6, 'n']].map(([n, a, b, s]) => ({ n, a: String(a), b: String(b), s })) })
const LAW = 'https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0060001&flno=34-1'
const all = () => state.cases || { cur: 0, list: [SAMPLE()] }
const cur = () => { const c = all(); return c.list[c.cur] || c.list[0] }
const pct = (f) => (num(f) * 100).toFixed(2).replace(/\.?0+$/, '') + '%'
const m2 = (v) => v.toLocaleString('zh-TW', { maximumFractionDigits: 2 })
const edit = (fn) => update('cases', (c) => { c ||= all(); const k = c.list[c.cur] || c.list[0]; fn(k, c); delete k.sample; return c })
let drawn = ''

export function renderConsent() {
  const c = all(), k = cur(), shape = JSON.stringify([c.cur, c.list.map((x) => x.name), k.rows.length])
  // 正在打字時只更新結果，不重畫輸入框
  if (shape !== drawn || !$('#consentbody').contains(document.activeElement)) {
    drawn = shape
    $('#consentbody').innerHTML = `<div>
      <div class="casebar"><label class="f">案名<input type="text" id="cname" value="${esc(k.name)}" maxlength="60"></label><label class="f">土地面積（㎡，可不填）<input type="text" id="carea" class="num" inputmode="decimal" value="${esc(k.area)}"></label><button type="button" class="btn" id="paste">從清冊貼上</button></div>
      <div id="owners">${k.rows.map(row).join('')}</div>
      <div class="under"><button type="button" class="link" id="addrow">加一位</button>${c.list.length > 1 ? `<button type="button" class="link" id="swap">換案子（共 ${c.list.length} 件）</button>` : ''}<button type="button" class="link" id="newcase">開新案</button><button type="button" class="link" id="delcase">清掉這案</button></div>
    </div><div id="verdict" aria-live="polite"></div>`
  }
  result(k)
}
const row = (r, i) => `<div class="own" data-i="${i}"><input type="text" class="n" value="${esc(r.n)}" placeholder="共有人" aria-label="第 ${i + 1} 位共有人" maxlength="40"><input type="text" class="num a" inputmode="numeric" value="${esc(r.a)}" aria-label="持分分子"><span class="sl">/</span><input type="text" class="num b" inputmode="numeric" value="${esc(r.b)}" aria-label="持分分母"><div class="seg" role="group" aria-label="態度">${[['y', '同意'], ['?', '未定'], ['n', '反對']].map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${r.s === v}">${t}</button>`).join('')}</div><button type="button" class="del" aria-label="刪掉這位">×</button><span class="m2"></span></div>`

function result(k) {
  const j = judge(k.rows), v = $('#verdict'), names = (l) => l.map((r) => `「${r.name}」`).join('、')
  const area = parseFloat(String(k.area).replace(/,/g, ''))
  $$('.own').forEach((el, i) => {
    const r = k.rows[i], f = r && toShare(r.a, r.b); el.classList.toggle('bad', !f)
    $('.m2', el).textContent = !f ? '持分還沒填好' : area > 0 ? `${pct(f)}，${m2(num(f) * area)} ㎡（${m2(num(f) * area * 0.3025)} 坪）` : pct(f)
  })
  let head, why
  if (!j.total) { head = '先填共有人和持分'; why = '' }
  else if (j.pass) {
    head = '過了，可以走多數決'
    why = j.pass === 'share' ? `同意的持分 ${pct(j.share)}，超過三分之二，人數不用算。` : `同意 ${j.yes.length} 人，超過 ${j.total} 人的一半；持分 ${pct(j.share)}，也過半。`
  } else if (j.next) {
    head = `還差 <em>${j.next.pick.length} 人</em>，先談${esc(names(j.next.pick))}`
    why = `談下來以後，同意的有 ${j.next.heads} 人、持分 ${pct(j.next.share)}，${j.next.by === 'share' ? '超過三分之二，人數不用算。' : '人數和持分都過半。'}`
  } else if (j.hard) {
    const need = j.hard.pick.filter((r) => r.s === 'n')
    head = `未定的全談成也不夠，要回頭談<em>${esc(names(need))}</em>`; why = `要 ${esc(names(j.hard.pick))} 都同意，持分才會到 ${pct(j.hard.share)}。`
  } else { head = '目前湊不到門檻'; why = '持分加總不足，先核對謄本的權利範圍。' }
  const bar = (t, val, w, more, marks) => `<div class="meter"><div class="t"><span>${t}</span><span>${val}</span></div><div class="b"><i style="width:${w}%"></i><i class="m" style="left:${w}%;width:${more}%"></i>${marks.map(([p]) => `<u style="left:${p}%"></u>`).join('')}</div><div class="k">${marks.map(([p, l]) => `<span style="left:${p}%">${l}</span>`).join('')}</div></div>`
  const nx = j.next, T = j.total || 1, sh = Math.min(100, num(j.share) * 100)
  v.className = j.pass ? 'pass' : ''
  v.innerHTML = `<h3>${head}</h3>${why ? `<p style="margin-top:12px">${why}</p>` : ''}
    ${bar('同意人數', `${j.yes.length} / ${j.total}`, (j.yes.length / T) * 100, nx ? ((nx.heads - j.yes.length) / T) * 100 : 0, [[50, '要超過一半']])}
    ${bar('同意持分', pct(j.share), sh, nx ? Math.max(0, num(nx.share) * 100 - sh) : 0, [[50, '一半'], [200 / 3, '三分之二']])}
    ${j.total && j.gap ? `<p class="warn">權利範圍加起來是 ${show(j.sum)}，${j.gap < 0 ? '不到' : '超過'} 1。有人漏填或填錯，先對謄本。</p>` : ''}
    <div class="why"><p>規則：同意的人數過半，而且持分合計過半；持分合計超過三分之二，就不算人數。適用處分、變更，和設定地上權、農育權、不動產役權或典權（<a href="${LAW}" target="_blank" rel="noopener">土地法第 34 條之 1</a>第 1 項）。</p><p>過了門檻，還是要事先書面通知其他共有人（第 2 項）。公同共有、共有人過世還沒辦繼承的，這裡沒有算。</p>${k.sample ? '<p>上面是假設案例，改掉任何一格就變成你的案子。</p>' : ''}</div>`
}

export function wireConsent() {
  const box = $('#consentbody')
  box.addEventListener('input', (e) => {
    const t = e.target, i = +t.closest('.own')?.dataset.i
    if (t.id === 'cname') edit((k) => { k.name = t.value }); else if (t.id === 'carea') edit((k) => { k.area = t.value })
    else if (i >= 0) { const f = t.classList.contains('n') ? 'n' : t.classList.contains('a') ? 'a' : 'b'; edit((k) => { k.rows[i][f] = t.value }) }
  })
  box.addEventListener('click', (e) => {
    const t = e.target, i = +t.closest('.own')?.dataset.i
    if (t.dataset.v) { edit((k) => { k.rows[i].s = t.dataset.v }); $$('.seg button', t.closest('.own')).forEach((b) => b.setAttribute('aria-pressed', b === t)) }
    else if (t.classList.contains('del')) { const old = cur().rows[i]; t.blur(); edit((k) => { k.rows.splice(i, 1) }); toast(`拿掉「${old.n || `第 ${i + 1} 位`}」`, '復原', () => { edit((k) => { k.rows.splice(i, 0, old) }) }) }
    else if (t.id === 'addrow') { edit((k) => { k.rows.push({ n: '', a: '', b: k.rows.at(-1)?.b || '', s: '?' }) }); $$('.own .n').at(-1).focus() }
    else if (t.id === 'newcase') { t.blur(); update('cases', (c) => { c ||= all(); c.list.push({ name: `案子 ${c.list.length + 1}`, area: '', rows: [{ n: '', a: '', b: '', s: '?' }] }); c.cur = c.list.length - 1; return c }) }
    else if (t.id === 'swap') { t.blur(); update('cases', (c) => ({ ...c, cur: (c.cur + 1) % c.list.length })) }
    else if (t.id === 'delcase') { t.blur(); const old = JSON.parse(JSON.stringify(all())); update('cases', (c) => { c ||= all(); c.list.splice(c.cur, 1); if (!c.list.length) c.list.push({ name: '新案', area: '', rows: [{ n: '', a: '', b: '', s: '?' }] }); c.cur = 0; return c }); toast('清掉了', '復原', () => update('cases', () => old)) }
    else if (t.id === 'paste') dialog(`<form method="dialog"><h3>從清冊貼上</h3><p>一行一位，要有姓名和權利範圍。Excel 直接複製兩欄貼過來就行，看得懂 1/4、4分之1、全部。</p><textarea id="ptext" rows="8" placeholder="王先生　1/4&#10;李小姐　4分之1" aria-label="清冊內容"></textarea><p id="pn"></p><div class="end"><button type="button" class="btn">取消</button><button class="solid" disabled>放進來</button></div></form>`, (d) => {
      let rows = []; const ok = $('.solid', d); $('.btn', d).onclick = () => d.close()
      $('#ptext', d).oninput = (ev) => { rows = parsePaste(ev.target.value); ok.disabled = !rows.length; $('#pn', d).textContent = ev.target.value.trim() ? `讀到 ${rows.length} 位` : '' }
      $('form', d).onsubmit = () => { const old = cur().rows; edit((k) => { k.rows = rows }); drawn = ''; renderConsent(); toast(`放進 ${rows.length} 位，態度先設未定`, '復原', () => { edit((k) => { k.rows = old }); drawn = ''; renderConsent() }) }
    })
  })
}
