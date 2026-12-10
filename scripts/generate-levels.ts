/**
 * Level generator CLI (rules v2.2). Uses src/game/levelgen (same code the daily challenge runs in the browser).
 *
 *   bun scripts/generate-levels.ts                 → levels 1–50 into src/game/data/levels.v2.json
 *   bun scripts/generate-levels.ts 7               → regenerate only level 7
 *   bun scripts/generate-levels.ts 51-150 out.json → preview a range into another file (not shipped)
 *
 * Each level: stable board for its band profile, targets calibrated so a refill-blind greedy player
 * wins on ≥ the band's win-rate across seeds, a real witness on the level seed, and an exhaustive
 * check that it cannot be won in fewer than `minMoves` moves.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { RULE_VERSION, solve, type LevelDefinition } from '../src/game/engine';
import { generateLevel, irregularProfile, levelProfile } from '../src/game/levelgen';
import { NAMES_101_300 } from './level-names-101-300';

/** Display names + teaching hints for the shipped 50 levels (data, not rules). */
const NAMES: Record<number, [string, string?]> = {
  1: ['新手配送', '左右滑動整排、上下滑動整欄，湊 3 個同色！'],
  2: ['左右開弓', '最左邊的貨箱會從右邊轉回來。'],
  3: ['補貨來了', '消除後上方會補進新貨箱，可能接著連鎖。'],
  4: ['火箭出動', '一次連 4 個會做出火箭，消除時清掉整排！'],
  5: ['炸彈包裹', '連 5 個或 L/T 形會做出炸彈，清掉 3×3。'],
  6: ['大一號倉庫', '棋盤變成 6×6，連鎖的機會也變多了！'],
  7: ['四色快遞', '第 4 種顏色登場，留意綠色葉片箱。'],
  8: ['縱橫交錯', '橫滑、直滑交替使用，找出更多連線。'],
  9: ['連鎖反應', '從底部消除最容易引發連鎖。'],
  10: ['喘口氣', '這關比較輕鬆，練習連鎖吧。'],
  11: ['雙色訂單', '兩個目標都要完成才算送達。'],
  12: ['盯緊庫存', '先處理數量最少的顏色。'],
  13: ['尖峰時段', '步數不多，先想再滑。'],
  14: ['夜班出貨', '連鎖越長，畫面回饋越大。'],
  15: ['轉運站長', '第一章結業考！'],
  16: ['火箭工坊', '多做火箭和炸彈，一次清更多。'],
  17: ['直線加速', '直排 4 連做出直向火箭。'],
  18: ['L 形包裹', 'L 形與 T 形連線會變成炸彈。'],
  19: ['連環引爆', '特殊箱被波及時也會引爆。'],
  20: ['爆破休息站', '輕鬆一下，試試兩個炸彈連爆。'],
  21: ['大量出貨', '炸彈旁邊再放火箭，威力加倍。'],
  22: ['精準投遞', '在移動的那排做出特殊箱。'],
  23: ['火力全開', '兩個目標一起推進。'],
  24: ['連爆倉庫', '保留特殊箱，等最好的時機。'],
  25: ['煙火之夜', '輕鬆關：盡情引爆！'],
  26: ['特急包裹', '步數吃緊，靠特殊箱補量。'],
  27: ['雙線作業', '兩種顏色都需要大量出貨。'],
  28: ['極速配送', '每一步都要有價值。'],
  29: ['爆破專家', '用炸彈清出連鎖空間。'],
  30: ['特殊箱大師', '第三章結業考！'],
  31: ['木箱來了', '在木箱旁邊消除就能拆開它。'],
  32: ['拆箱入門', '木箱會跟著整排一起滑動。'],
  33: ['堆疊整理', '拆掉木箱後，上方貨箱會掉下來。'],
  34: ['木箱迷宮', '火箭和炸彈也能拆木箱。'],
  35: ['拆箱休息站', '輕鬆關：一次拆光吧。'],
  36: ['倉庫清點', '同時顧好木箱與配送目標。'],
  37: ['底層貨物', '木箱多在下半部，從下面開始。'],
  38: ['厚木箱', '厚木箱要消除兩次才會打開。'],
  39: ['加固包裝', '同一輪最多只扣一層，善用連鎖。'],
  40: ['雙層防線', '輕鬆關：練習拆厚木箱。'],
  41: ['重型倉庫', '炸彈一次能扣多個木箱。'],
  42: ['物流瓶頸', '先打通卡住的那一欄。'],
  43: ['木箱長城', '直向火箭能清整欄木箱。'],
  44: ['滿倉危機', '先拆離你最近的木箱。'],
  45: ['大掃除', '輕鬆關：好好整理倉庫。'],
  46: ['年終盤點', '木箱和顏色目標都很重。'],
  47: ['超載警報', '先做特殊箱再拆箱。'],
  48: ['最後防線', '每一步都要拆箱或出貨。'],
  49: ['倉庫之王', '接近終點了！'],
  50: ['傳說快遞員', '第四章結業考！完成就是傳說。'],
  // v2.2 previews of the later bands (conveyors, locks, irregular boards)
  51: ['輸送帶上線', '黑色輸送帶每回合結束會自動把那一欄推一格。'],
  52: ['順流而下', '先想好輸送帶下一步會把貨箱送到哪裡。'],
  53: ['搭便車', '輸送帶推完也可能接著連鎖，免費！'],
  54: ['五色貨櫃', '第 5 種顏色：紫色愛心箱。'],
  55: ['輸送帶休息站', '輕鬆關：看輸送帶幫你出貨。'],
  56: ['雙向輸送', '兩條輸送帶方向相反，留意紅色滾筒那端。'],
  57: ['交通尖峰', '輸送帶也會帶著木箱移動。'],
  58: ['分揀中心', '把同色貨箱送上輸送帶的路線。'],
  59: ['夜間分揀', '輕鬆關：練習預判兩條輸送帶。'],
  60: ['輸送帶主任', '輸送帶章節小考！'],
  61: ['貨櫃轉角', '輸送帶和木箱一起出現時，先看輸送帶會把誰推走。'],
  62: ['逆流而上', '往上推的輸送帶會把底部貨箱送到最上面。'],
  63: ['多重訂單', '目標不只一個時，先挑最接近完成的。'],
  64: ['齒輪咬合', '兩條輸送帶中間的那幾欄最容易連鎖。'],
  65: ['碼頭午休', '輕鬆關：讓輸送帶幫你湊連線。'],
  66: ['吊車作業', '厚木箱在輸送帶上也要消除兩次。'],
  67: ['夜霧碼頭', '先拆掉擋住輸送帶的木箱。'],
  68: ['滿載貨船', '步數不多，讓輸送帶幫你接力。'],
  69: ['潮汐時刻', '輸送帶推完再看一眼，常有免費連鎖。'],
  70: ['港口休息站', '輕鬆關：練習預判輸送帶的方向。'],
  71: ['重櫃出港', '木箱和顏色目標都很重，別浪費步數。'],
  72: ['雙線轉運', '讓兩條輸送帶輪流幫你補貨。'],
  73: ['港務檢查', '先處理數量最多的目標。'],
  74: ['最後一班船', '留意紅色滾筒那端，貨箱會從另一頭冒出來。'],
  75: ['碼頭總管', '輸送帶章節結業考！'],
  76: ['鎖鏈登場', '鎖鏈箱固定不動，但能和同色連線；一連線就解鎖。'],
  77: ['繞過鎖頭', '整排滑動時，貨箱會繞過鎖鏈箱。'],
  78: ['冰與鎖', '冰凍箱要在旁邊消除，鎖鏈箱要直接連進線裡。'],
  79: ['卡住的貨', '貨箱掉落時會穿過鎖鏈箱，落到下面的空位。'],
  80: ['開鎖休息站', '輕鬆關：火箭和炸彈也能開鎖。'],
  81: ['冷凍入庫', '冰凍箱要在旁邊消除才會解凍。'],
  82: ['鎖鏈清點', '鎖鏈箱要直接連進三連線才會打開。'],
  83: ['霜凍貨架', '冰塊在邊角時，用直欄把同色貨箱送過去。'],
  84: ['固定錨點', '鎖鏈箱不會移動，拿它當連線的固定點。'],
  85: ['冷凍休息站', '輕鬆關：試著一次解凍好幾格。'],
  86: ['結冰的訂單', '解凍和出貨一起推進，別只顧一邊。'],
  87: ['寒流來襲', '冰塊變多了，從冰塊旁邊開始消除。'],
  88: ['冷鏈物流', '火箭和炸彈的爆炸也能解凍。'],
  89: ['深夜冷庫', '鎖鏈箱固定不動，繞過它來湊連線。'],
  90: ['暖爐休息站', '輕鬆關：練習開鎖和解凍。'],
  91: ['極地快遞', '步數吃緊，每一步都要解凍或出貨。'],
  92: ['冰封倉庫', '先處理角落的冰塊，那裡最難碰到。'],
  93: ['雙重保險', '冰塊和鎖鏈都要清乾淨才算送達。'],
  94: ['冰點以下', '動手前想好這一步會不會引發連鎖。'],
  95: ['冷凍主任', '冷凍倉前段小考！'],
  96: ['缺角倉庫', '棋盤有破洞！貨箱會繞過破洞滑動和掉落。'],
  97: ['中庭花園', '中間的洞把棋盤分成一圈，善用直欄。'],
  98: ['柱子迷宮', '破洞會切斷連線，換個方向湊。'],
  99: ['八角倉庫', '角落的排比較短，滑起來節奏不同。'],
  100: ['大結局', '破洞、木箱、冰塊一次到齊！'],
  ...NAMES_101_300,
};

