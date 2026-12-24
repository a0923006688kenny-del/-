# 我的地段

把做過的東西蓋成一座 3D 城市的個人網頁。每件作品是一棟樓，依工作、課業、工具、生活分區，可以從空中看、走進街上，也能存成桌布；下面有每日日誌、共有土地多數決試算、德州撲克跟注練習和作品清單。

- 沒有建置步驟：`npx serve site` 或任何靜態伺服器都能開（ES module 不能直接用 `file://`）。
- 網頁標題在 `index.html`，範例內容在 `js/example.js`。
- 接得到 Claude artifact 的資料庫時，資料存在使用者自己的 `data/users/<id>/`；接不到就存在瀏覽器的 localStorage。個人資料不放進版本庫。
- 街上路線、煙火和節日布置在 `js/street.js`；手機跟不上時自動降畫質的判斷在 `js/pace.js`。
- 測試：`node site/test/poker.test.mjs`、`node site/test/share.test.mjs`、`node site/test/pace.test.mjs`。
- 3D 用 three.js r170（MIT，授權在 `vendor/LICENSE.three.txt`）。

共有土地試算依土地法第 34 條之 1 的門檻計算（條文原文附在頁面裡），會指出誰反悔就不過、還要通知和付清誰。只算分別共有，不含公同共有和未辦繼承；用在案件前請自己核對最新條文。
