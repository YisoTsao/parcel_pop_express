# 橘貓資產管線

執行環境為 Blender 5.2.3 與內建 Python。來源 `orange-cat-origin.glb` 和 `orange-cat.glb` 只讀取。建置輸出至 `public/art/cat/`。

```sh
blender -b --factory-startup --python-exit-code 1 --python scripts/art/cat-pipeline.py -- audit
blender -b --factory-startup --python-exit-code 1 --python scripts/art/cat-pipeline.py -- build
blender -b --factory-startup --python-exit-code 1 --python scripts/art/cat-pipeline.py -- build --blend art-source/cat/CAT_MASTER_RIG.blend
blender -b --factory-startup --python-exit-code 1 --python scripts/art/cat-pipeline.py -- garment /path/to/fitted-apron.glb /path/to/apron.glb
```

- `audit` 可接收多個輸入 GLB，列出節點、蒙皮、動作、材質、圖片尺寸、三角形數與焊接後拓撲。
- `build` 校驗正式裸身來源的姿勢及比例範圍、網格拓撲、UV 和材質，統一名稱、地面、角色高度、主骨架與 Socket。產生四權重蒙皮、身體區域、九段動作、遊戲 GLB、毛色貼圖、預設肖像與各商品縮圖。帽、圍裙與家具的生產模型在 `scripts/art/cat-costume.py` 定義。匯出前以頂點色合併各自的色盤，保留每件單一 primitive。
- `garment` 使用主角色表面最鄰近三角面的重心座標轉移權重。服裝必須先在主角色 T Pose 模型空間完成版型、UV 和材質。若距離身體大於 0.12 或埋入表面超過 0.015，工具會停下並回報問題頂點。蒙皮匯出含 joint palette，遊戲載入時重綁到主骨架。
- `art-source/cat/CAT_MASTER_RIG.blend` 是以 `--blend` 產生的 Blender 工作檔，內含場景、骨架、動作、身體、預設裝備及縮圖環境。版本的可重建來源為腳本與來源 GLB。發佈時用 manifest 登錄資產與縮圖。

## 人工修正清單

1. **新 Tripo 角色輸入**：核對實際姿勢、前後方向及四肢比例。焊接後檢查穿插、內部殼、開放邊、非流形邊和錯亂 UV。自動化只適用於已批准裸身模型的比例與地標，換來源應先重新標定骨架與權重。
2. **舊制服精確重製**：原帽、背心和吊牌與身體相連。如須照舊版外觀，重拓撲各部件、製作內面和開口並重新烘焙貼圖。現有森林郵務帽與工作圍裙可獨立使用。
3. **新服裝版型**：在 Blender 檢查髖部、腋下、袖口、頭頸與尾根。若動作測試穿模，修版型、權重或罩布範圍，再決定是否配置身體遮罩；為藏於衣物的區域以外保留身體。
4. **動作和行動 QA**：在服裝的最大組合下檢查 Idle、Walk、SitDown、LieDown、SleepLoop 和 WakeUp 的開始、中段、收尾；由多視角確認鞋底、帽緣、枕頭和尾端。實機驗證下載、裝置記憶體與 30 FPS 目標。
