# CrazyGames 上架前準備（2026-12-11 盤點／同日執行）

## 目前進度

最新狀態見 `docs/RELEASE_READINESS.md`（2026-12-31）。

待辦 1–7 已處理（決策見下方「決策紀錄」D111–D115）。剩下待辦 8 中需要人工操作的部分：在 Developer Portal 上傳並用 CrazyGames Preview 工具 QA，以及手機實機測試。廣告功能仍留待後續決定。

## 官方規範重點（docs.crazygames.com，2026-12-11 讀取）

- 初始下載量 ≤ 50 MB；**≤ 20 MB 才能上手機首頁**。有接 SDK 時，量測區間是「開始載入 → 第一次 `gameplayStart`」。
- 總量 ≤ 250 MB（沒接 SDK 時 ≤ 50 MB）、檔案數 ≤ 1500、**只能用相對路徑**。
- 桌面必須能橫向遊玩；需支援滑鼠、鍵盤、觸控；必須有英文；禁止自製全螢幕按鈕。
- `gameplayStart` 用於開始／繼續／下一關，`gameplayStop` 用於選單、結算、暫停；切換分頁不要呼叫 stop。`happytime` 只用於重大成就。
- data 模組：同步 API（同 localStorage）、上限 1 MB、存檔 debounce 1 秒；**上傳時必須選「Yes, using the Data Module」**，否則所有呼叫拋出 `dataModuleDisabled`、存檔失效。
- Basic Launch 不可放廣告。

## 已量測

| 項目 | 結果 |
|---|---|
| `bun run build` | PASS（修正前因 node_modules 混裝而 FAIL，見 D114） |
| `bun run test` | PASS 474/474（16 檔）；`cat.test.ts` 的檔案檢查改成 `public/${path}` 以配合相對路徑 |
| E2E：`PW_PORT=4180 PW_ANGLE=metal PW_CHROMIUM_PATH=$PWD/scripts/chrome-native.sh npx playwright test --grep-invert "levels 1–100"` | **PASS 40/40**（4.1 分鐘，桌面滑鼠＋Pixel 7 觸控，含 `first-run.spec.ts`） |
| 全關卡 witness 鍵盤重播（`levels 1–100…`，約 25–45 分鐘） | **未執行**；本次未改規則、關卡與輸入路徑 |
| 首次載入（`scripts/load-audit.mjs`，390×844） | 首頁 22 個請求 **7.60 MB**；進第 1 關再 3 個請求 0.10 MB。衣櫥服裝、家具 GLB、背景音樂都沒有在首次載入下載 |
| `dist/` | **59.8 MB、201 個檔案**（原 79 MB；`du` 顯示的較大數字是磁碟區塊配置） |
| 子路徑部署 | 把 dist 放在 `/en_US/parcel-pop/` 下載入首頁與關卡：零 4xx/5xx |
| SDK（`?useLocalSdk=true`，environment=`local`） | 事件順序：init → loadingStart → loadingStop（首頁首幀）→ gameplayStart（進關）→ gameplayStop（回首頁）；主存檔已寫入 data 模組（1969 字元） |
| 不帶參數（自架／本機） | 不發出任何 crazygames.com 請求 |
| 版面（`visual-snap.mjs cg-before`，907×510、1366×768、1920×1080、800×450） | 首頁與遊玩畫面都完整：棋盤置中、兩側場景、HUD 不蓋棋盤、無裁切；D115 後 `cg-note` 截圖確認 907×510、800×450 的站長指示可見且不蓋棋盤 |

## 待辦（依優先序）

1. ~~**確認首次載入路徑**~~：已是 lazy（`CatCharacter` 依 loadout 載入服裝；家具只在小屋載入）。工具：`node scripts/load-audit.mjs [baseUrl]`。
2. ~~**壓縮 GLB**~~：**不做**。體積主要是幾何（62 MB 中貼圖只佔 8 MB）；服裝換裝要求 POSITION 不可量化，其餘量化在 gzip 傳輸下只省約 5%。詳見 D114。
3. ~~**移出未使用檔案**~~：15 MB 移到 `art-source/runtime-unused/`。collection 內沒有重複縮圖（每件一個 GLB＋一張 png 或 webp）。
4. ~~**音樂**~~：`space-jazz.mp3` 原本就是 96 kbps，且只在第一次點擊／按鍵後才建立 `<audio>`，不計入初始下載。
5. ~~**橫向桌面版面**~~：既有版面已符合，不需修改（見上方截圖檢查）。
6. ~~**接 CrazyGames SDK v3**~~：`src/shared/platform.ts`（D111）＋iframe 捲動防護（D113）。rewarded 廣告未做。
   - 新玩家直接進第 1 關、矮橫向畫面保留操作提示（D115）。
