# 角色動畫規格

## 1. 既有模型審查（2026-12-06，`node` 解析 GLB JSON chunk）

| 項目 | `public/art/cute-girl.glb`（小女孩站長） | `public/art/orange-cat.glb`（橘貓配送員） |
|---|---|---|
| 檔案大小 | 1.27 MB | 1.3 MB（約） |
| 節點 / 網格 | 1 / 1 | 1 / 1 |
| Armature / Skin | **無** | **無** |
| Animation clips | **無** | **無** |
| Morph targets | **無** | **無** |
| 材質 / 貼圖 | 1 (Tripo) / 1 張 | 1 (Tripo) / 1 張 |
| 三角形 | 28,666 | 29,908 |
| 原始座標 | 高 1.0（y 0→1），寬 ±0.368，深 ±0.224；正面 +z | 高 1.0，寬 ±0.407，深 ±0.286；正面 +z；尾巴在後下方 z<-0.1, y<0.47 |
| 姿勢 | T-pose（雙臂水平） | T-pose（雙臂水平） |

結論：兩者是無骨架的單一靜態網格，**不存在可播放的動畫**。依需求「如果模型沒有骨架，必須明確記錄限制，優先完成可行的待機表演與正式 Rigging 規格」。

## 2. 目前實作（`src/game/render3d/characters.ts`）

- `CharacterController<S>`：一個 root（場景擺放）+ pivot（整體運動層）+ 正規化模型（`groundedModel` 置中落地、縮放到指定高度）。
- 手臂：以 `GIRL_POSE` / `CAT_POSE` 對肩外側頂點做旋轉，把 T-pose 手臂放下（只改姿勢，不改外觀、比例、服裝；幾何為複本，不改 GLB 檔）。
- 尾巴：橘貓材質複本加 vertex shader，對 z<-0.1 且 y<0.47 的頂點做側向正弦擺動（越靠尾端越大）。
- 動畫狀態機：每個狀態有 priority / duration / cooldown；`request(state)` 會被更高優先或冷卻中的請求忽略；`setBase()` 設定回落狀態（例如勝利後持續慶祝、失敗後貓咪坐下）。
- 所有表演都是**整體變換**：呼吸（縮放）、搖擺（rz）、前傾（rx）、轉身（yaw）、彈跳 + 擠壓伸展。

| 狀態 | 小女孩 | 橘貓 | 程序化表現 | 狀態 |
|---|---|---|---|---|
| Idle | ✓ | ✓ | 呼吸 + 微擺 | 可用 |
| Greeting | ✓ | — | 彈跳 + 左右擺（整體，非揮手） | 程序化替代 |
| ReadingOrder | ✓ | — | 低頭前傾 | 程序化替代 |
| Pointing | ✓ | — | 轉向棋盤 + 前傾 | 程序化替代（無手指動作） |
| Thinking | ✓ | — | 歪頭 | 程序化替代 |
| Celebrate | ✓ | ✓ | 連續跳躍 + 擺動（迴圈） | 程序化替代 |
| Worried | ✓ | — | 快速抖動 + 後仰 | 程序化替代 |
| Sitting | — | ✓ | 壓低 + 慢擺尾 | 程序化替代（非真坐姿） |
| Walking | — | ✓ | 上下彈 + 左右晃 | 程序化替代（腳不動） |
| CarryParcel | — | ✓ | 抱箱上抬（紙箱掛在 pivot 上） | 程序化替代 |
| PushParcel | — | ✓ | 前推 | 程序化替代 |
| HappyJump | — | ✓ | 高跳 + 擠壓伸展 + 快擺尾 | 程序化替代 |

## 3. 事件對照（`StationLayer.tsx` `useCastReactions`，只讀 store）

| 事件 | 小女孩 | 橘貓 |
|---|---|---|
| 開始/重開關卡（session 變更） | Greeting | HappyJump |
| 目標裝載數增加 | — | CarryParcel |
| 連鎖 ≥2 | Greeting | HappyJump |
| 剩餘步數 ≤2 且減少 | Worried | — |
| 勝利 | base=Celebrate | base=Celebrate |
| 失敗 | Worried | base=Sitting |
| 閒置 9 秒 | Pointing（每 18 秒改 Thinking） | — |
| 閒置每 13 秒 | ReadingOrder | — |

主選單：進場 Greeting/HappyJump，之後每 5–7 秒輪流 Greeting / ReadingOrder 與 HappyJump。

## 4. 正式 Rigging / Animation 需求（未完成，需 Blender 人工或外部工具）

1. 在 Blender 匯入兩個 GLB，保留網格與貼圖；建立 Humanoid 簡化骨架（root、hips、spine、chest、neck、head、L/R upper_arm、forearm、hand、thigh、shin、foot；貓另加 tail_01–04、ear_L/R）。
2. 自動權重後手修肩、帽沿、圍裙、尾巴根部。
3. 動作 clip（30fps，循環者首尾一致）：女孩 Idle(2s loop)、Greeting(1.2s 揮手)、ReadingOrder(2.5s 看夾板)、Pointing(1s)、Thinking(1.5s)、Celebrate(1.4s loop)、Worried(1s)；貓 Idle(2s)、Sitting(loop)、Walking(0.8s loop)、CarryParcel(loop)、PushParcel(1s)、HappyJump(0.8s)、Celebrate(1.2s loop)。
4. 匯出 GLB（skin + animations，貼圖保留 1024 webp/ktx2），clip 名稱與上表狀態同名，`CharacterController` 之後以 `AnimationMixer` 取代程序化層。
5. 不得改變角色外觀、比例、服裝。

本環境有 `/Applications/Blender.app`，但自動權重與動作品質需人工檢查，本次**未**產生骨架或動畫 clip，不可宣稱已完成。
