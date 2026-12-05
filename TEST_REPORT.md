# TEST_REPORT — 規則 v2.1：Level Generator ＋ Solver、50 關、每日訂單

## v2.2（2026-12-05）— 輸送帶 / 鎖鏈箱 / 不規則棋盤 / 貨車與貓咪 / Kraft & Ink 美術

環境：雲端容器 Linux，Chromium 1243（SwiftShader WebGL），Bun 1.4.4。

| 命令 | 結果 |
|---|---|
| `bun run typecheck` | PASS |
| `bun run test`（Vitest，6 檔） | PASS 163/163（新增 `rules-v22.test.ts` 13 項；presenter 隨機對局涵蓋 70 關，時間軸最終盤面 = engine） |
| `bun run validate:levels -- --report docs/LEVEL_REPORT.md` | PASS：70 關合法、witness 決定性重播勝利、無運氣型關卡 |
| `bun run build` | PASS |
| `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium bunx playwright test --trace off` | 先前 15 項（桌面滑鼠＋手機觸控）PASS；「70 關鍵盤重播 witness 到勝利畫面」PASS（23.9 分鐘，Reduced Motion），過程中**沒有**任何 presenter 硬同步錯誤 |

未測（NOT RUN）：Android Chrome / iOS Safari 實機、實機 FPS。SwiftShader 截圖只代表外觀，不代表效能。
已知小問題：直向版面下方欄箭頭（DOM）會蓋到貨車車頂一小部分（不影響操作）。


執行日期：2026-12-04　環境：雲端 Linux 容器、Bun、Node 22、Chromium 1243（Playwright，SwiftShader 軟體 WebGL）

| 指令 | 結果 | 內容 |
|---|---|---|
| `bun run test` | **PASS** 129/129 | 原 91 項＋v2.1：棋盤大小/色數、補箱調色盤、validator、難度帶、產生器決定性、獨立種子、每日 seed；presenter 一致性含 7×7 冰凍與 8×8 產生關 |
| `bun run build` | **PASS** | `tsc -b` strict ＋ Vite build（由 E2E webServer 執行） |
| `bun run validate:levels` | **PASS** | 50 關全部 witness 勝利、窮舉不能太快過關、盲玩換 64 種子勝率 55–100%（無運氣關），見 `docs/LEVEL_REPORT.md` |
| `PW_CHROMIUM_PATH=… bun run e2e` | **PASS** 15/15（1 項依設計只在桌面跑） | 桌面＋Pixel 7 觸控：滑動、直欄、勝敗流程、鍵盤、**50 關 witness 鍵盤實玩到勝利（10 分鐘）**、每日訂單同日同盤＋勝利返回首頁 |
| 產生器決定性 | **PASS** | 連續兩次 `bun run generate:levels` 產出 md5 相同 |

未測：Android Chrome / iOS Safari 實機、實機 FPS、真人難度。

---

## 舊紀錄：Web Demo v1.1 ＋ 規則 v2（2026-11-19）

執行日期：2026-11-19　環境：雲端 Linux 容器、Bun 1.4.4、Node 22、Chromium（Playwright，SwiftShader 軟體 WebGL）

| 指令 | 結果 | 內容 |
|---|---|---|
| `bun run test` | **PASS** 91/91 | 規則 v2 34 項（直欄移動、火箭/炸彈產生與位置、爆炸連鎖、膠帶箱、冰凍、重力/補箱、PRNG、連鎖上限、勝敗優先、決定性）、30 關驗證、presenter 隨機遊玩與 engine 一致、滑動判定、store 流程 |
| `bun run build` | **PASS** | `tsc -b`（strict）＋ Vite build |
| `bun run validate:levels` | **PASS** | 30 關 schema / stable board / witness replay / 決定性 |
| `bun run e2e`（除 30 關重播） | **PASS** 12/12 | 桌面滑鼠 ×6、模擬觸控 Pixel 7 ×6 |
| `bun run e2e -- --grep "all 30"` | **PASS** 1/1（9.0 分鐘） | 桌面：30 關 witness 以鍵盤實際播放到勝利畫面 |

## E2E 項目（desktop-mouse 與 mobile-touch 各一次）
- U01 水平拖曳（拖 160px 仍只移一格）扣 1 步、盤面正確
- U02 只能橫移的關卡：垂直拖曳與小拖曳不扣步、沒有上下箭頭
- U10 第 6 關：垂直拖曳只把一欄移一格、扣 1 步、其他欄不變
- 勝利流程：第 1 關 witness → 結算 → 下一關 → 重新開始還原初始盤面
- U09 鍵盤 / 箭頭按鈕走同一路徑；resolving 中第二次輸入被忽略
- 失敗流程：第 1 關 9 步不勝 → 失敗畫面 → 重新開始

## 關卡 QA（`bun run validate:levels`）
「3 步內可勝？」為窮舉所有 3 步內操作的結果；「隨機策略勝率」為 200 局隨機操作。

