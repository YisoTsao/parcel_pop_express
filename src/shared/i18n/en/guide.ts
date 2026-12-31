/** CRAZYGAMES_FIX_SPEC §4–§5: tutorial, mechanic cards, guide, hint limits, pause and leave prompts. */
export const GUIDE: Record<string, string> = {
  // tutorial (§4.1)
  '按住這一排，往 {arrow} 拖動整排！': 'Hold this row and drag the whole row {arrow}!',
  '這次按住這一欄，往 {arrow} 拖動整欄！': 'Now hold this column and drag it {arrow}!',
  '教學 {n}/2': 'Tutorial {n}/2',
  '差一點！請拖動發亮的那一{line}，不會扣步數。': 'Almost! Drag the glowing {line}. No move is used.',
  '排': 'row',
  '欄': 'column',
  '也可以用方向鍵': 'Arrow keys work too',
  '在 {moves} 步內收集 {n} 個這種貨箱！': 'Collect {n} of these parcels in {moves} moves!',
  '完成訂單上的目標！': 'Complete the order goals!',
  '上手了！': 'You got it!',
  '還剩 {n} 步，接下來自由發揮。': '{n} moves left. The rest is up to you!',
  '重看教學': 'Replay Tutorial',
  '請先離開關卡': 'Leave the level first',
  // mechanic cards and guide (§4.2)
  '新機制': 'New!',
  '知道了': 'Got it',
  '遊戲說明': 'How to Play',
  '查看': 'Open',
  '滑動整排、整欄': 'Slide rows and columns',
  '按住任一貨箱拖動，整排（或整欄）會一起循環滑動。湊出 3 個以上同色就會出貨。': 'Drag any parcel: its whole row (or column) slides and wraps around. Line up 3 or more of one color to ship them.',
  '出貨輸送帶': 'Delivery Belt',
  '消掉的貨箱會搭上外圈輸送帶送進貨車。徽章上的「×N」是這一批同色貨箱的數量，不是分數倍率；每一箱都會算進目標。':
    'Cleared parcels ride the outer belt to the truck. The "×N" badge is how many parcels of that color are in the batch, not a score multiplier. Every parcel counts toward your goal.',
  '火箭箱': 'Rocket Parcel',
  '一次連成 4 個同色，會留下一個帶箭頭的火箭箱。之後再把它湊進 3 連，就會沿箭頭方向清掉一整排或一整欄。':
    'Match 4 in a line to make a rocket parcel with an arrow. Match it again and it clears the whole row or column the arrow points along.',
  '炸彈箱': 'Bomb Parcel',
  '一次連成 5 個，或排成 L／T 形，會做出炸彈箱。把它湊進 3 連就會引爆，清掉周圍 3×3 的貨箱。':
    'Match 5 in a line, or in an L or T shape, to make a bomb parcel. Match it again and it blasts the 3×3 area around it.',
  '雙色訂單': 'Two-Color Orders',
  '訂單上有兩種顏色時，兩個目標都要在步數用完前達成才算送達。': 'When an order lists two colors, finish both goals before you run out of moves.',
  '木箱': 'Wooden Crates',
  '木箱會跟著滑動，但不能湊成 3 連。在它旁邊（上下左右）湊出 3 連就能敲它一下；標「2」的厚木箱要敲兩下。':
    'Crates slide along but never match. Make a match right next to one (up, down, left or right) to knock it once; crates marked "2" need two hits.',
  '自動輸送帶': 'Auto Conveyors',
  '有箭頭軌道的那一排（或欄），會在你每走一步之後自己往箭頭方向滑一格，可能幫你湊出新的連線。':
    'A row or column on an arrow track slides one step along the arrow after each of your moves, and may line up new matches for you.',
  '冰凍貨箱': 'Frozen Parcels',
  '結冰的貨箱可以跟著滑動，但不會被消除。在它旁邊湊出 3 連就能解凍，之後就跟一般貨箱一樣。':
    'Frozen parcels slide but cannot be cleared. Make a match next to one to thaw it; then it is a normal parcel.',
  '鎖鏈貨箱': 'Chained Parcels',
  '上鎖的貨箱固定在原地，整排滑動時它不會動。把它湊進 3 連或用特殊箱炸到，就能打開鎖。':
    'Chained parcels stay put when their row slides. Match them, or hit them with a special parcel, to open the chain.',
  '貨架破洞': 'Holes',
  '棋盤上的破洞不放貨箱。滑動和掉落時，貨箱都會直接越過破洞。': 'Holes hold no parcels. Parcels skip right over them when sliding and falling.',
  '8×8 大倉': 'Big 8×8 Boards',
  '棋盤變大了！一次滑動能影響更多貨箱，先觀察整排再出手。': 'The board is bigger! One slide moves more parcels, so look over the whole line before you move.',
  // hint limits (§5.3) and loss assist (§5.5)
  '教學中無法使用': 'Not available during the tutorial',
  '提示冷卻中，{n} 秒後可再用': 'Hint recharging: ready in {n} s',
  '免費提示 {n} 次': '{n} free hint',
  '這關有點難！下一次挑戰多送你 1 次免費提示。': 'Tough one! Your next try gets 1 extra free hint.',
  // map side panels (§6.3)
  '本章': 'Chapter',
  '下一站': 'Next Stop',
  // pause and leave (§6.4, §7.2)
  '暫停・設定': 'Pause & Settings',
  '遊戲暫停': 'Paused',
  '關卡已暫停，按「繼續」回到遊戲。': 'The level is paused. Tap Resume to keep playing.',
  '繼續': 'Resume',
  '離開這一關？': 'Leave this level?',
  '這一關的進度不會保存，下次要從頭開始。': 'Progress in this level is not saved. You will start over next time.',
  '繼續遊玩': 'Keep Playing',
  '離開': 'Leave',
  '跳過教學': 'Skip tutorial',
  '試試這一步：會消掉訂單要的顏色！': 'Try this move: it clears the color you need!',
};
