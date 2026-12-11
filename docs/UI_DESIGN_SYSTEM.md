# UI Design System（ART_003）

> 資訊量、文案、尺寸與歐美玩家取向的通用規則見 `docs/UI_ART_GUIDELINES.md`。

元件庫：`src/game/ui/kit/`（React）＋ `src/styles/kit.css`（樣式與 token）。畫面組合樣式在 `src/styles/screens.css`。舊的 `src/styles/game.css` 僅保留尚未遷移的通用規則（棋盤箭頭基礎、combo、2D 備援、設定面板骨架等）。

## Token

- 色票：見 `docs/ART_DIRECTION.md` §2，CSS 變數 `--postal-forest`、`--warm-cream`、`--postal-red`、`--vintage-blue`、`--honey-gold`、`--dark-cocoa`、`--sage-green`、`--kraft-paper`（另有 `-dk`/`-lt` 明暗階）。
- 紋理：`--paper-grain`（SVG feTurbulence 紙纖維，內嵌 data URI，無圖檔）、`--wood-grain`（木紋）、`--airmail`（航空郵件紅藍斜紋）。
- 字體：`--kit-han`、`--kit-latin`、`--kit-num`；`--kit-display`（Meow Round＝jf open 粉圓子集，標題／按鈕／首頁看板，D93）。新增介面文字後執行 `scripts/fonts/subset_font.py` 重產子集，缺字會退回 `--kit-han`。

## 元件清單與狀態

所有可點元件都具 Hover（提亮）、Pressed（下沉 2px）、Focus（3px Honey Gold 外框）、Disabled（去飽和 + 60% 不透明）。

| 元件 | 檔案 / class | 用途 | 狀態 |
|---|---|---|---|
| GameLogo | `kit/GameLogo.tsx` | 主選單完整標誌；`compact` 用於遊玩右上角 | 完成（SVG） |
| PrimaryGameButton | `kit/index.tsx` `.kit-primary` | 開始/繼續配送；森林綠 + 紅白斜紋外框 + 金鉚釘 + 縫線 | 完成 |
| SecondaryGameButton | `.kit-secondary` (`tone-paper` / `tone-wood`) | 每日訂單、日曆、地圖 | 完成 |
| TicketButton | `.kit-ticket` | 齒孔票券（blue/gold/cream） | 完成（目前主選單未用，保留給郵票收藏等） |
| PostalIconButton | `.kit-iconbtn` | 返回、設定 | 完成 |
| ToolButton | `.kit-tool` / `.accent` / `.active` | 提示、重試（D101） | 完成 |
| PostalLabel | `.kit-label` | 主線配送 / 每日挑戰 / 特別訂單標籤 | 完成（尚未在畫面使用） |
| LevelBadge | `ui/Hud.tsx` `LevelTitle` `.level-badge` | 綠色關數 + 牛皮木牌關名 | 完成 |
| ObjectiveCounter / OrderTicket | `Hud.tsx` `ObjectiveBar` `.order-ticket` | 目標圖示、數量、進度條、完成勾 | 完成 |
| MoveCounter | `Hud.tsx` `.move-stamp` | 郵票齒邊步數章；≤2 步轉紅並脈動 | 完成 |
| ProgressBar | `.kit-progress` | sage / gold | 完成 |
| PostalStamp | `.kit-stamp` | 「配送完成 DELIVERED」圓形郵戳 | 完成 |
| CharacterDialogue | `.kit-dialogue` | 頭像 + 名牌 + 對話 | 元件完成；遊玩畫面改用 StationNote（釘在牆上的站長指示） |
| StationNote | `ui/StationNote.tsx` | 站長指示：關卡提示、連鎖、低步數、勝敗台詞 | 完成 |
| Tooltip | — | — | **未做**（目前用 `title` 屬性；需求見下） |
| GameModal | `.kit-modal` + `.kit-ribbon` | 牛皮紙面板 + 緞帶標題 | 完成 |
| VictoryPanel / DefeatPanel | `ui/ResultModal.tsx` | 緞帶、郵戳、配送單列表、星級、按鈕 | 完成 |
| DailyOrderPanel | — | 每日訂單明細面板 | **未做**（現由主選單列 + 日曆承擔） |
| HomePlace（首頁徽章） | `ui/HomeScreen.tsx` `.home-place` | 貓咪小屋／森林百貨圓形彩繪徽章＋名牌、可處理時紅點 | 完成（D92） |
| CommissionBoard（委託板） | `ui/CommissionBoard.tsx` `.commission-board` | 首頁三張委託票券（主線／小屋／每日），可收合 | 完成（D91） |
| ParcelLoot（包裹開箱） | `ui/ResultModal.tsx` `.parcel-loot` | 結算材料、加急章、郵票、擴建或施工進度 | 完成（D83/D90） |
| DeliveryMapNode | `screens.css` `.select .node` | 圓形木徽章；完成綠、目前金、未解奶油 | 完成（CSS 版；母版中的 3D 小島節點未做） |

## 規則

1. 動態數值、按鈕文字一律程式渲染；不得把母版裁成整張背景。
2. 新增按鈕先選既有元件；需要新樣式時加到 `kit.css` 並更新本表。
3. 測試 id 不可改名：`continue`、`daily`、`daily-calendar`、`open-map`、`level-pill`、`goal-*`、`moves`、`restart`、`arrow-*`、`result-won/lost`、`next-level`、`retry`、`move-bonus`、`result-stars`、`cal-today`、`cal-play-today`、`level-N`。
4. 尺寸類別（`screens.css` 結尾）：≥1800×1000 與 ≥2400×1300 以 `zoom` 放大 HUD；矮橫向（≤520px 高）縮小 HUD、隱藏站長指示與 Logo；直向手機 HUD 兩列、工具鈕圖示在上。

## 待補資產需求

- 正式 Logo 向量檔（目前為程式 SVG 重繪，字體依系統可用字型而略有差異）。
- ~~品牌圓體中文字型~~：已採用 jf open 粉圓子集（D93），自行託管，不外連。
- Tooltip、DailyOrderPanel、郵票收藏、公告、遊戲說明面板。