| 關 | 名稱 | 直欄 | 步數 | 目標 | 見證解步數 | 3 步內可勝？ | 隨機策略勝率 |
|---|---|---|---|---|---|---|---|
| 1 | 新手配送 | — | 9 | R×16 | 3 | 是（3） | 7.0% |
| 2 | 左右開弓 | — | 10 | B×16 | 5 | 否（窮舉） | 5.0% |
| 3 | 雙色訂單 | — | 10 | G×32 + Y×28 | 5 | 否（窮舉） | 0.0% |
| 4 | 火箭出動 | — | 11 | R×24 | 5 | 否（窮舉） | 1.0% |
| 5 | 炸彈包裹 | — | 12 | B×24 + G×22 | 5 | 否（窮舉） | 1.5% |
| 6 | 直欄開放 | ✓ | 11 | Y×44 | 6 | 否（窮舉） | 0.0% |
| 7 | 縱橫交錯 | ✓ | 12 | R×34 + B×23 | 6 | 否（窮舉） | 0.0% |
| 8 | 四色快遞 | ✓ | 13 | R×51 + G×46 + Y×30 | 8 | 否（窮舉） | 0.0% |
| 9 | 大量出貨 | ✓ | 13 | B×40 | 8 | 否（窮舉） | 0.0% |
| 10 | 週末尖峰 | ✓ | 14 | R×56 + Y×65 | 9 | 否（窮舉） | 0.0% |
| 11 | 膠帶箱來了 | ✓ | 12 | 膠帶×5 + R×36 | 6 | 否（窮舉） | 0.0% |
| 12 | 拆箱達人 | ✓ | 13 | 膠帶×6 + G×70 | 6 | 否（窮舉） | 0.0% |
| 13 | 雙層膠帶 | ✓ | 14 | 膠帶×5 + B×46 | 7 | 否（窮舉） | 0.5% |
| 14 | 倉庫清空 | ✓ | 15 | 膠帶×9 + Y×59 | 10 | 否（窮舉） | 0.0% |
| 15 | 堆疊危機 | ✓ | 16 | 膠帶×6 + R×44 | 10 | 否（窮舉） | 0.0% |
| 16 | 冷凍貨物 | ✓ | 12 | 冰×5 + B×36 | 7 | 否（窮舉） | 0.0% |
| 17 | 解凍專家 | ✓ | 13 | 冰×6 + B×40 | 8 | 否（窮舉） | 0.0% |
| 18 | 冰庫深處 | ✓ | 14 | 冰×10 + G×32 | 7 | 否（窮舉） | 1.0% |
| 19 | 冰火交加 | ✓ | 15 | 冰×8 + Y×58 | 10 | 否（窮舉） | 0.0% |
| 20 | 急凍快遞 | ✓ | 16 | 冰×12 + R×34 | 11 | 否（窮舉） | 0.5% |
| 21 | 混裝貨櫃 | ✓ | 15 | 膠帶×4 + 冰×4 + Y×59 | 10 | 否（窮舉） | 0.0% |
| 22 | 三方訂單 | ✓ | 16 | 膠帶×4 + 冰×4 + G×64 | 10 | 否（窮舉） | 0.0% |
| 23 | 重型包裹 | ✓ | 16 | 膠帶×5 + 冰×5 + G×56 | 7 | 否（窮舉） | 0.0% |
| 24 | 連鎖倉庫 | ✓ | 17 | 膠帶×7 + B×56 | 10 | 否（窮舉） | 0.0% |
| 25 | 冰封倉庫 | ✓ | 17 | 膠帶×6 + 冰×8 + B×89 | 10 | 否（窮舉） | 0.0% |
| 26 | 午夜加班 | ✓ | 18 | R×70 + Y×79 + G×81 | 14 | 否（窮舉） | 0.0% |
| 27 | 鐵箱考驗 | ✓ | 18 | 膠帶×8 + R×49 | 14 | 否（窮舉） | 0.0% |
| 28 | 極地物流 | ✓ | 18 | 冰×12 + B×64 | 13 | 否（窮舉） | 0.0% |
| 29 | 全面封鎖 | ✓ | 20 | 膠帶×6 + 冰×8 + R×84 | 13 | 否（窮舉） | 0.0% |
| 30 | 傳說快遞員 | ✓ | 20 | 膠帶×8 + 冰×10 + Y×79 | 14 | 否（窮舉） | 0.0% |

目標數量以一層貪婪玩家校準（見 `LEVEL_DATA_SPEC` §4、`DECISIONS` D21）。**真人難度未測**。

## 未執行 / 未能驗證（NOT RUN）
- Android Chrome、iOS Safari **實機**：NOT RUN（無實機）。
- 實機 FPS / frame time / 記憶體 / draw calls：NOT RUN。容器內為軟體 WebGL，數字不具代表性。
- 玩家試玩（TEST_PLAN §4、30 關真人難度）：NOT RUN。

