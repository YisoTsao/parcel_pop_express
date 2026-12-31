# 轉轉物流局 Meow Express

瀏覽器策略消除遊戲。整排或整欄循環移動，貨箱消除後經輸送帶送往裝卸區。正式版本包含 70 關及固定日期種子的每日訂單。

森林郵局視覺採 Three.js、React Three Fiber 與 Blender GLB。啟動後可開啟 `/visual-test` 直接試玩獨立的五色 8×8 場景。參考圖、規格與實際遊戲截圖見 [翻新報告](docs/VISUAL_REDESIGN.md)。

## 啟動

```bash
bun install
bun run dev          # http://localhost:5173 ，手機可用同網段 IP 連入
```

其他指令：

| 指令 | 說明 |
|---|---|
| `bun run test` | Vitest：規則引擎、關卡驗證、presenter 一致性、store 流程 |
| `bun run build` | TypeScript strict 型別檢查 + Vite production build |
| `bun run validate:levels` | 300 關（依 CPU 核心平行執行，約 1～2 分鐘）schema / witness replay / 窮舉不能太快過關 / 需補貨標示 / 盲玩換種子勝率（`-- --report docs/LEVEL_REPORT.md` 寫報表） |
| `bun run generate:levels` | Level Generator：重產 1–50 關（`7` 只重產第 7 關；`51-150 /tmp/preview.json` 預覽後段） |
| `bun run e2e` | Playwright 桌面滑鼠 + 模擬觸控 E2E（會先跑 `build:e2e` 並啟動 preview） |
| `bun run build:e2e` | 含測試入口（`window.__ppe`、`?e2e`、`/visual-test`）的版本，輸出 `dist-e2e/`；正式版 `dist/` 不含這些入口 |
| `node scripts/check-release.mjs` | 檢查 `dist/` 的大小、檔數、沒有測試入口與原始檔（`--report docs/RELEASE_FILES.md` 寫檔案清單） |
| `node scripts/bake-home-still.mjs <dev 網址>`、`bake-cat-looks.mjs` | 由實際 3D 場景重算 2D 模式的首頁背景與換裝圖層（改過首頁場景或服裝後要重跑） |

若 Playwright 找不到瀏覽器，可用 `PW_CHROMIUM_PATH=/path/to/chrome bun run e2e` 指定。

## 怎麼玩

- 在任一**橫排**左右拖曳，整排循環移動**一格**，也能在**直欄**上下拖曳。每次移動消耗 1 步。
- 也可以用棋盤旁的 ◀ ▶ ▲ ▼ 按鈕；鍵盤 ←→ 移動選取的排、↑↓ 移動選取的欄（只能橫移的關卡為選排），W/A/S/D 移動選取格。
- 3 個以上同色即消除，貨箱下落補充，新連線會自動連鎖。
- **特殊箱**：連 4 個做出火箭（清整排或整欄），連 5 個或 L/T 形做出炸彈（清 3×3）。特殊箱被消除時啟動，可互相連鎖。
- **障礙**：膠帶箱（1 或 2 層）要在旁邊消除或用爆炸拆開；冰凍箱不能配對，旁邊消除就會解凍。
- 在步數內完成全部「配送目標」（收集顏色、拆膠帶箱、解凍）即勝利。

| 第 1–5 關 | 第 6–15 關 | 第 16–30 關 | 第 31–50 關 | 每日訂單 |
|---|---|---|---|---|
| 5×5、4 色、橫排與直欄都能移 | 6×6、4 色、連鎖 | 特殊箱（火箭、炸彈） | 木箱障礙 | 依當地日期產生，人人同一盤 |

51 關以後依序加入 7×7／5 色、輸送帶、冷凍、鎖鏈箱、8×8 多重目標與不規則棋盤，設定在 `src/game/levelgen/ramp.ts`；目前共 300 關。

## v2.3 舞台與手感（規則不變）

- **全螢幕 3D 倉庫舞台**：DOM HUD 疊在全螢幕 WebGL 舞台上，相機把托盤＋貨車＋貓 fit 進 HUD 與按鈕之間的空位。Three.js 只在進入關卡時動態載入。
- **三章場景**：1–50 總倉、51–75 碼頭、76+ 冷凍庫；後層（牆、貨架/貨櫃、窗）與前層（吊燈、邊緣道具）隨手機傾斜或滑鼠做視差，棋盤本身不動。繞盤裝飾輸送帶、貨車月台、貓窩。
- **手感**：拖曳彈簧跟手＋擠壓；放開前會消除的貨箱抖動並換紅墨邊；消除＝蓋郵戳→縮小→目標色沿曲線飛進貨車（貨車逐箱下沉）、其他墨水溶解；Combo x2/x3/x4 逐級加強（音階、停格、推鏡、紙屑/膠帶/墨點）；長連鎖逐輪加速；過關貨車鳴笛開走、貓揮手。手機震動可在設定關閉。
- **選關與每日**：配送地圖（每章一條路線、星星、下一關貨車標記）、每日挑戰日曆（可補送近 3 個月）、通關 1–3 星（剩餘步數決定，只顯示）。
- **畫質**：2D（DOM 省電版，無 WebGL 也能玩）／低／中（手機預設，DPR ≤ 1.5）／高（陰影貼圖＋全畫面墨線描邊與紙紋後製）。FPS 低時自動降 DPR。

## 架構

```
src/game/engine/     純 TS 規則（不 import React/Three/DOM）：shift、findMatches、gravity、rng(xorshift32)、resolve、applyMove、validateLevel、solver
src/game/data/       levels.v2.json（300 關，載入時驗證）
src/game/levelgen/   純 TS：ramp（難度帶）、generate（Level Generator）、analyze（Level Solver 分析）、daily（日期 seed）
scripts/             generate-levels.ts（產生＋校準）、validate-levels.ts（QA 報表）
src/game/state/      Zustand store：每次輸入呼叫一次 applyMove、輸入鎖、HUD 由事件推進
src/game/render3d/   R3F 舞台：BoardView（依 events 播放）、batcher（InstancedMesh 合批）、scenery（三層場景）、fx（粒子）、dissolve、InkPost（High 後製）
src/game/board2d/    無 WebGL 時的 DOM 2D 棋盤（Player2D 逐批播放同一份 engine events）
src/game/ui/         DOM HUD、結算、選關、設定
tests/engine/        Vitest
tests/e2e/           Playwright
```

規則權威：`GAME_RULES.md`。技術：`TECH_ARCHITECTURE.md`。視覺：`ART_DIRECTION.md`。實作取捨見 `DECISIONS.md`，里程碑與測試紀錄見 `TASKS.md`、`TEST_REPORT.md`。
