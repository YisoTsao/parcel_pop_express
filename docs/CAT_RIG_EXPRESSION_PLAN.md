# 橘貓 Rig、動作與表情規劃

> 狀態：規劃稿（2026-12-10）。尚未改動任何 GLB 或程式。規則仍以 `GAME_RULES.md` 為準；本文件只涉及呈現。

## 1. 現況盤點（已讀檔確認）

| 項目 | 現況 | 來源 |
|---|---|---|
| 實際使用的模型 | `public/art/cat/cat-master.glb`（`CAT_MASTER_RIG`） | `docs/CAT_ASSET_MANIFEST.json` |
| 骨架 | 24 骨、1 個 skin、8 個 Socket 節點 | GLB JSON 解析 |
| 網格 | 1 個 `CatBody`，**0 個 morph target** | GLB JSON 解析 |
| 眼睛、嘴、虎斑 | 全部烤在單張 2048 貼圖上，**沒有獨立眼皮、嘴、眉** | `docs/CAT_CHARACTER_SPEC.md`、`CAT_ANIMATION_SPEC.md` |
| 動畫 clip | 9 段：Idle、Walk、SitDown、SitLoop、LieDown、SleepLoop、WakeUp、Eat、Happy | GLB JSON 解析 |
| clip 生成方式 | `scripts/art/cat-pipeline.py` 的 `pose(mode, t)` 數學公式，每 2 幀取樣；不是手 K 動畫 | 程式碼 |
| 各 clip 實際有動的骨 | Idle 只動 Spine、Head、Ear_L/R、Tail_01–04（四肢靜止）；SitLoop 只動 Root、頭、耳、尾；SleepLoop 只動 Root、Spine、頭與尾；Walk、Happy、Eat 等才動到四肢 | GLB 軌道分析 |
| 程式端 | `CatAnimation`（`src/game/cat/catAnimation.ts`）以固定 `CAT_CLIPS` 清單載入，缺一個即 throw；`CatCharacter`（`CatCharacter.ts`）負責換裝與 socket | 程式碼 |
| 表情 | **無**。沒有眨眼、張嘴、眯眼、耳朵表情 | — |

結論：目前能做的表演是「整體姿勢 + 尾耳晃動」。頭部沒有表情通道，眼睛不能眨。要增加表情，必須先在資產端加入可控的臉部變形，程式端才有東西可接。

## 2. 目標

- **表情（先）**：眨眼、張嘴（吃東西、開心）、開心眯眼、擔心（耳朵下壓＋眉），以及驚訝。
- **動作（後）**：約 10 段新動作，分三級：P0 必做、P1 次要、P2 之後再說（見第 5 節）。
- **不變**：預設外觀（預設郵務帽＋圍裙、預設毛色）在靜止時的像素應與現況一致；勝負與收集結果完全不受影響。

## 3. 設計原則

1. **分層呈現**：身體動作（整體 clip）＋上半身覆蓋層（遮罩 clip）＋疊加層（眨眼、呼吸、耳朵抖動）＋表情通道（臉部）。四層互不改寫彼此的骨頭。
2. **表情與動作分開**：表情是獨立的狀態機，由遊戲事件映射，不寫進 clip 的數字裡。
3. **不改規則、不在元件裡寫匹配或 RNG**：眨眼間隔可用控制器內的計時器，屬呈現層。
4. **預算**（依 `docs/PERFORMANCE_BUDGET.md` 與 `CAT_DEVELOPMENT_STATUS.md` 的量測）：
   - 目前 1920×1080 High 的角色成本已接近上限：draw calls 158、三角形 259k。
   - 新增臉部**不得增加獨立 draw call**。若需獨立面片，先合併進 `CatBody` 材質。
   - 建議上限：新增三角形 ≤ 8k，新增 draw call ≤ 2，超過需先回報。
5. **可回退**：保留現行 `cat-master.glb` 作為 `cat-master-v1.glb`，新資產另存新檔，由 manifest 切換。
6. **Reduced motion**：關閉眨眼、疊加層、覆蓋層動作；表情仍以靜態形狀呈現，不靠動畫傳達資訊。

## 4. 表情方案

有三條路，建議依序採用，每一條都能獨立交付。

### 方案 A：表情貼圖圖集（不改幾何，最先做）

