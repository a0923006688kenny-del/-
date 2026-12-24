// 資料：有 claude 資料庫就存在帳號底下（只有本人讀得到），沒有就存在這台裝置
import { EXAMPLE } from './example.js'
const KEY = 'lot:v1'
const DOCS = ['profile', 'daily', 'hands', 'cases']
const clone = (v) => JSON.parse(JSON.stringify(v ?? null))
const cache = (() => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } })()

export const state = { profile: null, daily: null, hands: null, cases: null, buildings: [], ...cache }
export const link = { mode: 'wait', note: '' } // wait｜cloud｜local
const subs = new Set(), io = {}
let col = null
const emit = (what) => { for (const f of subs) f(what) }
export const onChange = (f) => subs.add(f)
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* 無痕模式就不留快取 */ } }

// 修改用函式表示，讀到雲端資料之前先排隊，免得把舊資料蓋掉
export function update(doc, fn) {
  state[doc] = fn(clone(state[doc])); keep(); emit(doc)
  const d = io[doc]
  if (link.mode === 'local') return
  if (!d?.seen) { (io[doc] ||= { queue: [] }).queue.push(fn); return }
  d.dirty = true; clearTimeout(d.timer); d.timer = setTimeout(() => flush(doc), 500)
}
async function flush(doc) {
  const d = io[doc]
  if (d.busy) return
  d.busy = true
  while (d.dirty) { d.dirty = false; try { await d.ref.set(clone(state[doc])); note('') } catch (e) { note(e.code === 'quota_exceeded' ? '資料庫滿了，這次沒存到。' : '剛才的修改沒存到雲端，還留在這台裝置。') } }
  d.busy = false
}
const note = (t) => { if (link.note !== t) { link.note = t; emit('link') } }

export async function saveBuilding(b) {
  const id = b.id || 'b' + Date.now().toString(36)
  const { id: _, ...body } = b
  state.buildings = [...state.buildings.filter((x) => x.id !== id), { id, ...body }]; keep(); emit('buildings')
  if (col) try { await col.doc(id).set(body) } catch { note('這棟沒存到雲端，還留在這台裝置。') }
  return id
}
export async function removeBuilding(id) {
  state.buildings = state.buildings.filter((x) => x.id !== id); keep(); emit('buildings')
  if (col) try { await col.doc(id).delete() } catch { note('雲端那份沒刪到，重新整理後會再出現。') }
}

export async function start() {
  const timer = setTimeout(() => link.mode === 'wait' && note('雲端資料還沒連上，先顯示這台裝置上次的內容。'), 10000)
  const claude = window.claude
  const [db, user] = claude?.use ? await Promise.all([claude.use('db'), claude.use('user')]) : []
  const uid = db && user ? await user.id() : null
  if (!uid) {
    clearTimeout(timer); link.mode = 'local'; link.note = ''
    if (!cache) Object.assign(state, clone(EXAMPLE))
    emit('all'); return
  }
  link.mode = 'cloud'
  const base = `data/users/${uid}`, dead = () => note('跟雲端斷線了，重新整理就會接回來。')
  col = db.collection(`${base}/lists/buildings`)
  for (const doc of DOCS) {
    const d = (io[doc] = { queue: io[doc]?.queue || [], ref: db.doc(`${base}/${doc}`) })
    d.ref.onSnapshot((snap) => {
      if (d.busy || d.dirty) return
      const sure = !snap.metadata.fromCache
      if (snap.exists) state[doc] = clone(snap.data())
      else if (sure && !d.queue.length) state[doc] = null
      if (sure && !d.seen) {
        d.seen = true
        if (d.queue.length) { for (const fn of d.queue) state[doc] = fn(clone(snap.exists ? snap.data() : null)); d.queue = []; d.dirty = true; flush(doc) }
      }
      keep(); emit(doc)
    }, dead)
  }
  col.onSnapshot((snap) => {
    if (snap.metadata.fromCache && snap.empty) return
    clearTimeout(timer); note(''); state.buildings = snap.docs.map((s) => ({ id: s.id, ...clone(s.data()) })); link.loaded = true; keep(); emit('buildings')
  }, dead)
  emit('link')
}
