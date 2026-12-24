// 共有土地多數決試算（畫面）
import { $, $$, esc, toast, dialog } from './ui.js'
import { state, update } from './store.js'
import { due, judge, parsePaste, num, show, toPrice, toShare } from './share-calc.js'

const SAMPLE = () => ({ name: '假設案例', area: '1200', sample: true, rows: [['甲', 1, 4, 'y'], ['乙', 1, 4, 'y'], ['丙', 1, 6, '?'], ['丁', 1, 6, '?'], ['戊', 1, 6, 'n']].map(([n, a, b, s]) => ({ n, a: String(a), b: String(b), s })) })
const LAW = 'https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0060001&flno=34-1'
// 條文原文，2026-12-25 從全國法規資料庫讀的（土地法，民國 113 年 8 月 7 日修正）
const TEXT = ['共有土地或建築改良物，其處分、變更及設定地上權、農育權、不動產役權或典權，應以共有人過半數及其應有部分合計過半數之同意行之。但其應有部分合計逾三分之二者，其人數不予計算。', '共有人依前項規定為處分、變更或設定負擔時，應事先以書面通知他共有人；其不能以書面通知者，應公告之。', '第一項共有人，對於他共有人應得之對價或補償，負連帶清償責任。於為權利變更登記時，並應提出他共有人已為受領或為其提存之證明。其因而取得不動產物權者，應代他共有人申請登記。', '共有人出賣其應有部分時，他共有人得以同一價格共同或單獨優先承購。', '前四項規定，於公同共有準用之。', '依法得分割之共有土地或建築改良物，共有人不能自行協議分割者，任何共有人得申請該管直轄市、縣（市）地政機關調處，不服調處者，應於接到調處通知後十五日內向司法機關訴請處理，屆期不起訴者，依原調處結果辦理之。']
const all = () => state.cases || { cur: 0, list: [SAMPLE()] }
const cur = () => { const c = all(); return c.list[c.cur] || c.list[0] }
const pct = (f) => (num(f) * 100).toFixed(2).replace(/\.?0+$/, '') + '%'
const ntd = (v) => v.toLocaleString('zh-TW')
const few = (l, max = 3) => (l.length > max ? `${l.slice(0, max).map((r) => `「${r.name}」`).join('、')}等 ${l.length} 位` : l.map((r) => `「${r.name}」`).join('、'))
const m2 = (v) => v.toLocaleString('zh-TW', { maximumFractionDigits: 2 })
const edit = (fn) => update('cases', (c) => { c ||= all(); const k = c.list[c.cur] || c.list[0]; fn(k, c); delete k.sample; return c })
let drawn = ''

