/**
 * Full Launch monetization hooks for the Forest Store (shop spec §6.3). Signatures only: the Basic Launch build
 * never calls these, shows no ad buttons and sells nothing for real money. Each resolves "no reward" so a stray
 * call cannot grant coins. Before enabling any of them, size the rewards with docs/SHOP_ECONOMY.md so ad coins
 * do not undercut shop prices (one rewarded ad should be worth well under one level's coins).
 */
import { requestRewardedAd } from './platform';

/** Off for Basic Launch. The shop renders the reserved entry points only when this is true. */
export const SHOP_ADS_ENABLED = false;

export type ShopAdPlacement =
  /** "Watch an ad for coins" where the Buy button says "Need N more coins". */
  | 'shopShortfall'
  /** Top up the gap to the pinned wishlist item. */
  | 'wishlistTopUp'
  /** Once-a-day free coins on the store's front. */
  | 'dailyCoins';

/** Coins a rewarded ad at this placement would grant; 0 while disabled. */
export function shopAdReward(_placement: ShopAdPlacement, _shortfall = 0): number {
  return 0;
}

/** Show a rewarded ad and resolve the coins earned (0 = none). Never shows anything while disabled. */
export async function watchShopAd(placement: ShopAdPlacement, shortfall = 0): Promise<number> {
  if (!SHOP_ADS_ENABLED) return 0;
  // Full Launch: extend requestRewardedAd's placements and credit the reward through the store.
  const ok = await requestRewardedAd('hint');
  return ok ? shopAdReward(placement, shortfall) : 0;
}
