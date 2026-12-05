# DECISIONS — Web Demo v1.1 實作取捨紀錄

依 `CLAUDE.md` §2：文件衝突或重大取捨記錄於此。核心規則一律以 `GAME_RULES.md` 為準，未修改任何規則。

| # | 項目 | 文件差異 / 問題 | 決定 | 理由 |
|---|---|---|---|---|
| D1 | Package manager | `CLAUDE.md` 寫 `npm run …`；需求方要求 `bun install` / `bun run dev` | 使用 **bun**（`bun.lock`），scripts 與 npm 相容 | 需求方明確指定；CLAUDE.md 允許「沿用 repo 的 package manager」 |
| D2 | 狀態管理 | `CLAUDE.md` 建議先用 reducer、必要才加 Zustand；需求方明確指定 Zustand | 只用 **一個** Zustand store（`game/state/gameStore.ts`），另一個極小 store 只放棋盤列的螢幕座標 | 需求方指定；未同時導入多套狀態來源 |
| D3 | 文件位置 | 規格包原本在 repo 外 | 規格 `.md` 放在 repo 根目錄；規格包原 README 改名 `SPEC_README.md`；`README.md` 改為實際啟動說明 | `CLAUDE.md` 要求從根目錄閱讀 |
| D4 | 關卡資料位置 | `LEVEL_DATA_SPEC` 寫 `data/levels.v1.json`，`TECH_ARCHITECTURE` 寫 `src/game/data/` | 單一來源 `src/game/data/levels.v1.json` | 避免兩份副本不同步 |
| D5 | 第 3 關名稱 | 名稱「收集紅箱」但目標是 `B×3`，witness 也只收藍箱 | **只改名稱**為「目標追蹤」，目標/seed/盤面/witness 不變 | 名稱是顯示文字，目標是規則資料；改目標會讓 witness 失效 |
| D6 | 關卡可解性 | 10 關皆為「一步可勝」的技術驗證 fixture（`LEVEL_DESIGN` §2 已註明） | 保留原資料；全部通過 schema、stable board、witness replay、BFS（最短解 1 步） | 無無解關卡，不需修正；難度曲線需後續重新設計（見 TASKS 待辦） |
| D7 | 事件形狀 | `GAME_RULES` §8 寫 `CELLS_FELL {from,to}`、`CELLS_SPAWNED {position,color}` | 每一連鎖輪各發 **一個** 事件，內含陣列 `falls[]` / `spawns[]`；所有事件帶 `turn` | 同一輪的掉落/補箱需同時播放；資訊與規格相同 |
| D8 | 回合狀態 `resolving` | `GAME_RULES` 的 status 含 `resolving` | Engine 同步算完整回合，只輸出 `ready/won/lost`；`resolving` 由 store 的 `phase` 表示並鎖輸入 | Engine 不得依賴動畫時間 |
| D9 | 滑動閾值 | `UI_UX_SPEC`：28px 且 `|dx|>|dy|×1.25`；`TECH_ARCHITECTURE`：`×1.3` | 28px 且 `×1.3` | 技術以 `TECH_ARCHITECTURE` 為準 |
| D10 | 動畫時長 | `UI_UX_SPEC` 與 `ART_DIRECTION` 數值略不同 | 採 `ART_DIRECTION` / `TECH_ARCHITECTURE`（平移 200ms、消除 180ms、掉落 180–280ms、補箱 ~220ms） | 視覺以 `ART_DIRECTION` 為準 |
| D11 | 畫質分級陰影 | 表格：Medium「少量接觸陰影」、High「有限 shadow map」 | Low＝貨箱下方假陰影貼片；Medium＝drei `ContactShadows`；High＝2048 shadow map | 對應 `TECH_ARCHITECTURE` §7 |
| D12 | Tone mapping | 需固定 | `NeutralToneMapping` + sRGB | 色相最接近 HUD 色票，不把黃箱沖白 |
| D13 | 粒子隨機 | 規則禁止動畫使用 RNG | 粒子噴散方向用 `Math.random`（只在 render3d，純視覺），規則 RNG 只在 engine 的 xorshift32 | 不影響任何盤面或結果 |
| D14 | StrictMode | React StrictMode 開發期會重複 mount，導致 `useMemo` 建立的 GPU 資源被提前 dispose | 不使用 `<StrictMode>` | 避免開發模式下貼圖失效 |
| D15 | 參考圖 | 參考圖含紫色箱、火箭、炸彈、木箱、愛心/鑽石、角色 | 只取「圓角膠帶貨箱、木製托盤、奶油色面板」風格；**不加入**第 5 色、特殊箱、障礙、經濟系統 | P0 範圍禁止（`GAME_RULES`、`ART_DIRECTION` §9） |
| D16 | E2E 偵錯掛鉤 | E2E 需要讀取狀態 | 開發模式或 `?e2e=1` 時提供唯讀 `window.__ppe`（狀態快照、列座標、關卡清單） | 遊戲本身從不使用 witness 幫助玩家 |

## v2（2026-11-19）— 方案 A：橫直滑動＋特殊箱＋障礙＋30 關

