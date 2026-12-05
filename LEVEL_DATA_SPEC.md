# LEVEL_DATA_SPEC — 關卡資料協定 v2.1（ruleVersion 2.1.0）

## 1. 來源

`src/game/data/levels.v2.json` 是唯一關卡來源（50 關，ruleVersion 2.1.0），由 `scripts/generate-levels.ts` 產生並在載入時以 `validateLevelFile` 驗證。runtime **不可**把 witnessMoves 當作讓玩家過關的機制，僅供測試驗證。v1 的 `levels.v1.json` 已移除（規則版本不同，不得以新規則讀舊關卡）。

## 2. JSON 範例

```json
{
  "ruleVersion": "2.0.0",
  "levels": [
    {
      "id": 11,
      "name": "膠帶箱來了",
      "width": 6,
      "height": 6,
      "moveLimit": 12,
      "seed": 123457,
      "allowColumnMoves": true,
      "board": ["RGBY1G", "GRbYRG", "BYRG2Y", "RGBYRG", "GRBYRB", "BYRGBY"],
      "objectives": [{ "type": "clearCrates", "count": 2 }, { "type": "collectColor", "color": "R", "count": 30 }],
      "witnessMoves": [{ "line": "row", "index": 0, "direction": "right" }, { "line": "col", "index": 3, "direction": "up" }],
      "hint": "在膠帶箱旁邊消除就能拆開它。"
    }
  ]
}
```

（範例只示範 schema，不保證 witness 有效；以實際 JSON 與驗證器為準。）

## 3. 欄位約束

- `ruleVersion`: 固定 `2.0.0`；不符拒絕載入。
- `id`: 1–999 唯一整數（999 保留給每日訂單）。`name`: 1–40 字。`hint`: 選填，畫面下方提示。
- `width`, `height`: 5–8。`colors`: 選填 3–5（預設 4），調色盤為 `[R,B,G,Y,P]` 前 N 個。`moveLimit`: 1–99。`seed`: 1..4294967295。
- `allowColumnMoves`: boolean，是否開放上下滑動整欄。
- `board`: `height` 行各 `width` 字元：調色盤內大寫＝貨箱、小寫＝冰凍貨箱、`1/2` 木（膠帶）箱（hp）。特殊箱不能寫在初始盤面。初始不得有連線。
- `objectives`: 1–3 個；`collectColor`（同色不可重複）、`clearCrates`、`breakIce` 各最多一個；count 正整數，障礙目標不得超過盤面數量。
- `witnessMoves`: `Move[]`（見 GAME_RULES §2），長度 ≤ moveLimit，必須 replay 到 `won`。

## 3.1 v2.2 選填欄位

- `board` 字元另可用 `#`（破洞）。
- `locks?: {r,c}[]`：鎖鏈箱位置（普通貨箱上）。
- `conveyors?: {line,index,direction}[]`：自動輸送帶，格式同 Move。
- 目標另有 `{type:'openLocks', count}`。
- 檔案 `ruleVersion` 可為 `2.1.0` 或 `2.2.0`。

## 4. 產生與校準（v2.1）

`bun run generate:levels` 使用 `src/game/levelgen/`（與瀏覽器內每日訂單同一份程式）：
1. `levelProfile(n)` 依難度帶決定盤面大小、色數、直欄、障礙、步數與「盲玩勝率門檻」。
2. 產生穩定盤面；用**看不到未來補箱**的貪婪玩家在 48 個獨立種子上跑滿步數，取讓聯合勝率 ≥ 門檻的最高目標。
3. 關卡種子取盲玩會贏的種子，該路徑即 witness（真實補箱序列重播勝利＝可解證明）。
4. 另用 64 個保留種子檢查勝率不低於門檻 −10%，並窮舉證明不能在 `minMoves−1` 步內過關。

`bun run validate:levels -- --report docs/LEVEL_REPORT.md` 以第三組 64 個種子產出報表；盲玩勝率 < 40% 視為運氣關卡而失敗。
