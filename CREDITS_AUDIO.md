# Parcel Pop Express 音訊台帳

2027-01-01 核對製作來源及輸出。下列音樂為專案原創，以 Codex 協助編曲與程式合成，未使用第三方錄音、取樣庫或外部音樂生成服務。各列「原創」代表專案自製，無第三方授權或署名要求。此紀錄說明來源，不代表已取得其他音樂作品的權利或完成法律上的相似性審查。

| 音檔 | 曲名 | 製作 | 原始碼 | 授權 | 需署名 | 核對日期 | LUFS / dBTP |
|---|---|---|---|---|---|---|---|
| menu.ogg | Forest Postcard | Parcel Pop Express / Codex | [合成器](scripts/forest_audio.py) | 原創 | 否 | 2027-01-01 | −15.7 / −2.3 |
| menu.mp3 | Forest Postcard | Parcel Pop Express / Codex | [合成器](scripts/forest_audio.py) | 原創 | 否 | 2027-01-01 | −16.2 / −2.4 |
| cottage.ogg | Cottage Letters | Parcel Pop Express / Codex | [合成器](scripts/forest_audio.py) | 原創 | 否 | 2027-01-01 | −15.6 / −3.0 |
| cottage.mp3 | Cottage Letters | Parcel Pop Express / Codex | [合成器](scripts/forest_audio.py) | 原創 | 否 | 2027-01-01 | −16.1 / −3.6 |
| play.ogg | Morning Route | Parcel Pop Express / Codex | [合成器](scripts/forest_audio.py) | 原創 | 否 | 2027-01-01 | −15.8 / −2.8 |
| play.mp3 | Morning Route | Parcel Pop Express / Codex | [合成器](scripts/forest_audio.py) | 原創 | 否 | 2027-01-01 | −16.3 / −3.3 |

三首曲目各 16 小節，分別為 96、80、108 BPM。從專案根目錄執行 `python3 scripts/forest_audio.py` 可重製，需 NumPy 和具備 libvorbis、libmp3lame 的 FFmpeg。以 FFmpeg ebur128 的 true peak 模式量測輸出。發行檔位於 public/audio。

## 音效

[Web Audio 原始碼](src/shared/audio.ts) 在執行時以振盪器與固定種子的噪音合成，沒有外部音效檔。專案自製，新增部分由 Codex 協助，無第三方取樣及署名要求。核對日期為 2027-01-01。

- 商店與更衣間使用 paper、fabric、wear、purchase、set、stamp、tap。
- 裝潢使用 thud 和 stamp。試聽與慶祝共用 motif。
- 關卡沿用 shift、pop、combo、land、win、lose、tap、stamp、thud、honk、whoosh。

## 未發行的舊素材

[Space Jazz](art-source/audio/space-jazz.mp3) 已移出 public。保留原專案的作者與授權紀錄，未重新查證，不用於本版遊戲。作者為 Kevin MacLeod（[incompetech](https://incompetech.com/)），原標示為 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，需署名，原專案已轉碼為 96 kbps。
