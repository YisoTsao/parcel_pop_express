# 上架準備表（CrazyGames Basic Launch）

2026-12-31，依同日 QA 報告（基準版本 `3e81320`）修正後填寫。結論：**程式面已可做官方 Preview 驗收；仍不建議直接送審**，因為下方「未驗證」的項目只能由人在實機與 Developer Portal 完成。

## 狀態

| 項目 | 狀態 | 證據或還缺什麼 |
|---|---|---|
| 新手第一關（22 綠／10 步、可跳過教學、失敗後引導） | 通過（程式） | `tests/engine/release-qa.test.ts`、`docs/DIFFICULTY_TUNING.md`；缺兩位沒玩過的真人試玩 |
| 300 關見證解、重播一致 | 通過 300/300 | `docs/LEVEL_REPORT.md`（含關卡檔 SHA-256） |
| 2D／無 WebGL：首頁、換裝、棋盤演出 | 通過（雲端 Chromium） | `tests/e2e/release-qa.spec.ts` |
| 9 種尺寸：教學泡泡不遮擋、文字 ≥ 11px、不橫向捲動 | 通過（模擬尺寸） | 800×450、821×462、907×510、1216×684、1366×768、390×844、844×390、320×568、430×932 |
| 商店購買 240→185、穿戴、重新載入 | 通過 | 同上 E2E |
| SDK：開場期限、gameplayStart／Stop 成對、存檔走 SDK | 通過（用假的 SDK 記錄事件） | 缺官方 Preview 工具的真實 SDK 驗證 |
| 存檔衝突（SDK 失敗那次的本機進度） | 通過（單元測試） | 缺真實帳號、跨裝置驗證 |
| 正式包沒有測試入口 | 通過 | `node scripts/check-release.mjs` |
| 總大小 ≤ 250 MB、≤ 1500 檔 | 通過：約 60 MB、262 檔 | `docs/RELEASE_FILES.md` |
| 首次下載 < 20 MB、可玩 ≤ 20 秒 | 通過（雲端量測） | 新玩家到教學出現 2.7～3.9 MB、6～8 秒（含 10 Mbps 限速；未壓縮傳輸、軟體繪圖）；再過 4 秒累計約 6 MB。正式網域未量 |
| 英文介面 | 部分通過 | 新字串都有英文，主要頁面已截圖檢查；缺母語者校稿 |
| 不含廣告、真錢、新貨幣 | 通過 | 沒有新增 |

## 未驗證（需要人或實機）

- iPhone Safari、Android Chrome 實機：觸控、旋轉、切到背景再回來、音效恢復、記憶體。**通過前不要在送審表宣告支援手機。**
- 桌面 Edge、Safari，以及有真正顯示卡的 Chrome（雲端只有軟體繪圖，看不出幀率）。
- CrazyGames 官方 iframe 與 Preview 工具：SDK 事件、靜音、雲端存檔、登入與登出。
- 正式網域的載入時間；兩位新手試玩；角色、模型、音樂、字體的授權證明。
- 封面三種比例、兩支真實遊戲影片、英文介紹。

## 官方 Preview 驗收步驟

1. 上傳 `bun run build` 產生的 `dist/`，或用外站網址並加上 `?portal=crazygames`。Portal 要選「Progress Save」。
2. 清掉進度開啟：應直接進第 1 關；棋盤出現後看到一次 `gameplayStart`，不必先點擊。
3. 走完教學並過關（出現 `gameplayStop`）→ 開設定（stop）→ 關設定（start）。切換分頁時不應出現 stop，這是官方要求。
4. 第 2 關過關 → 森林百貨試穿、購買、換上 →「回去配送」應進第 3 關。
5. 重新整理：關卡、金幣、服裝都在。登入另一個帳號、再登出，確認進度的去向符合預期。
6. 在 Portal 切靜音：音樂與音效都要停，遊戲內的開關不變。

## 重跑測試

```bash
bun run test --testTimeout=60000
bun run validate:levels -- --report docs/LEVEL_REPORT.md
bun run build && node scripts/check-release.mjs --report docs/RELEASE_FILES.md
bun run e2e                       # 全部；只跑本次項目：bunx playwright test release-qa
```

專案的單元測試是 Vitest，要用 `bun run test`；`bun test` 會啟動 Bun 自己的測試工具，不適用。

## 雲端環境的已知失敗

沒有顯示卡、用軟體繪圖時，下列 3D 測試會逾時。前兩項（`cat.spec.ts`）先前已有記錄，win flow 這次用修改前的版本（`3e81320`）重跑，同樣失敗。請在有顯示卡的電腦上再跑一次：

- `cat.spec.ts`：3D home…、V2 drag…（桌面）
- `game.spec.ts`：win flow（桌面）
- `game.spec.ts`：levels 1–100 in order…（桌面）。3D 下第 1～67 關依序全部過關，到第 68 關時用完 45 分鐘上限。第 68～100 關和 101～300 關的抽樣（共 73 關）改用 2D 棋盤重播，全部過關。

`cat.spec.ts` 兩項這次沒有用修改前的版本重跑。`house-v5` 的 orders a stage、首次教學、`game.spec.ts` 的 daily order 在多組測試同時執行時逾時，單獨重跑都通過。
