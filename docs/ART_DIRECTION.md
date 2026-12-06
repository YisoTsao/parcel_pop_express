# 美術方向 v2.5：Handcrafted Retro Postal 3D

> 2026-12-06 起，視覺以 `docs/art-reference/ART_001_MAIN_MENU.png`、`ART_002_GAMEPLAY.png`、`ART_003_UI_DESIGN_SYSTEM.png` 三張母版為最高參考（Visual Source of Truth）。
> 若與根目錄舊版 `ART_DIRECTION.md`（v1.1 Kraft & Ink）衝突，**以本文件為準**。遊戲規則、存檔、操作精準度與效能仍高於任何裝飾性細節（見 DECISIONS D69）。

## 1. 一句話

精緻手作微縮物流小鎮：木製玩具、復古美式郵務品牌、暖色自然光。像擺在桌上的模型，而不是照片級寫實。

## 2. 品牌色票（程式中的唯一來源：`src/styles/kit.css` `:root`、`src/game/render3d/kitbash.ts` `PAL`）

| 名稱 | Hex | 主要用途 |
|---|---|---|
| Postal Forest | `#244D43` | 品牌主色、主要按鈕、步數章、屋頂、貨車車頭 |
| Warm Cream | `#FAEED8` | 紙張、按鈕底、文字反白 |
| Postal Red | `#C65D42` | 郵筒、印章、強調（貓咪代送、失敗、緞帶） |
| Vintage Blue | `#648B9B` | 次要票券、碼頭/冷凍章節裝飾 |
| Honey Gold | `#E4AD48` | 星星、鉚釘、目前關卡、燈光 |
| Dark Cocoa | `#513F33` | 正文字、描邊陰影 |
| Sage Green | `#91A783` | 進度條、完成狀態 |
| Kraft Paper | `#C7A574` | 紙箱、木牌、細框 |

貨箱四色（紅/藍/綠/黃）屬遊戲辨識色，沿用 `src/shared/parcelStyle.ts`，不併入品牌色調整。

## 3. 造型語言

- **UI**：復古郵務票券（齒孔邊）、郵票齒邊步數章、木製招牌、奶油紙張、郵務紅印章、森林綠緞帶、虛線手作縫線。禁止只靠「圓角 + 背景色 + box-shadow」的通用網頁卡片。
- **3D**：倒角玩具比例；每個物件有接觸陰影與落地點；不可漂浮。
- **字體**：中文 `Noto Sans TC / PingFang TC` 900 字重 + 字距；拉丁與數字用圓體（`Arial Rounded MT Bold / Nunito`）。所有文字由程式渲染。

## 4. 材質（`kitbash.ts` `FINISH`）

| 材質 | roughness | metalness | 用於 |
|---|---|---|---|
| wood 霧面木 | 0.78 | 0 | 桌、柵欄、棚架、樑柱 |
| paint 塗裝 | 0.58 | 0 | 招牌、手推車、窗框 |
| card 紙箱 | 0.88 | 0 | 紙箱、標籤、紙張 |
| metal 柔和烤漆金屬 | 0.42 | 0.35 | 郵筒、路燈、桌燈、吊燈 |
| fabric 布 | 0.95 | 0 | 花、輪胎、電線 |
| clay 陶土 | 0.90 | 0 | 花盆、馬克杯 |
| stone 石板 | 0.92 | 0 | 石板步道 |
| glow 發光 | — | — | 燈泡、燈籠（MeshBasic，不參與色調映射） |

禁止全場景共用同一組 roughness/metalness。木紋只用在牆板與地板，避免過量。

## 5. 燈光

- 遊玩：半球光（天空暖白、地面木色）+ 左上前方主光（暖），High 才開即時陰影；Medium 用一次性接觸陰影（ContactShadows frames=1）。
- 主選單：半球光 + 暖色主光（2048 陰影貼圖）+ 右前冷色補光，加淡霧使遠景退後。
- 不使用 Bloom、DOF、SSAO；亮點靠 `glow` 材質與暖色調，不靠後製泛光。

## 6. 視覺優先級

1. 棋盤與貨箱（遊玩畫面的最高優先，永遠不被 HUD 或裝飾遮擋）
2. 目標 / 步數
3. 工具列
4. 角色與站長指示
5. 環境（牆、貨架、窗、吊燈）——低對比、低飽和，不搶貨箱

## 7. 角色

小女孩站長（`public/art/cute-girl.glb`）與橘貓配送員（`public/art/orange-cat.glb`）只用既有 GLB，不重新生成、不改外觀與頭身比例。兩者都是無骨架單一網格（見 `docs/CHARACTER_ANIMATION_SPEC.md`）。正式場景中不可用 PNG 立牌取代 3D 角色。

## 8. 檢查方式

`node scripts/visual-snap.mjs <label>` 產生各解析度截圖 → 與三張母版逐項比較 → 依 `docs/VISUAL_REFACTOR_PLAN.md` §評分表打分。
