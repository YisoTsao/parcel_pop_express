/**
 * Chapters change the scenery (presentation only). Bands follow Yiso's difficulty table:
 * 1–50 warehouse (basics, crates), 51–75 dock (conveyor belts), 76–100 freezer (ice + locks,
 * irregular finale); D100 adds chapters 4–7 (101–300) reusing the three sceneries. The daily order rotates by weekday.
 */
export type ChapterTheme = 'warehouse' | 'dock' | 'freezer';

export interface Chapter {
  theme: ChapterTheme;
  title: string;
  subtitle: string;
  from: number;
  to: number;
  /** Round badge on the map's chapter header (a square crop that reads at 56 px). */
  icon: string;
}

export const CHAPTERS: Chapter[] = [
  { theme: 'warehouse', title: '第一章・總倉', subtitle: '牛皮紙與木棧板的老倉庫', from: 1, to: 50, icon: 'art/post-office.webp' },
  { theme: 'dock', title: '第二章・碼頭', subtitle: '輸送帶把貨送上船', from: 51, to: 75, icon: 'art/ui/chapters/dock.webp' },
  { theme: 'freezer', title: '第三章・冷凍庫', subtitle: '結冰、上鎖與不規則貨架', from: 76, to: 100, icon: 'art/ui/chapters/freezer.webp' },
  { theme: 'dock', title: '第四章・大港口', subtitle: '8×8 大倉，多目標與橫向輸送帶', from: 101, to: 150, icon: 'art/ui/chapters/port.webp' },
  { theme: 'freezer', title: '第五章・極光冷鏈', subtitle: '大量冰凍箱、鎖鏈與冷庫輸送帶', from: 151, to: 200, icon: 'art/ui/chapters/aurora.webp' },
  { theme: 'warehouse', title: '第六章・迷宮倉庫', subtitle: '破洞貨架、厚木箱與雙軸輸送', from: 201, to: 250, icon: 'art/ui/chapters/maze.webp' },
  { theme: 'dock', title: '第七章・郵務總局', subtitle: '所有規則一次到齊的傳說之路', from: 251, to: 998, icon: 'art/ui/chapters/hq.webp' },
];

export function chapterFor(levelId: number): Chapter {
  return CHAPTERS.find((c) => levelId >= c.from && levelId <= c.to) ?? CHAPTERS[0]!;
}

export function themeFor(levelId: number, dailyDate: string | null): ChapterTheme {
  if (dailyDate) {
    const [y, m, d] = dailyDate.split('-').map(Number) as [number, number, number];
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return (['warehouse', 'dock', 'freezer'] as const)[wd % 3]!;
  }
  return chapterFor(levelId).theme;
}
