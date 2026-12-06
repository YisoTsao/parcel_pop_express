# 環境規格（3D 場景物件）

## 共用道具組 `src/game/render3d/kitbash.ts`

`Kit` 依尺寸快取幾何、依（顏色, 材質類型）快取材質；`bakeStatic()` 把靜態群組合併成「每種材質一個網格」以控制 draw call。

| 道具 | 函式 | 用於 |
|---|---|---|
| 郵筒 | `mailbox` | 主選單 |
| 復古路燈 | `lampPost` | 主選單 |
| 牆面燈籠 | `wallLantern` | 主選單門面 |
| 木柵欄 | `fence(n)` | 主選單 |
| 石板步道 | `stonePath(a,b,w)` | 主選單 |
| 紙箱 | `parcel(size,tone)` | 全部 |
| 手推車 + 紙箱 | `handCart` | 主選單 |
| 花叢 / 花盆 / 灌木 | `flowerClump` `flowerPot` `bush` | 全部 |
| 裝貨棚 | `loadingShed` | 主選單（屋側） |
| 站長工作桌（桌燈、鈴、杯、紙、夾板、布旗） | `workDesk` | 遊玩左側 |
| 牆面貨架 | `wallShelf` | 遊玩背景 |
| 吊燈 | `pendantLamp` | 遊玩背景 |
| 窗戶 + 花園景 | `windowFrame` + `gardenViewTexture` | 遊玩背景 |
| 品牌招牌貼圖 | `brandSignTexture` | 主選單門面 |
| 郵務布旗貼圖 | `bannerTexture` | 遊玩桌前、牆面 |
| 木板牆貼圖 | `plankWallTexture` | 遊玩背景 |

貼圖皆為程式化 Canvas（固定種子，無外部檔案）。

## 主選單：森林物流站（`HomeDiorama.tsx`）

- 底座：`public/art/forest-exterior.glb`（Blender 腳本 `scripts/art/forest.py` 產生；屋舍、屋頂、煙囪、樹、窗、門）。
- 執行期加上：品牌招牌、牆燈、裝貨棚與堆疊紙箱、郵筒、路燈、手推車、兩條石板步道、三段柵欄、花叢與灌木、門前花盆、配送貨車（`props.ts` `Truck`，品牌塗裝）。
- 草地顏色在執行期由薄荷綠改為較飽和的草綠（`d8e8c9`→`#B4C98E`、`91b67d`→`#9AB873`）。
- 環境動態：樹冠頂點風擺（vertex shader）、貨車每 28 秒離站/進站、角色待機。減少動態時全部停止、Canvas 改為 `frameloop="demand"`。

## 遊玩：物流分揀工作站（`stationSet.ts` + `StationLayer.tsx`）

- 後牆：木板牆（章節換色：總倉暖木、碼頭灰藍、冷凍淡藍）、踢腳板、樑柱、斜撐、頂樑。
- 牆面：左窗、右小窗、三組貨架（紙箱、常春藤盆栽）、郵務布旗、兩盞吊燈。
- 地面：沿牆棧板紙箱、盆栽；右前方棧板紙箱（橫向）。
- 左側（橫向）：站長工作桌 + 小女孩站長。
- 右側：既有貨車、裝貨平台、輸送滑道（`scenery.ts`），橘貓抱紙箱站在貨車前。
- 棋盤外圈循環輸送帶、四角轉盤與帶上小紙箱沿用 `scenery.ts`。
- 直向手機：只保留後牆與少量紙箱，角色只放橘貓（貨車旁），站長隱藏。

## 禁止

- 背景物件不可進入棋盤矩形或遮擋外圈貨箱；HUD 不可蓋住可操作格。
- 不新增會改變規則或需要 RNG 的物件；所有隨機外觀用 `vrand` 固定種子。
