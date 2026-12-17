/**
 * The one brand name (CRAZYGAMES_FIX_SPEC §3.2). Every screen, the logo, the 3D shop sign and
 * the document <title> read it from here; never hard-code the name elsewhere.
 * zh-TW keeps its Chinese name as a subtitle of the same brand; English shows only BRAND_NAME.
 * (No imports: i18n uses this module to keep <title> in step with the language.)
 */
export const BRAND_NAME = 'Parcel Pop Express';
/** zh-TW subtitle of the same brand (never shown in English mode). */
export const BRAND_NAME_ZH = '轉轉物流局';

type Lang = 'en' | 'zh-TW';

/** Name for headings and labels in the given language. */
export function brandLabel(locale: Lang): string {
  return locale === 'en' ? BRAND_NAME : `${BRAND_NAME_ZH} ${BRAND_NAME}`;
}

export function documentTitle(locale: Lang): string {
  return locale === 'en' ? BRAND_NAME : `${BRAND_NAME}｜${BRAND_NAME_ZH}`;
}