const args = process.argv.slice(2);
const OUT = args[1] ?? 'src/game/data/levels.v2.json';
/**
 * Shipped ids 96–100 are the irregular-board finale built from the 151+ profile (v2.6 moved them
 * from 151–155 so the map has no gap). Profile + seed still come from the original number, so
 * regenerating them is byte-identical apart from the id.
 */
const PROFILE_OF: Record<number, number> = { 96: 151, 97: 152, 98: 153, 99: 154, 100: 155 };
/** "7", "51-60" or "51-75,81-95,96-100". Generated levels replace same-id levels already in OUT; others are kept. */
const ids = (args[0] ?? '1-50').split(',').flatMap((part) => {
  const [a, b] = part.split('-').map(Number) as [number, number?];
  return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i);
});

const existing: LevelDefinition[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).levels : [];
const byId = new Map(existing.map((l) => [l.id, l]));
for (const n of ids) {
  const t0 = Date.now();
  const pn = PROFILE_OF[n] ?? n;
  const p = PROFILE_OF[n] ? irregularProfile(pn) : levelProfile(pn);
  const [name, hint] = NAMES[n] ?? [`${p.chapter} ${n}`];
  let g = null;
  for (let attempt = 0; attempt < 6 && !g; attempt++) {
    const cand = generateLevel(p, n, (pn * 7919 + attempt * 104729) >>> 0, { name, hint, calibrationSeeds: 48, holdoutSeeds: 64, maxTries: 60 });
    // exhaustive: no win in fewer than minMoves
    const quick = solve({ ...cand.level, moveLimit: p.minMoves - 1 }, { maxNodes: 600_000, maxMs: 60_000 });
    if (quick.status === 'unsolvable') g = cand;
    else console.log(`  L${n}: rejected (win in ≤${p.minMoves - 1} moves: ${quick.status})`);
  }
  if (!g) throw new Error(`L${n}: no candidate passed the quick-win check`);
  byId.set(n, g.level);
  const goals = g.level.objectives.map((o) => (o.type === 'collectColor' ? `${o.color}×${o.count}` : `${o.type}×${o.count}`)).join(' + ');
  console.log(
    `L${n} ${name} [${p.band} ${p.width}×${p.height} ${p.colors}色${p.pendingMechanics.length ? ' pending:' + p.pendingMechanics.join('/') : ''}] moves ${g.level.moveLimit}, ${goals}, calibrated ${(g.calibratedWinRate * 100).toFixed(0)}% (bar ${(p.targetWinRate * 100).toFixed(0)}%), witness ${g.level.witnessMoves.length}, ${Date.now() - t0}ms`,
  );
}
const levels = [...byId.values()].sort((a, b) => a.id - b.id);
writeFileSync(OUT, JSON.stringify({ ruleVersion: RULE_VERSION, levels }, null, 2) + '\n');
console.log(`wrote ${levels.length} levels → ${OUT}`);