- 在 `CatBody` 材質上加一張 **表情圖集**（例如 512×512，列出眼睛 4 態：睜眼、半閉、閉眼、開心眯眼；嘴 3 態：閉、小開、大開）。
- 在 `onBeforeCompile` 以眼、嘴的 UV 矩形遮罩，依 `uExpr` 這個 uniform 切換對應格子。
- 優點：零頂點變動、零額外 draw call、預設外觀可保證不變。
- 限制：眨眼只能在貼圖上做，視覺偏平，屬 2D 卡通感，符合目前的美術風格。
- 需要：美術在 Blender 或繪圖軟體中畫出 7 格眼嘴，並量測 UV 區域。

### 方案 B：Morph target（眼皮與嘴形變形）

- 在 `CatBody` 加 morph target：`BlinkL`、`BlinkR`（上眼皮下壓）、`MouthOpen`、`Smile`、`EarsFlat`、`BrowWorry`。
- 眨眼需要眼周的網格細節。目前三角面密度不均（來源規格有此警告），需先在眼周做 loop cut，再把眼皮區域的頂點往下壓。
- morph 之間可疊加（例如眨眼 + 開心），由 `mesh.morphTargetInfluences` 控制，屬於每幀更新的數值，不建立 geometry。
- 風險：眼周的貼圖與網格若不對齊，閉眼時會出現錯位的眼白。需用 `visual-snap` 逐格檢查。

### 方案 C：骨骼（下巴、眉、鬍鬚）

- 在 `Head` 下新增：`Jaw`（張嘴）、`Brow_L/R`（擔心、驚訝）、`Whisker_L/R_01–03`（鬍鬚，建議用程式晃動，不進 clip）。
- 新骨需要重新綁定 Head 區域的權重；綁定後預設姿勢必須與現況一致，否則視為外觀變更。
- 優點：骨骼可由 clip 與程式共同驅動，比 morph 更容易與既有動作混合。

### 建議組合

| 優先 | 做法 | 理由 |
|---|---|---|
| 1 | 方案 A（圖集）＋ 程式的表情狀態機 | 不動幾何，最快看到效果，風險最低 |
| 2 | 方案 C 的 `Jaw` 與 `Brow` 骨 | 張嘴與擔心表情可與動作混合，且不需大量眼周細修 |
| 3 | 方案 B 的 `BlinkL/R`（眼周 loop cut 後） | 眨眼最有生命感，但需要最多 Blender 手工 |

## 5. 動作清單

分級原則：P0 直接增加可見的生命感或覆蓋目前缺口；P1 補足場景；P2 需要新玩法素材。

### P0（建議先做）

| 動作 | 形式 | 長度 | 用途 |
|---|---|---|---|
| Blink | 疊加層（眼皮或圖集） | 0.18 秒，每 3–6 秒隨機 | 全場景常駐，讓角色有生命 |
| LookAround | 上半身覆蓋層（Head、Ear、Spine） | 4 秒循環 | 閒置時轉頭張望，取代目前的純整體搖擺 |
| Yawn | 覆蓋層（Jaw、Head、Ear） | 1.6 秒，一次 | SitLoop 閒置時偶發，對應「打哈欠」 |
| Stretch | 替換 WakeUp 的前半 | 1.4 秒 | 睡醒伸懶腰，四肢全動 |

### P1（次要）

| 動作 | 形式 | 長度 | 用途 |
|---|---|---|---|
| Groom | 覆蓋層（前肢＋Head） | 2.4 秒循環 | 坐著舔前爪 |
| Scratch | 覆蓋層（後腿＋Head） | 1.6 秒 | 抓耳朵 |
| Startle | 整體，取代現行 Worried 抖動 | 0.6 秒 | 驚嚇跳起，耳朵後貼 |
| Droop | 整體，取代失敗時的 Sitting | 3 秒循環 | 配送失敗：耳下垂、頭低 |
| Pounce | 整體，取代部分 Happy | 1.2 秒 | 撲向目標，給連鎖或配送成功 |

### P2（之後）

- 小跑（Trot）與急件衝刺（Run）：需要新的步態公式。
- 抱箱循環（CarryLoop）：需要手部與 `Socket_Hand_L/R` 配合道具，可在 P0 之後再做。
- 180° 轉身、跳進郵箱等場景動作。

## 6. 程式端架構