export function renderConsent() {
  const c = all(), k = cur(), shape = JSON.stringify([c.cur, c.list.map((x) => x.name), k.rows.length])
  // 正在打字時只更新結果，不重畫輸入框
  if (shape !== drawn || !$('#consentbody').contains(document.activeElement)) {
    drawn = shape
    $('#consentbody').innerHTML = `<div>
      <div class="casebar"><label class="f">案名<input type="text" id="cname" value="${esc(k.name)}" maxlength="60"></label><label class="f">土地面積（㎡，可不填）<input type="text" id="carea" class="num" inputmode="decimal" value="${esc(k.area)}"></label><label class="f">總價（元，可不填）<input type="text" id="cprice" class="num" inputmode="numeric" value="${esc(k.price)}"></label><button type="button" class="btn" id="paste">從清冊貼上</button></div>
      <div id="owners">${k.rows.map(row).join('')}</div>
      <div class="under"><button type="button" class="link" id="addrow">加一位</button>${c.list.length > 1 ? `<button type="button" class="link" id="swap">換案子（共 ${c.list.length} 件）</button>` : ''}<button type="button" class="link" id="newcase">開新案</button><button type="button" class="link" id="delcase">清掉這案</button></div>
    </div><div id="verdict" aria-live="polite"></div>
    <div id="after"></div>
    <details class="law"><summary>看土地法第 34 條之 1 原文</summary><ol>${TEXT.map((t) => `<li>${t}</li>`).join('')}</ol><p>民國 113 年 8 月 7 日修正的版本，2026 年 12 月 25 日從<a href="${LAW}" target="_blank" rel="noopener">全國法規資料庫</a>讀的。寫進契約或公文前，再點進去看一次有沒有新修正。</p></details>`
  }
  result(k)
}
const row = (r, i) => `<div class="own" data-i="${i}"><input type="text" class="n" value="${esc(r.n)}" placeholder="共有人" aria-label="第 ${i + 1} 位共有人" maxlength="40"><input type="text" class="num a" inputmode="numeric" value="${esc(r.a)}" aria-label="持分分子"><span class="sl">/</span><input type="text" class="num b" inputmode="numeric" value="${esc(r.b)}" aria-label="持分分母"><div class="seg" role="group" aria-label="態度">${[['y', '同意'], ['?', '未定'], ['n', '反對']].map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${r.s === v}">${t}</button>`).join('')}</div><button type="button" class="del" aria-label="刪掉這位">×</button><span class="m2"></span></div>`

function result(k) {
  const j = judge(k.rows), v = $('#verdict'), names = (l) => l.map((r) => `「${r.name}」`).join('、')
  const area = parseFloat(String(k.area).replace(/,/g, ''))
  $$('.own').forEach((el, i) => {
    const r = k.rows[i], f = r && toShare(r.a, r.b); el.classList.toggle('bad', !f)
    el.classList.toggle('key', !!j.firm?.key.some((x) => x.i === i))
    $('.m2', el).textContent = !f ? '持分還沒填好' : area > 0 ? `${pct(f)}，${m2(num(f) * area)} ㎡（${m2(num(f) * area * 0.3025)} 坪）` : pct(f)
  })
  let head, why
  if (!j.total) { head = '先填共有人和持分'; why = '' }
  else if (j.all) { head = '全部的人都同意，不用走多數決'; why = '以後有人反悔，把那一位改成「反對」，會馬上告訴你還過不過。' }
  else if (j.pass) {
    const { key, least, more } = j.firm
    head = key.length ? (key.length === j.yes.length && key.length > 2 ? '過了，但少一位就不過' : `過了，但${esc(few(key))}反悔就不過`) : '過了，少一個人也還是過'
    why = j.pass === 'share' ? `同意的持分 ${pct(j.share)}，超過三分之二，人數不用算。` : `同意 ${j.yes.length} 人，超過 ${j.total} 人的一半；持分 ${pct(j.share)}，也過半。`
    why += key.length ? (more ? `再談成${esc(few(more))}，就不怕任何一個人反悔。` : j.open.length ? '未定的全部談成，還是少不了。' : '') : `要 ${least} 個人一起反悔才會不過。`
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
    <div class="why"><p>規則：同意的人數過半，而且持分合計過半；持分合計超過三分之二，就不算人數。適用處分、變更，和設定地上權、農育權、不動產役權或典權（<a href="${LAW}" target="_blank" rel="noopener">土地法第 34 條之 1</a>第 1 項）。</p><p>過了門檻，還是要事先書面通知其他共有人（第 2 項）。公同共有準用前四項（第 5 項），但這裡只算分別共有。共有人過世還沒辦繼承的，也沒有算。</p>${k.sample ? '<p>上面是假設案例，改掉任何一格就變成你的案子。</p>' : ''}</div>`
  after(k, j)
}

