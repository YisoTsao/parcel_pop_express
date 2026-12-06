# 效能預算

目標：桌面 60 FPS、行動 30 FPS 以上（需實機確認）。

## 預算

| 項目 | 手機（Medium） | 桌面（Medium/High） |
|---|---|---|
| Draw calls（遊玩） | ≤ 120 | ≤ 160 |
| 三角形 | ≤ 120k | ≤ 260k |
| Shader programs | ≤ 30 | ≤ 30 |
| DPR 上限 | 1.5（Low 1） | 1.5 / 2（High） |
| 陰影 | 無即時陰影，一次性接觸陰影 | High：1024 陰影貼圖 |
| 角色 GLB | 只載橘貓擺設 + 女孩不顯示（直向） | 兩者 |

## 實測（2026-12-06，M1 Pro，Chrome 158 headless，ANGLE Metal，dev server，第 6 關）

| 視窗 | 畫質 | FPS（`__ppeFps`） | Draw calls | 三角形 | Programs | 貼圖 | 幾何 |
|---|---|---|---|---|---|---|---|
| 1920×1080 | Medium | 60 | 115 | 138,488 | 25 | 26 | 76 |
| 1920×1080 | High | 60 | 154 | 251,828 | 24 | 26 | 76 |
| 390×844 | Medium | 60 | 105 | 104,312 | 25 | 22 | 66 |

重構前同關 1366×768 Medium：約 100 draw calls、64,946 三角形、33 programs。三角形增加主要來自兩個角色 GLB（約 58.6k）。靜態道具經 `bakeStatic()` 合併後 draw calls 由 328 降到 144（1366×768 Medium 量測），隨後再延後載入。

**這些是桌機 headless 數據，不代表手機實機效能；Android Chrome / iOS Safari 實機尚未測試。**

## 已採用的手段

- 靜態道具合併（每材質一個網格）、幾何/材質快取共用（`Kit`）。
- 棋盤優先：工作站道具與 2.5 MB 角色 GLB 在棋盤完成配置後 120ms 才開始載入，且在獨立 Suspense 中，不阻擋可操作棋盤。
- 主選單減少動態時 `frameloop="demand"`。
- 3D 與選單分 chunk；選單不下載 Three.js 遊玩 chunk。
- AdaptiveDpr：FPS < 42 時逐步降低 DPR。

## 待評估

- 角色 GLB 壓縮（Draco/Meshopt + KTX2）：可把 2.5 MB 降到約 0.6 MB；需加入 decoder。
- 角色減面（LOD）：手機版 10k tri 以下。
- Instancing：棧板紙箱、石板目前已合併；若要個別動畫再改 InstancedMesh。
- 軟體 GL（swiftshader）下第一次進入遊玩約 8.3 秒；與重構前相同（移除工作站後量測相同），屬既有成本：parcel.glb + 全部 shader 編譯。

## 可重現檢查

- `node scripts/visual-snap.mjs` 產生截圖；`scripts/perf-probe.mjs`、`scripts/visual-review.mjs` 為既有工具。
- 執行期 `window.__ppeGl.info.render`（dev 或 `?e2e`）。
