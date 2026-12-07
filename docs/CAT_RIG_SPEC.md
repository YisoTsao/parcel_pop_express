# CAT_MASTER_RIG 規格

Blender 用 +Z 朝上、−Y 向前、+X 為角色左側。匯出 glTF 後使用 +Y 朝上、+Z 向前、+X 為角色左側。地面位於 Blender z=0／glTF y=0，身體耳尖高度為 1。綁定姿勢為裸身模型的原始 T Pose。遊戲以角色實例外層縮放，不改變蒙皮的 bind matrices。

## 骨架

- `Root → Pelvis → Spine → Chest → Neck → Head`
- `Head → Ear_L / Ear_R`
- `Chest → UpperArm_{L,R} → Forearm_{L,R} → Hand_{L,R}`
- `Pelvis → Thigh_{L,R} → Shin_{L,R} → Foot_{L,R}`
- `Pelvis → Tail_01 → Tail_02 → Tail_03 → Tail_04`

每頂點最多四個有效骨骼權重，總和為 1。`Root` 用於姿勢落地和彈跳。耳、尾都具有獨立蒙皮權重和動畫。角色換裝時繼續使用原實例的骨骼、Mixer 和播放進度。

| GLB 節點 | 父骨骼 | 用途 |
|---|---|---|
| Socket_Head | Head | 帽子 |
| Socket_Face | Head | 眼鏡 |
| Socket_Neck | Neck | 吊牌 |
| Socket_Chest | Chest | 徽章 |
| Socket_Back | Chest | 郵包／背包 |
| Socket_Hand_L | Hand_L | 左手道具 |
| Socket_Hand_R | Hand_R | 右手道具 |
| Socket_Tail | Tail_04 | 尾部配件 |

Socket 的 Rest Pose 局部資產軸與 glTF 角色世界軸一致。配件以 socket 為原點，可在 manifest 以局部平移、弧度旋轉與統一縮放微調。新服裝必須在主角色原始模型空間試穿，以骨名及逆綁定矩陣驗證。在服裝 GLB 內攜帶的 joint palette 只供傳輸，Three.js 會綁至角色目前的 Bone 實例。
