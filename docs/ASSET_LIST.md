# 資產清單（2026-12-06 盤點）

分類：A 直接沿用｜B 需調材質｜C 需改模型｜D 可 Blender 程序化｜E 需 Tripo/外部美術｜F 需 Rigging/動畫。
「執行期使用」= 目前程式真的載入。

## 既有檔案 `public/art/`

| 檔案 | 大小 | 內容 | 執行期使用 | 分類 | 備註 |
|---|---|---|---|---|---|
| cute-girl.glb | 1.27 MB | 小女孩站長，單網格 28.7k tri，無骨架 | ✓ 主選單、遊玩（橫向） | A + F | 手臂以頂點重擺；需正式 Rig（CHARACTER_ANIMATION_SPEC §4） |
| orange-cat.glb | 1.29 MB | 橘貓配送員，單網格 29.9k tri，無骨架 | ✓ 主選單、遊玩 | A + F | 尾巴 shader 擺動；需正式 Rig |
| forest-exterior.glb | 0.69 MB | 森林物流站外觀（Blender `scripts/art/forest.py`） | ✓ 主選單 | A/B | 草地色執行期調整；可改腳本加入招牌/裝貨棚以省執行期組裝 |
| parcel.glb | 28 KB | 倒角箱身（Blender `scripts/art/depot.py`） | ✓ 棋盤貨箱 | A | |
| post-office.webp | 12 KB | 地圖章節明信片 | ✓ 配送地圖 | A | |
| forest-interior.glb | 1.5 MB | 舊版室內場景 | ✗ | — | 已被 `stationSet.ts` 取代；可刪除（需使用者同意） |
| director.glb / director.webp | 189 KB / 5 KB | 舊局長模型與肖像 | ✗ | — | 同上 |
| loading-rack.glb | 246 KB | 舊裝卸貨架 | ✗ | — | 同上 |
| workshop / harbor / cold-store / forest-office / postmistress .webp | 0.04–0.39 MB | 舊 2D 背景與立牌 | ✗ | — | 舊版點陣背景，不符「不可用整張圖當背景」規則；保留檔案未刪 |

已刪除：`cat-poster.webp`（D67 的平面貓海報，違反「正式場景角色不可用 PNG」，見 D69）。

## 程式化資產（無檔案，`src/game/render3d/kitbash.ts`、`props.ts`、`scenery.ts`、`stationSet.ts`）

| 資產 | 製作方式 | 狀態 | 分類（若要轉正式 GLB） |
|---|---|---|---|
| 郵筒、路燈、牆燈、柵欄、石板路、手推車、裝貨棚、花叢/花盆/灌木、紙箱 | 倒角 primitive + 共用材質 | 完成 | D |
| 站長工作桌（桌燈、鈴、杯、紙、夾板） | 同上 | 完成 | D |
| 牆面貨架、吊燈、窗戶 | 同上 | 完成 | D |
| 木板牆、品牌招牌、郵務布旗、花園窗景 | Canvas 貼圖 | 完成 | D（招牌字可維持貼圖） |
| 配送貨車 | `props.ts` primitives，品牌塗裝 | 完成（平板車） | C/D：母版為廂型車 + 爪印，需新模型 |
| 外圈輸送帶、轉盤、滑道、裝貨平台 | `scenery.ts` | 沿用 | D：支撐腳架與轉角罩仍可加強 |
| GameLogo | SVG（`ui/kit/GameLogo.tsx`） | 完成（程式重繪） | E：正式向量 Logo |
| UI 圖示 | SVG path（`ui/kit/Icons.tsx`） | 完成 18 個 | — |

## 缺少的正式資產（未完成，依優先級）

| 優先 | 資產 | 原因 | 建議製作 |
|---|---|---|---|
| P0 | 女孩/貓骨架與動畫 clip | 現無骨架，僅程序化整體動作 | Blender 人工 Rig（F） |
| P1 | 廂型配送車 GLB（森林綠車頭、奶油車廂、爪印） | 母版 ART_001/002 | Blender 腳本（D） |
| P1 | 正式 Logo 向量 + 品牌圓體字型授權 | 目前為系統字型 SVG | 外部美術（E） |
| P2 | 3D 地圖節點小島（DeliveryMapNode） | 母版 ART_003 右下 | Blender（D） |
| P2 | 輸送帶腳架、轉角罩、出貨口捲門 | ART_002 右側 | Blender（D） |
| P3 | 郵票收藏、公告、遊戲說明面板圖示 | 母版次要按鈕 | SVG（程式） |

未經授權不使用 Tripo 或任何付費 API。