| # | 項目 | 問題 | 決定 | 理由 |
|---|---|---|---|---|
| D17 | P0 範圍變更 | `CLAUDE.md` §4 / `GAME_RULES` v1 禁止特殊箱、障礙；需求方反映「只能橫移、關卡太短」並在決策卡選擇方案 A | 規則升級為 **v2.0.0**：直欄滑動（依關卡開放）、火箭/炸彈、膠帶箱、冰凍箱、`clearCrates`/`breakIce`。`GAME_RULES.md` 改寫為 v2 權威規格 | 需求方明確選定；仍不做彩虹箱、第 5 色、體力/IAP/廣告 |
| D18 | 直欄開放時機 | 一開始就能直滑會讓教學變複雜 | 第 1–5 關只開放橫排（教火箭、炸彈），第 6 關起 `allowColumnMoves: true` | 漸進教學；舊玩法保留在前段 |
| D19 | 特殊箱產生位置 | 需要決定性規則 | 第 1 輪優先放在玩家移動的那排/欄；炸彈優先交叉格；其餘取最下、最左 | 與一般三消直覺一致且完全決定性 |
| D20 | 冰被爆炸波及 | 可選「移除」或「只解凍」 | 只解凍，不移除、不計收集 | 冰凍箱是「多一層保護」，避免炸彈讓冰目標太容易 |
| D21 | 關卡難度校準 | 30 關手工調整成本高 | 以一層貪婪模擬校準目標（貪婪在 `moveLimit−slack` 步內收集量的 70%），並窮舉證明第 2 關起 3 步內無法過關 | 可重現、可驗證；**限制**：真人難度尚未經玩家測試 |
| D22 | 舊關卡 | v1 的 10 關是一步可勝的技術 fixture，且規則版本不同 | 移除 `levels.v1.json`，30 關全部重新產生 | 不允許以新規則讀舊版本關卡（LEVEL_DATA_SPEC §1） |
| D23 | 鍵盤操作 | v1 用 ↑↓ 選排 | ←→ 平移選取排；可直滑關卡 ↑↓ 平移選取欄（只能橫移的關卡仍為選排）；W/A/S/D 移動選取格 | 方向鍵直接對應移動方向 |
| D24 | HUD 即時進度 | engine 只在回合末發 `OBJECTIVES_UPDATED` | presenter 每播完一輪消除就由事件累加（收集色、拆箱數、解凍數）更新 HUD，回合末再以 engine 值覆蓋 | 目標不會在畫面清除前先跳；最終值仍以 engine 為準 |

## v2.1（2026-12-04）— Level Generator ＋ Level Solver、難度曲線、每日訂單

| # | 項目 | 問題 | 決定 | 理由 |
|---|---|---|---|---|
| D25 | 棋盤大小與顏色數 | 需求方難度規劃要 5×5/3 色、7×7/5 色、8×8；`GAME_RULES` v2 固定 6×6/4 色 | 規則升 **v2.1.0**：每關 `width/height` 5–8、`colors` 3–5（第 5 色 P 紫色愛心箱）；補箱 `state % colors` | 需求方明確要求；`colors=4` 與 v2.0 位元相同，舊 30 關 witness 全數照樣勝利（已驗證） |
| D26 | 第 1 關「9 步 16 紅、盤面只有 11 紅」 | 需求方質疑可解性 | `GAME_RULES` §6 已明定補箱順序與種子，Solver 一直跑真實引擎（含補箱），**不需另行假設**。舊第 1 關見證解 3 步可勝；換 200 個獨立種子，看不到未來補箱的貪婪玩家仍勝 95% | 文件已定案；問題不在第 1 關，而在舊第 6/8/10 關只對單一種子成立（換種子勝率 38%/39%/14%） |
| D27 | 公平性校準 | 舊產生器用「單一種子、看得到補箱」的貪婪解定目標 → 運氣型關卡 | 新產生器用**看不到補箱的盲玩貪婪**（只看放手前畫面上的第一輪消除）在 48 個種子上校準，再用 64 個**保留種子**檢查；驗證報表用另一組 64 個種子 | 玩家看不到未來補箱；目標應在大多數種子下都能達成 |
| D28 | 種子獨立性 | `xorshift32` 連續狀態當作不同種子，其實是同一條補箱序列錯開一格（高度相關） | 替代種子改用 murmur3 finaliser 雜湊獨立產生（`altSeeds`），有單元測試 | 之前的「換種子」統計被嚴重低估變異 |
| D29 | 難度曲線 | 需求方表格 1–151+ | `levelgen/ramp.ts` 依帶狀產生 profile；每帶內勝率門檻由高到低，每帶第 5 關為喘息關。**出貨 1–50 關**；51+ 可由 CLI 預覽 | 對應需求方「首批 50 關」 |
| D30 | 「上下輸送帶」「鎖定貨箱」「不規則棋盤」「第 6 色」 | 引擎尚無這些機制 | profile 以 `pendingMechanics` 標示；產生器仍產出可解關卡（只用已實作機制）。每日訂單只抽已實作機制的帶 | 不在未設計規則前自行發明機制 |
| D31 | 直欄滑動 vs「上下輸送帶」 | 表格 51–75 的「上下輸送帶」可解讀為玩家直滑 | 解讀為**新的自動輸送帶機制**（未實作）；玩家直欄滑動仍沿用 D18 從第 6 關開放 | 已核准的 v2 設計；如需改回 51 關才開放直滑，只要改 ramp |
| D32 | 「木箱障礙」 | 31–50 帶 | 使用既有膠帶箱 tile（1/2 層），顯示名稱改為「木箱」 | 不另造新 tile；外觀可在美術階段更換 |
| D33 | 每日訂單 | 需要固定日期 seed | `dailySeed(YYYY-MM-DD)`＝FNV-1a；以玩家**當地日期**；週一最易、週日最難；瀏覽器內即時產生（約 0.1–0.3 秒）並快取 | 不需每天手動製作內容；同一天所有人同一盤 |
| D34 | 手感項目優先順序 | 需求方清單 7 項 | 先做低成本高影響：連線預覽發光、連鎖音階/粒子/衝擊波遞增、勝利剩餘步數換金幣（純顯示，不做經濟系統）。拖曳跟手＋放開吸附、擠壓回彈原本已有。配送飛行、貨車、貓咪需美術資產，排後 | 成本/影響比 |
