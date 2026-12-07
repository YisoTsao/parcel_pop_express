# 貓咪小屋資產清單

正式清單為 [CAT_ASSET_MANIFEST.json](CAT_ASSET_MANIFEST.json)，包含實際檔案、程式模型來源、商品縮圖以及待製作項目。

| 資產 | 實際來源 |
| --- | --- |
| 郵局、女孩與郵務貨車 | `forest-exterior.glb`、`cute-girl.glb`、既有 `Truck` |
| 橘貓及九個動作 | `cat-master.glb` 的 `CAT_MASTER_RIG` |
| 郵務帽與工作圍裙 | 既有獨立 GLB，蜂蜜色商品共用幾何並重著色 |
| 圓框眼鏡與鈴鐺項圈 | 獨立 GLB，接至臉部和頸部插槽 |
| 隨身郵包 | 既有包裹 GLB，接至背部插槽 |
| 虎斑毛色 | 既有身體材質貼圖 |
| 貓咪住宅、室內建築、家具與裝潢 | `houseModels.ts` 的 Three.js 模型，延續既有 Kit |
| 商品縮圖 | 模型實際渲染，既有服裝和毛色沿用原縮圖 |

現有 `cat-cabin.glb` 由睡墊與餐碗合併成單一網格，保留作為舊版資產與造型參考。現有 `orange-cat.glb` 內的服裝與身體綁在一起。先前的重分件樣本缺少完整身體，遊戲以已部署的主骨架與獨立穿戴流程為準。

執行 Vite 後可透過 `scripts/art/house-merchandise.mjs` 匯出配件 GLB 並重新渲染透明背景縮圖。待製作項目包含專用攀爬與上床動作及更多可販售家具。

## 睡衣、雨衣、水手服與小背包系列

| 類別 | 款式 | 遊戲資產 |
| --- | --- | --- |
| 睡衣 | 星星睡衣、月亮睡衣 | 兩件骨架服裝，含袖口、長褲和不同刺繡 |
| 雨衣 | 蜂蜜雨衣、鼠尾草雨衣 | 兩件骨架服裝，含連帽、按扣和大口袋 |
| 水手服 | 海軍藍水手服、珊瑚紅水手服 | 兩件骨架服裝，含水手領、領巾和短褲 |
| 背包 | 森林小背包、奶茶小背包 | 兩件 `Socket_Back` 配件，保留獨立雙肩背帶 |

各款的 GLB 與透明商品縮圖位於 `public/art/cat/collection/`。[Blender 製作腳本](../scripts/art/cat-collection.py)以主角色的原始身形及骨架休止姿勢產出獨立模型。遊戲將服裝重綁到目前橘貓的骨架。穿上連帽雨衣時頭部插槽會隱藏，換下雨衣時會恢復原本的帽子。縮圖可用 `scripts/art/house-merchandise.mjs --collection` 重製。

[八款試穿實機截圖](../art-source/review/cat-collection/collection-fitting.png) · [森林百貨實機畫面](../art-source/review/cat-collection/forest-shop.png)
