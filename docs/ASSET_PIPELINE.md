# 資產製作流程

## 1. 程式化道具（預設路徑）

1. 在 `src/game/render3d/kitbash.ts` 新增 `function foo(k: Kit): THREE.Group`，只用 `k.box / k.cyl / k.ball / k.decal` 與 `PAL` 色票、`Finish` 材質類型。
2. 尺寸以「1 = 一個貨箱」設計，原點在底部中心（y=0 落地）。
3. 靜態擺設放進場景群組後交給 `bakeStatic()` 合併；會動的物件（角色、貨車、燈光動畫）不要放進被合併的群組。
4. 貼圖用 `makeCanvas` + 固定種子 `vrand`，不得使用 `Math.random`。
5. 截圖檢查（§4）。

## 2. Blender 腳本（規則性模型 → GLB）

- 既有：`scripts/art/forest.py`（森林外觀/室內）、`scripts/art/depot.py`（貨箱）。
- 執行：`/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 -P scripts/art/<script>.py`
- 規範：Z-up 建模、匯出 glTF Binary（Y-up）、倒角修飾器 ≥2 段後套用、Weighted Normal、相同顏色材質共用並寫入 Principled Base Color、匯出前合併靜態節點。
- 新增 GLB 後在 `docs/ASSET_LIST.md` 登記檔案位置、大小、三角形數、用途。

## 3. 角色（F 類）

- 只能用既有 `cute-girl.glb`、`orange-cat.glb`；不重新生成、不改外觀。
- Rigging/動畫需求見 `docs/CHARACTER_ANIMATION_SPEC.md` §4。完成後 clip 名稱需與狀態機同名。

## 4. 視覺驗收（每個重要畫面）

```sh
npx vite --port 5199 --strictPort            # 開發伺服器
PW_CHROMIUM_PATH=$PWD/scripts/chrome-native.sh \
SNAP_VIEWS="desktop:1920x1080,laptop:1366x768,qhd:2560x1440,tablet:1180x820,phoneland:844x390,mobile:390x844" \
node scripts/visual-snap.mjs <label> http://localhost:5199/ home,play,result,map,calendar
```

輸出到 `docs/screenshots/refactor/<label>-<畫面>-<尺寸>.jpg`。`before-*` 為重構前基準。`result` 模式透過 dev server 動態 import store 強制顯示勝敗面板（僅顯示檢查，不經規則）。

Apple Silicon 注意：若終端機在 Rosetta（x86_64）下執行，系統 Chrome 也會以 x86 執行，V8 慢 20–50 倍、3D 載入 60–90 秒。`scripts/chrome-native.sh` 會強制以 arm64 啟動。

## 5. 外部工具

未確認連線與授權前，不使用 Tripo、MCP 或任何付費 API。需要時先在 `ASSET_LIST.md` 列出需求並請使用者確認。