## 截圖
`docs/screenshots/`：01–06 為 v1 畫面；07 第 6 關直欄箭頭、08 第 25 關膠帶箱＋冰凍箱、09 第 29 關直向火箭、10 選關（30 關）。手機直向 Pixel 7。

---

## v2.3（2026-12-05）— 3D 倉庫舞台／手感／選關

環境：雲端 Linux 容器，Chromium headless + **SwiftShader 軟體 GPU**（沒有實體顯示卡），Playwright 模擬 Pixel 7 觸控與桌面滑鼠。

| 命令 | 結果 | 備註 |
|---|---|---|
| `bun run test` | **PASS** 171/171 | 新增 `tests/engine/stage.test.ts`：星星門檻、存檔新欄位與舊存檔相容、音階、章節對應 |
| `bun run build` | **PASS** | 主 chunk 339 kB（gzip ~105 kB）；Three/R3F/drei 獨立 `GameCanvas` chunk 1.01 MB（gzip 275 kB），只在進關卡時載入 |
| `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium bun run e2e` | **PASS** 16/17 + 單獨重跑 1/1 | 完整一輪中 70 關重播在舊的 25 分鐘上限跑到第 153 關逾時；上限改 45 分鐘後單獨重跑 **PASS（26.9 分鐘）**，無任何 `[presenter]` 硬同步錯誤 |

E2E 變更（皆非規則或資料變更）：
- **U09**：兩次 `ArrowRight` 改在同一個 task 內派送，並斷言第二次派送時 phase 確實是 `resolving`。原寫法在軟體 GPU 上，第一回合（0.2 秒平移）可能在兩次 `page.keyboard.press` 之間就播完，造成誤判；鎖輸入的邏輯本身沒變。
- 70 關重播與每日訂單：除原本的 Reduced Motion 外再切到 Low 畫質，並把總時限放寬到 45 分鐘（全螢幕舞台在軟體 GPU 上每幀較慢）。動畫與畫質不影響結果，這兩項測試同時也在驗證這點。
- 新增 **2D 備援**測試（桌面＋觸控）：無 canvas、滑動扣 1 步、第 1 關 witness 過關、顯示星星。

### 效能紀錄（`scripts/perf-probe.mjs`：idle 4 秒＋回合中 4 秒的 rAF）

| 裝置／設定 | CPU 降速 | FPS idle / 回合中 | p95 幀時間 | draw calls | 三角形 | DPR（自動降階後） |
|---|---|---|---|---|---|---|
| 模擬 Pixel 7，中，6×6 | 1× | 11.9 / 13.0 | 117 ms | 146 | 73k | 1.0 |
| 模擬 Pixel 7，中，6×6 | 4× | 9.6 / 10.1 | 133 ms | 146 | 73k | 1.0 |
| 模擬 Pixel 7，低，6×6 | 4× | 18.3 / 16.6 | 67 ms | 145 | 70k | 1.0 |
| 模擬 Pixel 7，中，8×8 冷凍庫 | 4× | 9.7 / 9.9 | 133 ms | 150 | 92k | 1.0 |
| 模擬 Pixel 7，高（含後製） | 4× | 4.8 / 7.4 | 267 ms | 2* | — | 1.5→1.0 |
| 桌面 1280×860，高 | 1× | 5.7 / 5.4 | 217 ms | 2* | — | 1.0 |

\* High 由後製 pass 收尾，`renderer.info` 只記到最後一次 render。

解讀：**這些 FPS 是 SwiftShader（CPU 模擬 GPU）的數字，不代表手機實際表現**。CDP 量測同一場景 JS 腳本時間約 **33 ms／秒**（每幀約 3 ms，4× 降速約 12 ms），其餘都是軟體 GPU 填色。合批後 draw call 從約 215 降到 146（貨箱零件、格子、陰影貼片全部 instanced），三角形從 124k 降到 73k（背景貨架改用平面方塊）。剩餘 draw call 主要是貨車與貓（各零件＋墨線外殼）。

### 未測 ⛔

- **Android Chrome 實機、iOS Safari 實機：未測**（雲端環境無實機）。請在手機打開預覽後：設定 → 畫質「中」，玩第 1 關（長連鎖）與第 151 關（8×8），觀察是否掉幀；若掉幀可改「低」或「2D」。
- 手機傾斜視差：Android 應直接生效；iOS 需在設定打開「背景視差」時同意動作感測權限。未實測。
- `navigator.vibrate`：Android Chrome 支援；iOS Safari 不支援（安靜略過）。未實測。

合批與背景減面之後（最後一次 commit）再跑 U01/U02/U10/勝利/失敗流程：**PASS 10/10**（桌面＋觸控）；`bun run test` **PASS 171/171**。
