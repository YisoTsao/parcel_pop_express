# 貓咪小屋開發狀態

## V1 基線

首頁已接入住宅、每日訂單和配送地圖的 3D 入口。小屋已接入六區房間、固定家具插槽、避障移動、生活／布置／換裝模式與可收合目錄。商店使用原有金幣，購買後可跨頁面或重新載入保留持有狀態。首頁角色同步已儲存裝備。

現有版本 1 存檔透過預設及清洗函式補齊 `house`。主線／每日關卡繼續使用原有消除引擎及結算獎勵。保留原版角色、郵局、貨車以及三維與二維關卡入口。

## V2

- 完成褲裝穿模修正。以水手服與睡衣近拍比對，保留腳掌、尾巴和褲口。主骨架維持相同綁定矩陣，九段動作仍在，只有 Walk 更換為與移動速度對齊的步態。
- 家具可於布置模式拖曳、吸附、旋轉、確認、收納及復原。支援地面、地毯、牆面、櫃頂、吊掛。倉庫數量與實例分開，舊存檔固定家具換成初始實例。
- 使用衣櫃、收藏櫃和家具的實際位置更新碰撞及互動錨點。橘貓沿 A* 路線移動，生活模式包含自主活動、跟隨鏡頭、光影時段與 PNG 拍照。
- 森林百貨依模型類別切換預覽，維持同一金幣帳本。已儲存的裝備套用到小屋、首頁與消除場景。

詳見 [V2 規格](CAT_HOUSE_V2_SPEC.md)及 [V2 資產與待製作項目](ASSET_MANIFEST.json)。V2 延續 `eb0b8e9` 的房間與換裝存檔結構。

### V2 實際畫面

| 裝置 | 生活／光影 | 布置 | 商店 |
| --- | --- | --- | --- |
| 桌面 Chrome | [白天](../art-source/review/cat-house-v2/desktop-cabin.png) · [黃昏](../art-source/review/cat-house-v2/v2-desktop-dusk.png) · [夜晚拍照下載](../art-source/review/cat-house-v2/v2-night-export.png) | [格線布置](../art-source/review/cat-house-v2/v2-desktop-placement.png) | [森林百貨](../art-source/review/cat-house-v2/desktop-shop.png) |
| Pixel 7 觸控模擬 | [直式](../art-source/review/cat-house-v2/mobile-portrait-cabin.png) · [橫式](../art-source/review/cat-house-v2/mobile-landscape-cabin.png) | [觸控布置](../art-source/review/cat-house-v2/v2-mobile-placement.png) | [底部抽屜](../art-source/review/cat-house-v2/mobile-portrait-shop.png) |

[水手服站姿近拍](../art-source/review/cat-house-v2/v2-sailor-hem.png) · [水手服坐姿近拍](../art-source/review/cat-house-v2/v2-sailor-seated.png) · [睡衣衣襬近拍](../art-source/review/cat-house-v2/v2-pajama-hem.png)

### V2 驗證

正式建置通過，215 項單元與引擎測試及 26 項桌面與手機模擬瀏覽器回歸通過。瀏覽器測試涵蓋拖曳、拒絕無效位置、旋轉、復原、重做、收納、重載、旋轉後錨點、商店預覽、首頁與消除場景裝備同步、跟隨與拍照下載。另以實際介面驗證壁掛、櫃頂花盆及吊燈重新載入後保留配置。[壁掛、櫃頂與吊燈畫面](../art-source/review/cat-house-v2/v2-mounted-furniture.png)

全關瀏覽器重播用例未執行。本輪的關卡驗證器檢查 100 關並確定每一關的見證解能決定性通關。

## 後續資產與功能

- 專用上床、跳台攀爬、與家具互動及落地動作。目前到達錨點時播放現有骨架動作。
- 更多家具和裝潢變體。詳見 [資產清單](CAT_ASSET_MANIFEST.json)。

## V1 驗收畫面

Chrome 桌面視窗為 1280 × 860。手機使用 Pixel 7 觸控模擬，另以 851 × 393 驗證橫向生活模式。截圖取自遊戲的 WebGL 畫面與實際操作介面。

| 尺寸 | 首頁 | 小屋 | 商店 | 換裝 |
| --- | --- | --- | --- | --- |
| 桌面 | [首頁](../art-source/review/cat-house/desktop-home.png) | [小屋](../art-source/review/cat-house/desktop-cabin.png) | [森林百貨](../art-source/review/cat-house/desktop-shop.png) | [試衣間](../art-source/review/cat-house/desktop-wardrobe.png) |
| 直式手機 | [首頁](../art-source/review/cat-house/mobile-portrait-home.png) | [小屋](../art-source/review/cat-house/mobile-portrait-cabin.png) | [森林百貨](../art-source/review/cat-house/mobile-portrait-shop.png) | [試衣間](../art-source/review/cat-house/mobile-portrait-wardrobe.png) |
| 橫式手機 |  | [小屋](../art-source/review/cat-house/mobile-landscape-cabin.png) |  |  |

[瀏覽器驗收](../tests/e2e/cat.spec.ts)涵蓋直接點擊住宅與睡窩、睡眠前走位、醒來後前往餐碗、裝備與套裝購買和保存、庫存、關卡鎖定、手機目錄收合與雙指縮放。桌面另外驗證貨車與郵筒的 3D 點擊入口。[引擎測試](../tests/engine/cat.test.ts)驗證任兩家具錨點間的路線避障。

森林百貨追加睡衣、雨衣、水手服與小背包各兩款，可分別試穿、購買及儲存。詳見[系列資產](CAT_HOUSE_ASSET_LIST.md)。
