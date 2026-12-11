import { t } from '../../shared/i18n';

/**
 * Feature unlocks for new players (docs/CRAZYGAMES_PREP.md D117): one feature at a time, each introduced once on
 * the result panel of the level that opens it. Pure: derived from the delivered campaign levels only, so there is
 * no extra save field and older saves that are past a level see the feature as already open.
 */
export type Feature = 'shop' | 'house' | 'daily';

export const UNLOCK_LEVEL: Record<Feature, number> = { shop: 2, house: 4, daily: 6 };

export function isUnlocked(feature: Feature, completedLevelIds: readonly number[]): boolean {
  // Levels open in order (D100), so having delivered the unlock level means everything before it too.
  return completedLevelIds.includes(UNLOCK_LEVEL[feature]);
}

/** The feature a first clear of `levelId` opens, if any. */
export function featureUnlockedBy(levelId: number): Feature | null {
  for (const [feature, level] of Object.entries(UNLOCK_LEVEL) as [Feature, number][]) if (level === levelId) return feature;
  return null;
}

export function unlockCopy(feature: Feature) {
  switch (feature) {
    case 'shop':
      return { title: t('森林百貨開張了！'), body: t('用金幣幫橘貓挑新衣服和配件。'), cta: t('去逛逛') };
    case 'house':
      return { title: t('貓咪小屋開放了！'), body: t('布置家具，收集材料就能擴建小屋。'), cta: t('去看看') };
    case 'daily':
      return { title: t('每日挑戰解鎖！'), body: t('每天一張新盤面，大家都玩同一盤；首次完成得 1 張郵票。'), cta: t('去挑戰') };
  }
}
