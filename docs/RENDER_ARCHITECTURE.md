# 呈現邊界

React 負責導覽、設定及可存取按鈕；Zustand 傳遞 committed state 與逐步更新的 HUD。Three.js 只消費事件。

CameraRig 正交俯角 70 度；assets 集中材質與幾何，BoardView 負責呈現，輸入一律透過 submitMove。

| 邊界 | 入口與責任 |
|---|---|
| 狀態 | gameStore.submitMove 呼叫 applyMove 並保存前一步不可變快照。完成與復原更新 HUD，重新開局使舊 session 的回呼失效。 |
| 視覺 | GameCanvas 配置單一正交相機、畫質與光源。CameraRig 根據 DOM 留給棋盤的範圍配置縮放及格線座標。 |
| 資產 | GLB Loader 快取靜態模型；BoardScene 複製箱體幾何給該場次資產池。每種顏色一組材質，InstanceBatcher 依幾何與材質分桶。 |
| 動畫 | timelineModel 把引擎事件映射到穩定 piece id。BoardView 排程主盤移位與落箱。Truck 使用自己的 tween 更新搬運，不參與步數與結算。 |
| 介面 | React 訂閱 HUD 與選取狀態。呈現建議時模擬合法走法，只有玩家確認的代送或移動才會提交。 |

開發測試場景由 /visual-test 直接啟動，使用獨立的 ID 0。通關時跳過正式星數及關卡完成記錄。一般首頁、地圖及日曆仍載入相同的正式關卡來源。
