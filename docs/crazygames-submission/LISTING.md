# CrazyGames 上架資料（2026-12-21）

Developer Portal 送審時直接複製下方英文欄位。封面圖在同一資料夾。

## 封面（已完成）

| 檔案 | 規格 |
|---|---|
| `cover-landscape-1920x1080.png` | 橫式 16:9 |
| `cover-portrait-800x1200.png` | 直式 2:3 |
| `cover-square-800x800.png` | 方形 1:1 |

三張都是遊戲內 3D 首頁場景（英文招牌）＋標題招牌；只寫遊戲名稱，無邊框、無「Play」「New」字樣、無 icon 或商店 logo（官方 game-covers 規範）。

## 預覽影片（待負責人錄製）

- 15–20 秒、≤ 50 MB、**無聲音**；兩個版本：1080p 橫式 16:9（1920×1080）與 1080p 直式 2:3（例如 1080×1620）。
- 第一幀與橫式封面一致（首頁場景）；不可有黑畫面／logo 轉場、上下黑邊、預設滑鼠游標、宣傳字、加速播放。
- 建議內容：首頁 1–2 秒 → 進關卡 → 滑動一排／一列消除 → 連鎖與火箭／炸彈 → 過關星星 → 小屋或百貨換裝 1–2 秒。
- 錄製時開 `?e2e` 以外的正常網址、英文介面；可先在設定把畫質調到最高。

## 標題

Parcel Pop Express

## 描述（Description）

Slide rows and columns of parcels to match three or more and get the little forest town's mail delivered on time!

Parcel Pop Express is a cozy match-3 puzzle game with a twist: instead of swapping tiles, you shift a whole row or column at once. Plan your slides, set off chain reactions, and craft rocket and bomb parcels to clear crates, ice and locks before you run out of moves.

Features:
- 300 hand-tuned levels across warehouse, harbor and cold-storage chapters
- New mechanics introduced one at a time: rockets, bombs, crates, ice, locks, holes and conveyor belts
- Daily Challenge with a streak calendar
- Earn coins to dress up your postal cat and decorate the Cat Cottage
- Rebuild the forest postal town, one building at a time
- Free hint every level, no timers, play at your own pace
- Progress is saved automatically

## 操作（Controls）

- Drag a row left/right or a column up/down to slide parcels (mouse or touch)
- Keyboard: W/A/S/D to select a row/column, Arrow keys to slide it
- Click / tap during a chain to speed it up

## 建議分類與標籤（Portal 內可選項為準）

- 分類：Puzzle（Match 3）
- 標籤：match 3, puzzle, casual, cute, cat, relaxing, 3d

## 上傳設定

- 上傳 `parcel-pop-express.zip`（`index.html` 在 zip 最上層）。
- **Progress Save：選「Yes, using the Data Module」**（否則存檔全部失效，見 `docs/CRAZYGAMES_PREP.md` 官方規範重點）。
- 支援：桌面＋手機（直式與橫式皆可）。
- 語言：English（另含繁體中文，依 SDK `systemInfo.locale` 自動切換，可在設定更改）。
- 廣告：Basic Launch 不接。