7. ~~**清理 lockfile**~~：保留 bun（D114）。
8. **上傳前驗證**：
   - [x] 重新 build、量 dist 大小、子路徑載入。
   - [x] E2E 40/40（見上方「已量測」）。
   - [ ] Developer Portal 上傳 `dist/` 內容（zip 時 `index.html` 要在最上層），**Progress Save 選 Data Module**。
   - [ ] CrazyGames Preview 工具 QA：gameplay 事件、存檔跨重新整理、`muteAudio`、iframe 內滾輪／方向鍵不捲動外層頁面。
   - [ ] Android Chrome／iOS Safari 實機（尚未測，不可宣稱通過）。

## 已知風險

- 相簿照片是 JPEG data URL（最多 12 張、每張 ≤ 80 KB），與主存檔一起走 data 模組；典型總量約 0.4 MB，極端情況可能接近 1 MB 上限（超過時雲端不再備份，本機仍可用）。
- `muteAudio` 與 iframe 防護只做了程式驗證與本機 SDK 測試，尚未在 Preview 工具實測。
- `scripts/visual-snap.mjs` 預設的第 6 關因依序解鎖無法直接開啟，需 `SNAP_LEVEL=1`。

## 決策紀錄

環境：macOS（Rosetta 終端機）、`scripts/chrome-native.sh` 系統 Chrome、ANGLE Metal、Node v22.22.2、bun。

