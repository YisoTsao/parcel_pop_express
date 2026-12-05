# TASKS — Web Demo v1.1 里程碑

狀態：✅ 完成並有測試／驗證　🟡 部分完成　⬜ 未開始　⛔ 未能驗證（需實機）

## M0 — Logic
- ✅ 純 TS engine：整列循環平移、批次消除（交叉只算一次）、重力、xorshift32 補箱、連鎖（64 輪上限 → `ENGINE_CASCADE_LIMIT`）、目標與勝敗（勝利優先）
- ✅ `TurnResult.events` 事件輸出（ROW_SHIFTED / MATCH_REMOVED / CELLS_FELL / CELLS_SPAWNED / OBJECTIVES_UPDATED / TURN_COMPLETED / LEVEL_WON / LEVEL_LOST）
- ✅ Level validator（schema、stable board、seed、ruleVersion、witness replay、決定性）＋ BFS solver（`solvable / unsolvable / unknown`）
- ✅ 10 關資料載入與驗證；`bun run validate:levels` 輸出最短解與隨機策略勝率
- ✅ Vitest：TEST_PLAN E01–E17 全部有對應測試

## M1 — Playable 3D Board
- ✅ R3F Canvas、正交相機（自動適配，不裁切外圈）、6×6 共用幾何貨箱、木製托盤
- ✅ Pointer Events + raycast 選列、28px 閾值、垂直/取消/離開畫布不扣步、一次最多一格
- ✅ DOM HUD：關卡、配送目標進度、剩餘步數、重新開始、音效、返回
- ✅ 左右輔助箭頭與鍵盤（↑↓ 選列、←→ 平移），與拖曳走同一條 `submitMove`

## M2 — Event Animation
- ✅ 依 events 播放：平移（含循環 wrap 視覺）、消除擠壓→膨脹→消失＋粒子、掉落彈跳、補箱從上方落入、連鎖 Combo 文字與衝擊波
- ✅ resolving 期間鎖輸入；重開/切關以 token 取消舊 timeline；畫質切換中途重建 Canvas 時直接同步到已提交狀態
- ✅ 動畫結束後比對 presenter 盤面與 `nextState.board`，不一致即強制同步（並有 2000 步隨機測試證明一致）
- ✅ Reduced Motion：時長縮為 12%、取消彈跳/傾斜/衝擊波，結果相同

## M3 — Visual Quality
- ✅ 圓角貨箱＋膠帶＋四種白色壓印（郵票/水滴/葉片/星星）＋正面標籤；DOM 圖示與 3D 貼圖共用同一組 SVG path
- ✅ 暖色主光（左上前）＋半球光、Neutral tone mapping
- ✅ Low / Medium / High 畫質（DPR、陰影方式、粒子上限），設定可即時切換並保存
- ✅ WebAudio 合成音效（首次互動才解鎖、可關閉、失敗不影響遊玩）
- ✅ WebGL 不支援 / context lost 的 fallback 畫面與重試
- 🟡 背景只有 CSS 天空/山丘，未做微縮物流站景物（P1）

## M4 — Test & Delivery
- ✅ `bun run test`、`bun run build`、`bun run validate:levels`
- ✅ Playwright：桌面滑鼠 + 模擬觸控（Pixel 7）各 6 項 E2E
- ⛔ Android Chrome / iOS Safari 實機測試、實機 FPS：**未測**（雲端環境無實機）
- ⬜ 5–10 位玩家訪談（TEST_PLAN §4）

## v2 — 方案 A（橫直滑動＋特殊箱＋障礙＋30 關）
- ✅ Engine v2：直欄移動（依關卡開放）、火箭/炸彈產生與連鎖啟動、膠帶箱（hp 1/2）、冰凍箱、三種目標；34 項規則單元測試
- ✅ 30 關：產生器（`bun run generate:levels`）＋驗證器（schema、witness replay、窮舉 3 步內不可勝、隨機勝率）
- ✅ Presenter：直欄拖曳/平移動畫、特殊箱壓印、膠帶箱/冰凍外觀、火箭光束與炸彈衝擊波、拆箱/解凍動畫、隨機遊玩下盤面與 engine 一致
- ✅ HUD：膠帶/冰目標圖示、上下箭頭、每關提示、選關 30 關、結算顯示特殊箱數
- ✅ E2E：直滑扣步、只能橫移的關卡直滑不扣步、30 關 witness 以鍵盤實際播放到勝利
- ⛔ 真人難度測試：未做（目標以貪婪模擬校準）

## v2.1 — Level Generator ＋ Solver（2026-12-04）
- ✅ 規則 v2.1：5–8 寬高、3–5 色（P 紫色愛心箱）；舊 30 關重播不變
- ✅ Level Solver 分析：需補貨標示、盲玩換種子勝率、窮舉不能太快過關、難度分級
- ✅ Level Generator：1–150+ 難度帶 profile；出貨 1–50 關（全數驗證通過）
- ✅ 每日訂單：當地日期 seed、首頁入口、連續天數
- ✅ 3D 棋盤支援 5×5–8×8、第 5 色
- ✅ 手感：連線預覽發光、連鎖音階/粒子/衝擊波遞增、勝利剩餘步數換金幣
- ⬜ 輸送帶、鎖定貨箱、不規則棋盤、第 6 色（51 關以後需要）
- ⬜ 配送飛行動畫、貨車出發、貓咪角色（需美術）
- ⛔ 真人難度測試、實機 FPS：未測

## 後續最小工作項
1. 找 5–10 位玩家試玩 30 關，依實際卡關率調整 `generate-levels.ts` 的 70% 係數與 slack。
2. 實機量測 FPS / draw calls，必要時把貨箱改為 InstancedMesh。
3. Home/選關加入微縮物流站背景（P1）、勝利鏡頭（P1）。
4. 本地匿名事件紀錄（ANALYTICS_PLAN）。

## v2.3 — 3D 倉庫舞台／手感／特效／選關（2026-12-05）
- ✅ 全螢幕舞台、Three.js 動態載入（獨立 chunk）、InstancedMesh 合批、2D DOM 備援、DPR 上限＋自動降階、High 墨線描邊＋紙紋後製
- ✅ 三層場景與視差、繞盤裝飾輸送帶、貨車月台、貓窩、三章節場景（總倉／碼頭／冷凍庫）、出貨單 HUD
- ✅ 彈簧跟手拖曳、放開前抖動＋紅墨邊預覽、郵戳→縮小→曲線飛向貨車／墨水溶解、貨車逐箱下沉、Combo 分級（音階、停格、推鏡、紙屑/膠帶/墨點）、長連鎖逐輪加速、過關貨車開走＋貓揮手
- ✅ 連鎖音階、手機震動（可關）
- ✅ 配送地圖選關、每日挑戰日曆、1–3 星
- ⛔ Android Chrome / iOS Safari 實機效能：雲端環境無實機，未測（見 TEST_REPORT）
- ⬜ 待需求方決定：上下輸送帶開放時機、第 1–5 關是否改 4 色（本次未動）
