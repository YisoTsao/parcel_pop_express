/**
 * Chapters change the scenery (presentation only). Bands follow Yiso's difficulty table:
 * 1–50 warehouse (basics, crates), 51–75 dock (conveyor belts), 76+ freezer (ice + locks,
 * then the 8×8 / irregular bands). The daily order rotates by weekday.
 */
export type ChapterTheme = 'warehouse' | 'dock' | 'freezer';

export interface Chapter {
  theme: ChapterTheme;
  title: string;
  subtitle: string;
  from: number;
  to: number;
}

export const CHAPTERS: Chapter[] = [
  { theme: 'warehouse', title: '第一章・總倉', subtitle: '牛皮紙與木棧板的老倉庫', from: 1, to: 50 },
  { theme: 'dock', title: '第二章・碼頭', subtitle: '輸送帶把貨送上船', from: 51, to: 75 },
  { theme: 'freezer', title: '第三章・冷凍庫', subtitle: '結冰、上鎖與不規則貨架', from: 76, to: 998 },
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