| # | 項目 | 決定 | 理由 |
|---|---|---|---|
| D111 | CrazyGames SDK v3 | `src/shared/platform.ts`：只在 `*.crazygames.com` 或 `?useLocalSdk=true` 時動態載入 `crazygames-sdk-v3.js`（自架、本機、E2E 完全不載入，避免 SDK 在其他網域等 7 秒才回報 `disabled`；init 另有 8 秒逾時）。主存檔與相簿經 `platform.storage`：SDK 啟用走 data 模組，否則 localStorage。存檔在 store 模組載入時同步讀取，因此 `main.tsx` 先 `await initPlatform()` 再動態載入 `boot.tsx`（原 main）。`gameplayStart/Stop` 由訂閱 store 決定（`screen==='playing'` 且非結算、非設定面板）；`loadingStop` 在首頁 3D 首幀（20 秒保底）；`happytime` 只在小屋升級或小鎮建築完工時呼叫。`muteAudio` 優先於遊戲內音效／音樂開關。SDK 只收生命週期事件與存檔字串，不碰規則與 RNG。rewarded 廣告不做 | 官方規範；data 模組是首選存檔方式 |
| D112 | 相對路徑 | Vite `base: './'`；TS/TSX、`CAT_ASSET_MANIFEST.json`、`index.html` 的資產 URL 去掉開頭 `/`。CSS 的 `url('/art/...')` 保留，由 Vite build 改寫為相對路徑（dev 下 CSS 相對路徑會以 CSS 檔位置解析） | CrazyGames 從子路徑提供遊戲，禁止絕對路徑 |
| D113 | iframe 內的捲動與右鍵 | `installEmbedGuards()` 只在 `window.self !== window.top` 時啟用：滾輪只在沒有可捲動祖先能處理時阻止（地圖、商店清單仍可捲）；方向鍵／空白鍵等只在焦點位於 body 或 canvas 時阻止；右鍵選單除輸入框外阻止 | 官方範例的全域 preventDefault 會讓遊戲內清單無法捲動 |
| D114 | 套件管理器與資產 | 保留 **bun**，刪除 package-lock.json、pnpm-lock.yaml 並以 `bun install` 重裝（原本混裝導致 `tsc -b` 失敗）。執行期未引用的 15 MB 檔案移到 `art-source/runtime-unused/`（保留子路徑），Blender 腳本與 manifest `sources` 改指向新位置。**GLB 不做 meshopt 壓縮**：服裝必須在母骨架模型空間（`matrixWorld` 為單位矩陣、`boneInverses` 與母骨架相同），POSITION 量化會破壞換裝；只量化 normal/UV/weights 時，gzip 傳輸下只省約 5% | 首次載入 7.7 MB 已低於 20 MB 門檻 |
| D115 | 新玩家直接進第 1 關 | `loadSave()` 記錄載入時是否沒有存檔（`isFirstRun()`）；`boot.tsx` 在第一次遊玩時直接 `startLevel(1)`，之後開啟回到首頁。`?e2e` 頁面維持首頁，除非加上 `firstRun`；`/visual-test`、`/house-test` 不受影響。高度 ≤ 520px 的橫向畫面（含 907×510 iframe）原本隱藏「站長指示」，改為左上角精簡卡片 | Full Implementation 要求新玩家直接進入遊玩；Basic Launch 的轉換率以「遊玩至少 1 分鐘」計算 |
| D116 | 結算視窗改版 | 英文結算資訊過多，1288×665 桌面放不下（標題被切）。改為：星星 → 一個金幣數字 → 獎勵方塊列 → 一條進度列 → 大的 Next；目標、步數、缺料、統計收進預設關閉的「Details」。英文標題改 `Level Complete!`／`Out of Moves!`，英文介面隱藏重複的英文副標。規則寫成 `docs/UI_ART_GUIDELINES.md` | 歐美休閒玩家習慣「看圖示與數字」的結算；CrazyGames 907×510 iframe 也必須不捲動就看到主按鈕 |
| D117 | 功能逐步解鎖、Daily 合併 | `src/game/cat/unlocks.ts`（純函式，只看已通關清單，不加存檔欄位）：森林百貨第 2 關、貓咪小屋第 4 關、每日挑戰第 6 關。首頁未解鎖入口仍顯示但為灰階、停用，標示「第 N 關解鎖」；委託板隱藏未解鎖功能的項目。解鎖關卡**首次**過關時，結算出現一次性 NEW 卡片（去逛逛／去看看／去挑戰），Next Level 仍是主按鈕；小屋解鎖前結算不顯示擴建進度。首頁兩個每日入口合併為「每日挑戰」→ 日曆畫面：上方連續天數＋大的「開始」，下方月曆補玩。服裝／家具原本第 1–3 關的商品鎖早於百貨／小屋開放，實際上不會再出現；鎖定邏輯改由單元測試驗證，E2E 存檔補到已通過第 4 關 | 新玩家直接進關卡後一路按 Next，看不到其他功能；一次只介紹一個功能，首頁與委託板不出現還不能用的東西 |
| D118 | 美式冒險地圖 | 移除每關名牌卡；節點加大為 66px 圓形（章節考試 78px＋紅框），已過關節點下方顯示星星，未滿 3★ 顯示「再挑戰／Go for 3★」；目前關卡加發光脈衝與彈跳定位針；擴建里程碑改為道路旁的小屋地標；章節頭縮成「圓形縮圖＋章節名＋進度」的置頂列。點節點才跳出關卡卡片（名稱、最佳星數、目標與步數、機制、開始／再挑戰）。已過關卡保留重玩（刷三星賺郵票，重玩金幣較少） | 名牌卡資訊多、名稱被截斷又擋路；地圖只負責「我在哪、下一步在哪」 |
| D119 | 首頁周邊英文畫面依守則調整 | 設定：矮橫向改兩欄，907×510 不捲動即見 Done；「Background parallax (tilt phone)」→「Parallax effect」；CC 授權網址改純文字（不再是外部連結）。小屋：矮橫向也把全景／跟隨／光影／拍照收進 ⋯、隱藏縮放鈕（滾輪／雙指仍可縮放）、側欄去掉副標，Dress Up 不再被切；英文「全景」由 Overview 改 Full View（與 House Overview 撞名）。百貨：已擁有商品不顯示價格（原為「0 Equipped」）、免費商品顯示 Free（原為「0 Buy」）、庫存改「0 stored · 1 placed」、分類「Walls & Floors」→「Walls」。小鎮：矮橫向 3D 場景不再以 420px 最小高度撐寬而蓋住側欄；材料改圖示＋數字（名稱為提示文字與讀屏文字）；側欄自行捲動、主按鈕固定在底部 | 依 `docs/UI_ART_GUIDELINES.md` §3–4 檢查首頁可進入的英文畫面（907×510、1366×768、390×844），截圖見 `docs/screenshots/en-audit/` |
| D120 | 編輯模式、衣櫃、小鎮功能卡 | 編輯小屋：矮橫向（寬 ≥ 760、高 ≤ 580）改用場景＋右側家具欄，不再用壓扁場景、切掉卡片的底部抽屜。衣櫃：卡片不再每件標 Owned（只標 Equipped，其他不顯示狀態行）；「Saved Looks」由清單最底移到商品格上方，有收藏時預設展開；面板標題與頁首重複時只留給讀屏，寬度 < 1100 時百貨面板標題也隱藏，讓 Buy／Wardrobe 分頁不被切。小鎮：英文文案縮短（麵包坊「2 fresh paw biscuits are ready! Pantry: 0.」、驛站「Replay level 52 … today for Rush Seal ×2…」、花店按鈕「Shop Plants」）；修正 D119 造成的回歸：矮橫向的兩欄規則覆蓋了公園拍照的單欄版面，預覽被壓成小縮圖。E2E 衣櫃測試移除展開收藏的點擊（現在預設展開） | 補檢 D119 未涵蓋、需特定進度才出現的畫面（全部建築 Lv.2、9 件服裝、2 套收藏的存檔），截圖見 `docs/screenshots/en-audit/*-decorate*`、`*-wardrobe*`、`*-town-*` |
| D121 | 施工中／可揭幕／相簿 | 小鎮：建築可揭幕時，同面板的功能按鈕（例：驛站 Start Delivery）退為次要樣式且不再固定在底部，畫面只剩 Unveil 一個主按鈕。小屋總覽：施工中或可揭幕時，施工區塊排到右欄最上方，907×510 不捲動即可看到進度與 Unveil。相簿：英文日期顯示「Dec 6」（中文維持 2026-12-06）。英文「{n} more deliveries」在 n=1 時文法錯誤，i18n 無單複數處理，改寫為「Deliveries left: {n}」等不受數量影響的句型 | 補檢需特定進度才出現的過渡狀態（驛站升 Lv.2 施工中／完工、小屋 Lv.2 施工中／完工、相簿 6 張照片），截圖見 `docs/screenshots/en-audit/*-town-building*`、`*-town-ready*`、`*-house-*`、`*-album-*` |
| D122 | 森林百貨定價與品項 | 原 400 金幣的 27 件服飾依稀有度分三級：普通 300–360（9 件）、稀有 420–520（12 件）、珍藏 650–850（6 頂奇幻帽）；7 組套裝改為單品合計 9 折；鞋子不單賣、單價歸零；移除毛色（焦糖虎斑、蜜柑虎斑），舊存檔載入時退回 70／95 金幣且只退一次（`RETIRED_ITEMS`）。季節限定過季後常駐；每日特價不做 | 使用者 2026-12-13 定案；完整規劃與清單見 `docs/FOREST_STORE_PLAN.md` |
| D123 | V7 手機版商店與小屋 | 商品卡不再各自帶購買鈕，改為底部單一操作列（購買／立即裝備／儲存造型／布置）；手機直式商品區為三段抽屜；小屋底部改為互動／布置／換裝／擴建；攝影機改用 7 種預設＋動態正交取景，直式手機允許側邊裁切；房間外圍加 3D 庭院；原生 select 改為圖示鈕與篩選鈕 | 細節與驗收見 `docs/MOBILE_V7.md`，前後對照截圖 `docs/screenshots/mobile-v7/compare-*.jpg` |
| D124 | 服裝分批上架 | 服飾與套裝分 8 個系列（郵務 2、居家雨天 6、海港水手 12、森林探險 20、貓掌學院 30、暖冬 45、和風祭典 60、童話冒險 80；後兩頂奇幻帽另有 90／100 關門檻），首次通過該關才上架，結算出現 NEW 卡片（第 2、6 關由開店／每日挑戰的卡片代表）；未到貨的商品不列出，最後一格放「即將到貨」剪影卡；「全部」改為「精選」＝新到貨＋每週 6 件（UTC 週、所有玩家相同）；金幣不足時價格轉紅、操作列寫「還差 N 金幣」。暖冬系列 12 月提前開放，過季後回到第 45 關門檻；已擁有的商品一律保留，存檔格式不變 | 規則 `src/game/cat/series.ts`，資料在 `CAT_ASSET_MANIFEST.json` 的 `series`；見 `docs/FOREST_STORE_PLAN.md` §6 |
| D125 | 送審前修正規格（`docs/PARCEL_POP_EXPRESS_CRAZYGAMES_FIX_SPEC.md`）P0 | **語言**：首次開啟只看 `navigator.language` 的主要語言，`zh*` → 繁中，其餘一律英文；`document.title` 隨語言切換。**品牌**：名稱集中在 `src/shared/brand.ts`（`Parcel Pop Express`／`轉轉物流局`），Logo、3D 招牌、小屋頁首、`index.html`（Vite 外掛替換 `%BRAND_NAME%`）共用，`MEOW EXPRESS` 已無殘留。**Continue**：根因是首頁與委託板用 `lastLevelId`（最後遊玩關卡）；改為 `continueLevelId(completed)`＝最高已解鎖且未通關的關卡（全破時指向最後一關並顯示「再玩一次」），只由已通關清單推導，舊存檔載入即自動修正 | 規格 §3 |
| D126 | 互動教學、機制卡、提示限制 | **教學**（`src/game/tutorial.ts`、`Coach.tsx`）：沒有 `tutorialDone` 的存檔進第 1 關時，依盤面算出「一橫一直」兩步（必須能消除、不能直接過關），手指動畫＋虛線框指示；做錯不扣步數，只出現提示文字；兩步後出現目標卡。已過關的舊存檔視為已學會。**機制卡**（`src/game/tips.ts`）：10 種機制於首次出現的關卡開局時彈出一次（`seenTips` 存檔），設定→遊戲說明可隨時重看並重播教學。**提示**：每關 1 次免費，之後冷卻 30 秒；同一關連敗 2 次時下一局多 1 次免費提示並在失敗畫面告知（取代「+3 步」，不需要新貨幣或廣告） | 規格 §4、§5.3、§5.5 |
| D127 | 前 10 關難度 | 第 1～5 關 3 色改 4 色並重設目標量／步數，第 6～10 關重設目標量／步數；數據與理由見 `docs/DIFFICULTY_TUNING.md`。產生器第 1～5 關設定同步改 4 色（`ramp.ts`） | 規格 §5.1 |
| D128 | 連鎖節奏與操作 | 連鎖 ≥ 6 輪時每輪動畫依剩餘時間預算壓縮（一般 2.6 秒、長連鎖 4.2 秒上限），連鎖中點擊／按鍵 5 倍速快轉；實測 11 輪連鎖 3.3～3.4 秒，快轉後 1.1～1.5 秒。拖曳起點落在盤面外緣 0.75 格內會歸到最近的邊緣格（修底排與角落拖不動），手勢門檻 22px | 規格 §5.2、§5.4 |
| D129 | 載入、地圖、平台介接 | **載入**：`index.html` 內嵌品牌載入畫面與進度條（Three.js `DefaultLoadingManager` 回報進度），首頁 3D 首幀前先顯示首頁靜態圖（`public/art/ui/home-placeholder-*.webp`），不再出現空白或建築逐一跳出。**地圖**：章節縮圖改用專用小圖（原本是 1920px 地板圖中央裁切，看起來是空白圓圈）；寬度 ≥ 1100 時三欄：左「本章明信片＋進度」、中路線、右「下一站」可直接開始，手機版不變。**favicon**：補 `favicon.svg`（原本 `favicon.ico` 404 是主控台唯一錯誤）。**§7.3 介接層**見下節 | 規格 §6、§7 |
| D130 | 2D／無 WebGL 首頁 | 首頁在 2D 畫質或沒有 WebGL 時，顯示由實際首頁 3D 場景算出的靜態圖 `public/art/ui/home-still-{wide,tall}.webp`（147 KB／56 KB，依寬高比擇一載入） | QA-01；`scripts/bake-home-still.mjs` 可重算 |
| D131 | 教學泡泡與提示 | 泡泡位置由 `coachPlacement.ts` 計算：避開 HUD、工具列與被教的那一線，9 種尺寸有 E2E。加「跳過教學」。第 1 關免費提示 2 次、冷卻 5 秒；任何關卡失敗後冷卻 10 秒；第 1 關失敗後再開，直接框出一步會消除目標色的走法。提示現在會框出整排／整欄。拖曳時預覽會消除的貨箱；湊不成 3 個時先說明 | QA-03、QA-04 |
| D132 | SDK 啟動與生命週期 | 8 秒期限涵蓋「下載腳本＋init」；失敗就用本機存檔。`gameplayStart` 在棋盤第一次畫出且載入畫面關閉時送出，不必等玩家點擊。**切換分頁不再送 `gameplayStop`**：官方文件（docs.crazygames.com/sdk/game）要求不要在失焦時回報，這點與 QA 報告的寫法不同，以官方為準。外站 iframe 送審網址請加 `?portal=crazygames`（只有在 iframe 內才生效；自架站直接開啟不會連 SDK） | CG-01 |
| D133 | 兩份存檔 | 某次因 SDK 失敗而存在本機的進度，下次 SDK 正常時與雲端比較，保留過關數較多（同數比星數）的一份，另一份存到本機 `.backup`，不會無聲丟掉 | CG-01 |
| D134 | 測試入口 | `window.__ppe`、`?e2e`、`/visual-test` 只存在於 dev 與 `bun run build:e2e`；`scripts/check-release.mjs` 檢查正式包 | QA P2 |
| D135 | 2D 棋盤演出 | `Player2D.ts` 播放與 3D 相同的 timeline：移動、消除、特殊箱、落下、輸送帶、貨車計數；拖曳跟手、兩端環繞箭頭、點擊快轉、減少動態時只留淡入。規則、RNG 與分數沒有改 | QA-05 |
| D136 | 特殊箱圖示 | 火箭＝雙向箭頭牌、炸彈＝花邊圓章，中央重複貨箱自己的符號，所以灰階與 24px 都能同時分辨「種類」與「顏色」 | QA-06 |
| D137 | 2D 換裝 | `public/art/cat/looks/`（54 張、428 KB，需要時才載入）由同一個 3D 角色、同一個鏡頭算出；`LookPortrait` 依 draft／equipped 疊圖。新增服裝後要重跑 `scripts/bake-cat-looks.mjs`（單元測試會抓漏掉的圖）。限制：背包在背後，正面只看得到邊緣；帽兜會蓋住帽子（與 3D 相同） | QA-02 |
| D138 | 換裝後的下一步 | 買完第一次換上時顯示前後對比，按鈕「回去配送」（接到下一個未過的關卡）與「看看小屋」（小屋開放後才出現） | QA P2 |
| D139 | 配送願望單 | 沿用商店的心願商品（一次一件）：委託板多一張票 → 關卡中的站長指示顯示 金幣／價格 → 結算時小車依這次收入往商店前進。沒有設定心願時建議一件，點一下就設定並開始下一關。沒有新貨幣、沒有新獎勵 | QA §4A |
| D140 | 首關 | 22 綠／10 步與專屬三星門檻，見 `docs/DIFFICULTY_TUNING.md` | QA-04 |
| D141 | 小尺寸文字 | 矮橫向畫面的 HUD 與首頁進度原本縮到 7.4～10.9px，全部提高到畫面上至少 11px，E2E 逐頁量測 | CG-03 |

