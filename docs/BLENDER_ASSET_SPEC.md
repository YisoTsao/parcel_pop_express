# 貨架建模規格

Blender Z 向上，每格一公尺，原點置於模組底部中心。層架使用深綠烤漆、奶油層板與暖橘箱。

倒角修飾器兩段以上，輸出 glTF Binary，合併靜態節點，重複材質依名稱共用。

在專案根目錄執行：

```sh
blender --background --factory-startup --python-exit-code 1 -P scripts/art/depot.py
```

箱身寬 0.84、高 0.37；獨立箱蓋寬 0.86、高 0.145。匯出中心設在格子中心，外形最高點為 0.25。Blender 匯出時轉為 glTF 的 Y-up，執行期直接放入既有格子座標。資源名稱 Parcel 供載入器取用。

貨架腳、層板、箱與封條使用共用 Principled 材質。實際輸出色寫入 shader 的 Base Color，避免只設定編輯器色票而導致 GLB 載入後變灰。
