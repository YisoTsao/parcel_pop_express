# 房屋 V5 交接與設定

## 測試錢包

在開發伺服器開啟 http://127.0.0.1:4173/?testCoins=1000000 。請使用和既有測試存檔相同的主機名稱及連接埠。也可以用 localhost 或替換成目前的開發埠。金額必須是非負安全整數。網址參數會在寫入後移除，重新整理會保留目前餘額。這個入口只在本機 Vite 開發版啟用。測試金額覆寫錢包餘額，配送進度、家具與裝備沿用原本存檔。

## 資產與經濟設定

| 設定 | 位置與做法 |
|---|---|
| 房屋階段及擴建費用 | `src/game/cat/houseProgression.ts` 的 `HOUSE_STAGES` 設定 `price`、配送站數、房間清單、容量及客廳寬度。Lv.2 和 Lv.3 目前採 160／320 金幣及 3／7 個已完成配送站。 |
| 初始金幣與配送獎勵 | `src/game/cat/wardrobeSave.ts` 的 `defaultWardrobe` 與 `COINS_PER_MOVE`。現行初始 120，首次通關的配送獎勵由 `gameStore.ts` 依剩餘步數計算。改初始值會影響新存檔。 |
| 家具、壁紙地板、消耗品 | `src/game/cat/houseCatalog.ts` 的 `HOUSE_PRODUCTS` 設定 ID、價格、關卡／住宅解鎖、商品分類及初始配置。初始庫存補充定義位於 `houseSave.ts`。 |
| 家具模型及擺放 | `src/game/cat/houseModels.ts` 定義場景模型，`furniturePlacement.ts` 定義占地、碰撞、吸附和互動點。縮圖放在 `public/art/cat/house/`。更新模型後用 `bun scripts/art/house-merchandise.mjs --furniture` 匯出 GLB 與 `docs/ASSET_MANIFEST.json`，以商品 ID 呼叫同一支腳本可更新該商品縮圖。執行前啟動 Vite，可用 `HOUSE_PREVIEW_URL` 指定網址。 |
| 服裝、飾品與套裝 | `docs/CAT_ASSET_MANIFEST.json` 的 `items` 和 `outfitSets` 管理 ID、價格、解鎖、模型、縮圖及套裝內容。資產位於 `public/art/cat/`，生成器位於 `scripts/art/cat-*.py`。骨架、穿戴與遮罩由 `CatCharacter.ts` 管理。 |
| 房屋外觀與比例 | `houseModels.ts` 的 `cottageModel` 與 `cabinShell`。外觀縮圖由同一渲染腳本傳入 `cottage-level-1 cottage-level-2 cottage-level-3` 產出。 `scripts/art/house-scale.py` 可用 Blender 批次量測原始裸身和 Master Rig。 |
| 玩家存檔 | `src/shared/storage.ts` 使用瀏覽器 localStorage 的 `parcel-pop-express.save`。房屋資料由 `houseSave.ts` 遷移，擴建和購買由 `gameStore.ts` 一次提交。調整商品時應維持既有 ID。 |

## 已實作與待辦

| 階段 | 已實作 | 待辦及證據 |
|---|---|---|
| 0 | 檢視六張房屋母版及既有場景、存檔、家具與測試。資料夾中的 006 圖內編號為 011。 | 八張 UI 母版尚缺。逐張比對與完整 V5 規格文件仍待補齊。 |
| 1 | 直接選取與拖曳、投影工具列、90 度旋轉、收回、確認／取消、Undo／Redo、手動保存、可收合倉庫、0.25 吸附及通道檢查。 | 深入驗證手機雙指與單指交接、極端投影遮擋及鍵盤流程。 |
| 2 | 可分開管理的地板、雙牆、牆角、踢腳板、門與窗，擴建沿用原始座標。Blender 量測兩版橘貓本體高度皆約 1，房屋預覽倍率 1.23。 | 逐件確認家具與角色接觸比例、門窗更多造型。 |
| 3–4 | 舊版房屋存檔可轉為多房間。Lv.2 擴大原房間，Lv.3 新增獨立臥室。共用錢包、家具庫存與裝備。已加入擴建費用與門檻、外觀預覽、總覽及小鎮外觀更新。 | Lv.4–6 開放條件與內容待製作，階段資料目前保留。 |
| 5 | 沿用橘貓骨架、AnimationMixer 和 A*，互動位置依家具座標重新計算。新增閱讀沙發能觸發坐下。 | 獨立 InspectFurniture、跳台攀爬及實際上床動作尚缺。 |
| 6–7 | 木紋與布料、日／昏／夜燈光、花園邊框、住宅外觀與輕量剖面、獨立家具 GLB 匯出。小鎮首頁接入住宅與森林百貨。 | 高精度正式家具變體、更多家具系列與總覽美術。 |
| 8–9 | 已產出 1920×1080、1366×768、390×844、844×390 的實際 3D 截圖，位於 `docs/evidence/house-v5/`。擴建及房間切換 Playwright 兩組通過，正式建置曾通過 100 關鍵盤重播。 | 最新美術調整後需重拍一輪。手機試穿儲存與垂直滑動的既有瀏覽器流程曾出現失敗，需重驗。實機 FPS、KTX2／Meshopt／LOD 與正式美術驗收仍待完成。 |