## §7.3 平台介接層（`src/shared/platform.ts`）

Basic Launch 不接廣告。Full Launch 只需改這些函式的實作，呼叫點不動。

| 介面 | 目前實作 | 呼叫點 |
|---|---|---|
| `onGameplayStart()` / `onGameplayStop()` | SDK `gameplayStart/Stop`（去重）；沒有 SDK 時不做事 | `src/boot.tsx` `syncGameplay`：store 每次變化時判斷（遊玩中、非結算、非設定、無機制卡／教學目標卡、棋盤已畫出、載入畫面已關閉才算 gameplay；切換分頁不影響） |
| `onMuteChange(fn)` | 平台靜音設定（SDK settings listener） | `src/shared/music.ts`（`onPlatformMute`，同一函式）；音效 `src/shared/audio.ts` 透過 `isPlatformMuted()` |
| `onPause(fn)` | 分頁隱藏（`visibilitychange`）；Full Launch 再加廣告開始／結束 | `src/boot.tsx`：恢復時把提示冷卻往後順延（遊戲內唯一的計時） |
| `saveData(key, value)` / `loadData(key)` | SDK data 模組；沒有 SDK 時 localStorage | `src/shared/storage.ts` `loadSave`／`writeSave`；相簿 `src/game/town/album.ts` 仍用 `storage`（同一實作） |
| `requestRewardedAd(placement)` | 一律回傳 `false`，不顯示任何按鈕 | 無（Basic Launch 不呼叫） |
