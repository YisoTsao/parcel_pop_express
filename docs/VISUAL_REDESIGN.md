# 轉轉物流局 V2.0 視覺翻新

## 參考與實作

八張參考圖共同定義森林郵局的外觀。第 1、7 張提供桌面配送台的構圖，第 2 至 6 張提供角色、箱型與道具語彙，第 8 張提供桌面與直式介面。實作沿用奶油白、薄荷綠、暖橘與深松綠，以及五種在小尺寸仍可辨讀的箱蓋符號。

現有系統以 TypeScript 規則引擎結算、Zustand 保存狀態、React 負責操作介面、Three.js 呈現棋盤。原畫面的桌面寬度受手機欄寬限制，高畫質另外重繪全螢幕描邊，中畫質持續刷新接觸陰影。新版以實際可用區域配合約 70° 正交相機取景，採用可重用的 Blender 倒角箱體、一色一組實例材質與 WebP 遠景。

## 分階段驗證

| 階段 | 實際畫面與驗證 | 發現及處理 |
|---|---|---|
| 視覺測試 | [桌面初稿](screenshots/forest-studio-review-01.jpg) · [手機初稿](screenshots/forest-mobile-review-01.jpg) | 修正 GLB 材質變灰、貓咪臉部視角與手機輸送帶裁切。 |
| 可玩場景 | [桌面 8×8](screenshots/forest-desktop-studio.jpg) · [手機 8×8](screenshots/forest-mobile-studio.jpg) | 提示保持狀態相同。代送消耗一步，復原還原包含亂數與進度的完整引擎狀態。 |
| 正式關卡 | [桌面第 1 關](screenshots/forest-desktop-campaign.jpg) · [手機第 1 關](screenshots/forest-mobile-campaign.jpg) · [碼頭](screenshots/forest-harbor.jpg) · [冷凍庫](screenshots/forest-cold-store.jpg) | Chrome 滑鼠與觸控各成功拖移一格並扣一步。正式包裝建置通過。 |
| 配送流程 | [貨箱裝載](screenshots/forest-loading.jpg) · [實際回放](screenshots/forest-loading-replay.gif) · [通關畫面](screenshots/forest-order-complete.jpg) | 透過原關卡 witness 走完第 1 關，並擷取搬運回放。 |
| 首頁 | [桌面](screenshots/forest-desktop-home.jpg) · [手機](screenshots/forest-mobile-home.jpg) | 測試從首頁開始第一張正式配送訂單。 |

`bun run test` 通過 173 項。正式關卡驗證器確認 70 關的解題路徑可決定性重現。獨立視覺場景有五步解，通關時跳過正式進度寫入。

## 待驗證

行動尺寸的截圖與觸控來自 Chrome 模擬。實機 Safari、低階 Android 的持續幀率，以及 CrazyGames 平台內的載入與效能仍待驗證。局長目前為透明角色立牌，貨車與貓咪使用可動 Three.js 模型，遠景使用分章插畫。

## 規格索引

- [美術方向](ART_DIRECTION.md)
- [介面布局](UI_LAYOUT_SPEC.md)
- [渲染架構](RENDER_ARCHITECTURE.md)
- [資產清單](ASSET_LIST.md)
- [Blender 資產規格](BLENDER_ASSET_SPEC.md)
- [動畫規格](ANIMATION_SPEC.md)
- [效能預算](PERFORMANCE_BUDGET.md)

## 森林郵局工作台

首頁和棋盤背景已換成 Blender 匯出的實體場景。首頁透過獨立的正交相機呈現郵局外觀、門階、貨車和樹木，支援桌面和直式取景。遊戲使用實體牆面、地板、棚架、門框、植物與貨台，並保留各章的打光及粒子配色。停用 WebGL 時採用底色與 2D 棋盤。

新版畫面：[桌面首頁](screenshots/depot-desktop-home.jpg) · [手機首頁](screenshots/depot-mobile-home.jpg) · [桌面 8×8](screenshots/depot-desktop-board.jpg) · [手機 8×8](screenshots/depot-mobile-board.jpg) · [完整繞圈裝車回放](screenshots/depot-belt-lap.gif)。

同一波消除的每種顏色會生成一個有數量標籤的代表箱。箱子沿共用的圓角軌道繞一圈，再經滑道進貨台。相鄰的待處理同色批次可合併。車輛等候搬運隊列清空後出發。復原與重試會清空動畫與已顯示在貨台的裝載狀態。

角色目前使用本地 Blender 模型。Tripo v3 已通過金鑰驗證，API 帳戶餘額為 0。生成請求回傳 HTTP 403 / 2010，沒有建立任務。API 點數到位後，可用 `bun scripts/art/tripo-director.mjs` 下載模型並用 `scripts/art/import-director.py` 校準比例與腳底原點，匯出相同的遊戲模型路徑。金鑰只由本機資產腳本讀取。

`bun run build` 成功，176 項測試通過。路徑測試涵蓋 5×5、6×8、8×8 棋盤的裝載匯流點與完整一圈的閉合。Chrome 已驗證貨箱到達輸送帶四側與車內，桌面與手機尺寸的代送與復原皆通過。可用 `scripts/forest-review.mjs` 重現。

## 平面展示與正式角色

遊戲舞台改為奶油色平面，桌面讓女孩站在棋盤左側，貓咪站在裝卸台旁。手機將角色與貨車收在棋盤下方。角色載入 `cute-girl.glb` 和 `orange-cat.glb`，Three.js 依各模型腳底定位，並輕微放下張開的手臂。兩個來源 GLB 保留原始網格與貼圖。

正交相機固定約 52 度，連鎖以棋盤與輸送帶上的動畫回饋。座標投影、拖曳與方向按鈕仍共用相同的棋盤。首頁維持獨立的森林郵局場景。

本輪正式建置及 176 項測試通過。Chrome 實測桌面滑鼠與手機模擬觸控，兩端皆成功拖移一格並扣除一步。[桌面截圖](screenshots/characters-desktop.jpg) · [手機截圖](screenshots/characters-mobile.jpg)