1. **`CatAnimation` 放寬清單**：必要 clip（現行 9 段）維持 throw；新 clip 改為可選，缺少時退回原行為，避免新資產未到位就整個壞掉。
2. **覆蓋層（upper-body layer）**：以骨頭名單遮罩 clip（只保留 Spine 以上、Head、Ear、Tail），與 Walk 等基底 clip 同時播放。
3. **疊加層（additive）**：Blink、呼吸、耳朵抖動以 `AnimationUtils.makeClipAdditive` 轉成疊加 clip，權重依狀態調整。
4. **`ExpressionController`（新，`src/game/cat/expression.ts`）**：
   - 狀態：`neutral`、`happy`、`focused`、`worried`、`surprised`、`sleepy`、`eating`。
   - 優先度與冷卻沿用 `CharacterController` 的 SPECS 寫法，避免表情閃爍。
   - 只接收 `CatCharacter.request` 同類的事件映射，不讀寫 store 的規則。
5. **事件映射**（沿用 `StationLayer` 的 `useCastReactions` 模式）：
   - 勝利 → happy；失敗 → worried + Droop；連鎖 ≥ 2 → surprised 或 Pounce；閒置 → Blink + LookAround；吃飯 → eating（不播 Yawn）。
6. **表演入口不變**：仍透過 `CatCharacter` 的 `request()`，不在 `useFrame` 中加規則或 RNG。

## 7. 資產與 pipeline 步驟

1. **備份**：`cat-master.glb` 另存 `cat-master-v1.glb`，並在 manifest 保留舊路徑。
2. **Blender 檢查**：眼周與嘴周的網格密度與權重；必要時 loop cut（記錄在 `docs/CAT_ASSET_PIPELINE.md`）。
3. **新骨**：加入 `Jaw`、`Brow_L/R`，重綁 Head 權重；匯出後以 `visual-snap` 比對預設造型，差異需接近零。
4. **表情資產**：圖集（方案 A）或 morph（方案 B）。Morph 需在匯出時開啟 `export_morph`。
5. **clip**：在 `scripts/art/cat-pipeline.py` 增加 `CLIPS` 與 `pose` 分支，維持可重新生成；P1 以後的細緻動作可手 K，但仍需存進 pipeline 的說明。
6. **程式**：更新 `CAT_CLIPS`（新 clip 為可選）、新增 `ExpressionController`、覆蓋層與疊加層。
7. **驗證**：
   - Vitest：clip 缺失時的退回行為、表情狀態優先度、reduced motion 關閉疊加層。
   - Playwright：各表情與 Blink 關閉前後的截圖（桌面 Chrome，`PW_ANGLE=metal`）。
   - 效能：`npm run build` 後以 `PERFORMANCE_BUDGET.md` 的方式量測 FPS、draw calls、三角形（1366×768 與 390×844，Medium 與 High）。
   - 手機實機：Android Chrome、iOS Safari 未取得裝置前一律標示「未測」。

## 8. 里程碑與驗收

| 里程碑 | 內容 | 驗收 |
|---|---|---|
| M1 程式骨架 | 可選 clip、覆蓋層、疊加層、`ExpressionController`、單元測試 | 現有 9 段動作的截圖與行為不變；Vitest 全綠 |
| M2 表情圖集 | 方案 A 的 7 態貼圖與 shader 切換 | 預設造型靜止像素差異可忽略；各表情可在截圖中辨識 |
| M3 骨與 morph | `Jaw`、`Brow`，可選 `BlinkL/R` | 預設姿勢不變；張嘴與眨眼可運作；draw call 不增加 |
| M4 動作 P0 | Blink、LookAround、Yawn、Stretch | 每段動作無穿模；循環接縫無跳動；reduced motion 下不播放 |
| M5 動作 P1 | Groom、Scratch、Startle、Droop、Pounce | 同上；失敗與連鎖事件映射正確 |

## 9. 需要你決定的事

1. **是否允許改動 `cat-master.glb` 結構**（新增骨、morph、圖集）？目前 `CAT_CHARACTER_SPEC.md` 規定角色外觀不得變動；新增表情會改變資產檔，但不改預設外觀。若允許，我才會開始 M1–M3。
2. **表情風格**：方案 A（貼圖圖集，偏 2D 卡通，零風險）還是方案 B／C（立體變形，較生動，但需要 Blender 手工與更多驗收）？
3. **動作優先順序**：是否同意 P0 四段先做？或你有特別想先看到的動作（例如吃飯、失敗、配送成功）？
4. **美術參與**：方案 A 的 7 格眼嘴圖需要美術繪製。若無人力，可先用程式生成的簡化眼形作為占位。

## 10. 不做的事

- 不使用 Tripo、MCP 或付費 API 生成新角色或表情。
- 不做語音同步、唇形同步與眼球獨立轉動。
- 不以閃光或震動作為表情的必要資訊。
- 不在 React 元件或 `useFrame` 中加入遊戲規則。
