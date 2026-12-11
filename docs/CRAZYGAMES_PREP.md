# CrazyGames 上架前準備（2026-12-11 盤點）

## 目前進度

已完成一次建置與資產體積盤點。首次載入的實際下載清單尚未驗證，GLB 與背景音樂尚未壓縮，程式、版面、SDK 與 lockfile 的調整也尚未開始。

下次先從待辦第 1 項開始，記錄首次進遊戲的網路請求，確認服裝和家具是否已按需載入。廣告功能留待後續決定。

## 已量測

- `npm run build`：PASS（vite 1.7s；npm 對 Node v22 有版本警告，不影響產出）。
- JS 總量約 1.9 MB（gzip 約 0.5 MB）；最大 chunk `react-three-fiber.esm` 943 KB（gzip 252 KB）。JS 不是瓶頸。
- `dist/` 共 **79 MB**，`public/` 共 60 MB 以上，**資產才是主要問題**：
  - `public/art/cat/collection/`：43 MB，92 個檔案（服裝 GLB 單檔 0.2–3 MB，例：`firework-yukata.glb` 3.0 MB、`crimson-shrine.glb` 2.3 MB）
  - `public/art/cat/house/`：3.3 MB
  - `public/art/orange-cat-origin.glb`：2.4 MB（`src/` 內沒有引用，疑似未使用的原始檔）
  - `public/audio/space-jazz.mp3`：4.2 MB
  - `cat-master.glb` 1.7 MB、`forest-interior.glb` 1.5 MB、`cute-girl.glb` / `orange-cat.glb` 各 1.2 MB

## 待辦（依優先序）

1. **確認首次載入路徑**：只預載棋盤、首頁角色與 UI；服裝與家具 GLB 改成開啟衣櫥或小屋時才載入（先確認目前是否已是 lazy）。
2. **壓縮 GLB**：用 `gltf-transform optimize`（meshopt、webp 貼圖、resize 1024）處理 `collection/`、`house/` 與角色模型，預期可縮小 60–80%。壓縮後要用 `scripts/visual-snap.mjs` 比對外觀。
3. **移出未使用檔案**：`orange-cat-origin.glb`，以及 collection 內 png/webp 重複的縮圖。
4. **音樂**：`space-jazz.mp3` 轉成 96 kbps，或改用 ogg/opus，並延遲到第一次互動後才載入。
5. **橫向桌面版面**：棋盤置中，兩側放場景，HUD 不可蓋住棋盤；新樣式寫在 `screens.css`。
6. **接 CrazyGames SDK v3**：`loadingStart/Stop`、`gameplayStart/Stop`（關卡開始／結束、暫停）、`happytime`（過關）、rewarded 廣告（若要加，需另寫 DECISIONS），存檔改用 SDK data 模組，並以 localStorage 作 fallback。
7. **清理 lockfile**：目前同時有 bun.lock、package-lock.json、pnpm-lock.yaml，需擇一保留。
8. **上傳前驗證**：重新 build、量 dist 大小、跑 E2E，並在 CrazyGames QA 工具中測試。