// 過門檻以後：照條文還要通知誰、付誰錢
function after(k, j) {
  const box = $('#after'), price = toPrice(k.price), at = document.activeElement?.dataset?.k
  const bad = String(k.price ?? '').trim() && !price ? '<p class="warn">總價只能填整數的元，例如 12000000。</p>' : ''
  if (!j.pass || j.all) { box.innerHTML = bad; return }
  const F0 = j.rest.map((r) => ({ ...r, row: k.rows[r.i], d: price && due(r.f, price) })), sum = F0.reduce((t, r) => t + (r.d || 0n), 0n)
  const chip = (r, f, t) => `<button type="button" class="chip" data-k="${f}${r.i}" data-f="${f}" data-r="${r.i}" aria-pressed="${!!r.row[f]}">${t}</button>`
  const n = F0.filter((r) => r.row.w).length, p = F0.filter((r) => r.row.p).length
  box.innerHTML = `${bad}<h3>動手前，沒同意的 ${F0.length} 位都要顧到</h3>
    <ol class="todo"><li><b>先書面通知</b>處分、變更或設定負擔前就要通知。沒辦法書面通知的，要公告（第 2 項）。</li><li><b>付清或提存</b>他們應得的錢，同意的人要連帶負責。辦登記時要附他們已經領走、或已經提存的證明（第 3 項）。</li><li><b>留意優先承購</b>有人只賣自己的持分時，其他共有人可以用同樣的價格先買（第 4 項）。</li></ol>
    <div class="rest">${F0.map((r) => `<div><span class="who">${esc(r.name)}<small>${show(r.f)}${r.s === 'n' ? '，反對' : '，未定'}</small></span><span class="due">${r.d ? `${ntd(r.d)} 元` : ''}</span><span class="chips">${chip(r, 'w', '已通知')}${chip(r, 'p', '已領或已提存')}</span></div>`).join('')}</div>
    <p class="tot">通知 ${n} / ${F0.length}，付清或提存 ${p} / ${F0.length}。${price ? `${F0.length} 位合計 ${ntd(sum)} 元，照總價乘持分算，四捨五入到元，還沒扣稅費。` : '上面填了總價，這裡會算每個人應得多少。'}</p>
    <button type="button" class="btn" id="copycase">複製整理好的文字</button>`
  if (at) $(`[data-k="${at}"]`, box)?.focus()
}
function brief(k) {
  const j = judge(k.rows), price = toPrice(k.price), line = (r) => `${r.name}　${show(r.f)}（${pct(r.f)}）`
  return [`${k.name}${k.sample ? '（假設數字）' : ''}`, `同意 ${j.yes.length} / ${j.total} 人，持分 ${pct(j.share)}，${j.pass === 'share' ? '逾三分之二，人數不計' : '人數和持分都過半'}（土地法第 34 條之 1 第 1 項）`,
    j.gap || j.bad.length ? '注意：權利範圍加起來不是 1，或有人沒填好，要先對謄本' : '', '', '同意', ...j.yes.map(line), '', '沒同意', ...j.rest.map((r) => `${line(r)}${price ? `，應得 ${ntd(due(r.f, price))} 元` : ''}，${k.rows[r.i].w ? '已通知' : '還沒通知'}，${k.rows[r.i].p ? '已領或已提存' : '還沒付清或提存'}`),
    '', price ? `總價 ${ntd(BigInt(price))} 元，應得照持分算、四捨五入到元，未扣稅費` : ''].filter((x, i, a) => x || (i && a[i - 1])).join('\n').trim()
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('複製好了') } catch {
    dialog(`<form method="dialog"><h3>自己複製這段</h3><p>這裡不能直接複製，已經幫你全選，按複製就好。</p><textarea rows="10" readonly aria-label="整理好的文字">${esc(text)}</textarea><div class="end"><button class="solid">好</button></div></form>`, () => {}); const t = $('#dlg textarea'); t.focus(); t.select()
  }
}

export function wireConsent() {
  const box = $('#consentbody')
  box.addEventListener('input', (e) => {
    const t = e.target, i = +t.closest('.own')?.dataset.i
    if (t.id === 'cname') edit((k) => { k.name = t.value }); else if (t.id === 'carea') edit((k) => { k.area = t.value }); else if (t.id === 'cprice') edit((k) => { k.price = t.value })
    else if (i >= 0) { const f = t.classList.contains('n') ? 'n' : t.classList.contains('a') ? 'a' : 'b'; edit((k) => { k.rows[i][f] = t.value }) }
  })
  box.addEventListener('click', (e) => {
    const t = e.target, i = +t.closest('.own')?.dataset.i
    if (t.dataset.v) { edit((k) => { k.rows[i].s = t.dataset.v }); $$('.seg button', t.closest('.own')).forEach((b) => b.setAttribute('aria-pressed', b === t)) }
    else if (t.dataset.f) edit((k) => { const o = k.rows[+t.dataset.r]; o[t.dataset.f] = !o[t.dataset.f] })
    else if (t.id === 'copycase') copy(brief(cur()))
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
