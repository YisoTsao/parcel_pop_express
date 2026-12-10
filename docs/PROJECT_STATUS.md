# 專案狀態（2026-12-06，v2.5 美術重構後）

## 可運作的功能（未改動規則與存檔）

- 6×6（與既有 8×8 / 不規則）棋盤、橫列/直欄循環滑動、三消、重力補箱、連鎖、障礙（木箱/冰/鎖/破洞/輸送帶）——`src/game/engine/` 未修改。
- 70 個主線關卡、每日訂單、每日挑戰日曆（近三個月補送）、配送地圖、星級。
- 提示、重試（D101 移除復原與貓咪代送）。英文／繁中切換（D102）。
- 存檔格式未變（`src/shared/storage.ts` 未修改）。
- 3D 三種畫質 + 2D 省電版；WebGL 遺失 fallback。

## 本次變更檔案

新增：
- `src/game/ui/kit/{index.tsx,Icons.tsx,GameLogo.tsx}`、`src/styles/kit.css`、`src/styles/screens.css`
- `src/game/ui/StationNote.tsx`
- `src/game/render3d/{characters.ts,kitbash.ts,stationSet.ts,StationLayer.tsx}`
- `scripts/visual-snap.mjs`、`scripts/chrome-native.sh`
- `docs/{UI_DESIGN_SYSTEM,ENVIRONMENT_SPEC,SCENE_LAYOUT,CHARACTER_ANIMATION_SPEC,ASSET_PIPELINE,VISUAL_REFACTOR_PLAN,PROJECT_STATUS}.md`、`docs/screenshots/refactor/`

修改：
- `src/game/ui/{HomeScreen,Hud,DispatchTools,ResultModal,LevelSelect,DailyCalendar}.tsx`、`src/app/{GameShell,App}.tsx`、`src/main.tsx`
- `src/game/render3d/{HomeDiorama.tsx,GameCanvas.tsx,CameraRig.tsx,groundedModel.ts,props.ts}`
- `src/styles/game.css`（移除被取代的 v2.4 遊玩與海報規則）
- `playwright.config.ts`（新增可選 `PW_ANGLE`，預設仍為 swiftshader）、`scripts/visual-review.mjs`（提示按鈕名稱）
- `docs/{ART_DIRECTION,ASSET_LIST,PERFORMANCE_BUDGET}.md`、`DECISIONS.md`、`CLAUDE.md`

刪除：`src/game/ui/CatPoster.tsx`、`public/art/cat-poster.webp`。

## 測試紀錄（本機 M1 Pro，macOS，Chrome 158）

| 指令 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npm run test` | PASS 176/176（8 檔） |
| `npm run build` | PASS（3D chunk 1.02 MB / gzip 275 kB） |
| `PW_ANGLE=metal PW_CHROMIUM_PATH=$PWD/scripts/chrome-native.sh npx playwright test` | **PASS 17/17**，1 skipped（設計上跳過），7.1 分鐘；含桌面滑鼠與觸控：滑動、垂直/微小拖曳不扣步、直欄、鍵盤與箭頭、輸入鎖、勝敗流程、70 關 witness、每日訂單、2D 備援 |
| 同上但預設 swiftshader（軟體 GL） | 7 PASS / 10 FAIL：桌面測試在 `beforeEach` 等 `__ppe.rows()` 超過 5 秒。移除整個工作站後量測載入時間相同（8.3 秒），屬既有的軟體 GL 成本，不是本次回歸 |

E2E 之前一直失敗（0/10）的根因：終端機在 Rosetta（x86_64）下，Playwright 啟動的系統 Chrome 也跑 x86，V8 慢 20–50 倍。`scripts/chrome-native.sh` 改以 arm64 啟動後，3D 載入由 70–90 秒降到約 1 秒。

## 裝置

| 裝置 | 狀態 |
|---|---|
| 桌面 Chrome（headless，Metal）1366×768 / 1920×1080 / 2560×1440 | 截圖檢查完成；FPS 60（headless 取樣） |
| 平板橫向 1180×820、手機橫向 844×390、手機直向 390×844（Chrome 模擬） | 截圖檢查完成 |
| Android Chrome 實機 | **未測** |
| iOS Safari 實機 | **未測** |

## 已知問題 / 風險

- 角色無骨架：所有動作為整體變換；不可宣稱有揮手、拿夾板等肢體動畫。
- 角色 GLB 共約 2.5 MB、58k 三角形，未壓縮；手機下載與記憶體需實機確認。
- `game.css` 仍有多代覆寫規則，新畫面改用 `screens.css` 的新 class 隔離；後續應清理。
- 母版元素未做：廂型貨車、出貨口捲門、輸送帶腳架、3D 地圖節點、Tooltip、DailyOrderPanel、郵票收藏。
- Logo 字型依系統字型呈現，Windows/Android 可能有差異。
- 主觀視覺評分 71/100（`VISUAL_REFACTOR_PLAN.md`），未達 85 目標。

## 下一步最小工作項

1. Android / iOS 實機：載入時間、FPS、觸控滑動、safe-area。
2. 角色正式 Rig 與 clip（Blender，人工檢查）。
3. 角色 GLB Meshopt/Draco + KTX2 壓縮。
4. 廂型貨車與出貨口 Blender 腳本。
5. 清理 `game.css` 舊規則。
