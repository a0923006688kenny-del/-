// 沒有接資料庫時的範例。正式內容放在資料庫，不進版本庫。
const at = (n) => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const make = (zone, kind, names, from) => names.map((title, i) => ({ id: zone + i, title, zone, kind, date: at(from - i * 9), url: '' }))
export const EXAMPLE = {
  profile: { name: '我的地段', roads: ['容積路', '持分街', '單字巷', '好眠路'] },
  daily: { items: [{ id: 'a', name: '背 15 個單字', plan: 90 }, { id: 'b', name: '讀書' }, { id: 'c', name: '睡滿 7 小時' }], log: { [at(0)]: ['a'], [at(1)]: ['a', 'c'], [at(2)]: ['a', 'b', 'c'] }, base: 24 },
  hands: null, cases: null,
  buildings: [
    ...make('work', '文件', ['範例報告一', '範例報告二', '範例報告三', '範例報告四', '範例報告五', '範例報告六', '範例報告七', '範例報告八'], 88),
    ...make('study', '文件', ['範例筆記一', '範例筆記二', '範例筆記三', '範例筆記四'], 70),
    ...make('tool', '網頁', ['範例工具一', '範例工具二', '範例工具三', '範例工具四'], 80),
    ...make('life', '網頁', ['範例小品一', '範例小品二', '範例小品三', '範例小品四', '範例小品五'], 60),
  ],
}
