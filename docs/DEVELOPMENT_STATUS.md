# 貓咪小屋開發狀態

## 第一階段

首頁已接入住宅、每日訂單和配送地圖的 3D 入口。小屋已接入六區房間、固定家具插槽、避障移動、生活／布置／換裝模式與可收合目錄。商店使用原有金幣，購買後可跨頁面或重新載入保留持有狀態。首頁角色同步已儲存裝備。

現有版本 1 存檔透過預設及清洗函式補齊 `house`。主線／每日關卡繼續使用原有消除引擎及結算獎勵。保留原版角色、郵局、貨車以及三維與二維關卡入口。

## 後續資產與功能

- 自由擺放、旋轉、碰撞檢測、網格吸附及動態路徑。
- 專用上床、跳台攀爬、與家具互動及落地動作。目前到達錨點時播放現有骨架動作。
- 更多家具和裝潢變體。詳見 [資產清單](CAT_ASSET_MANIFEST.json)。

## 驗收畫面

Chrome 桌面視窗為 1280 × 860。手機使用 Pixel 7 觸控模擬，另以 851 × 393 驗證橫向生活模式。截圖取自遊戲的 WebGL 畫面與實際操作介面。

| 尺寸 | 首頁 | 小屋 | 商店 | 換裝 |
| --- | --- | --- | --- | --- |
| 桌面 | [首頁](../art-source/review/cat-house/desktop-home.png) | [小屋](../art-source/review/cat-house/desktop-cabin.png) | [森林百貨](../art-source/review/cat-house/desktop-shop.png) | [試衣間](../art-source/review/cat-house/desktop-wardrobe.png) |
| 直式手機 | [首頁](../art-source/review/cat-house/mobile-portrait-home.png) | [小屋](../art-source/review/cat-house/mobile-portrait-cabin.png) | [森林百貨](../art-source/review/cat-house/mobile-portrait-shop.png) | [試衣間](../art-source/review/cat-house/mobile-portrait-wardrobe.png) |
| 橫式手機 |  | [小屋](../art-source/review/cat-house/mobile-landscape-cabin.png) |  |  |

[瀏覽器驗收](../tests/e2e/cat.spec.ts)涵蓋直接點擊住宅與睡窩、睡眠前走位、醒來後前往餐碗、裝備與套裝購買和保存、庫存、關卡鎖定、手機目錄收合與雙指縮放。桌面另外驗證貨車與郵筒的 3D 點擊入口。[引擎測試](../tests/engine/cat.test.ts)驗證任兩家具錨點間的路線避障。

森林百貨追加睡衣、雨衣、水手服與小背包各兩款，可分別試穿、購買及儲存。詳見[系列資產](CAT_HOUSE_ASSET_LIST.md)。
