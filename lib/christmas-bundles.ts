import type { ProductBundle } from '@/lib/types/product-bundle'

/** Seasonal Christmas combos — shown on /christmas-combos, not the main Bundles page. */
export const CHRISTMAS_BUNDLE_BADGE = 'Christmas'

export function isChristmasBundle(
  bundle: Pick<ProductBundle, 'badge'> | { badge?: string | null },
): boolean {
  return (bundle.badge ?? '').trim().toLowerCase() === CHRISTMAS_BUNDLE_BADGE.toLowerCase()
}

export function filterStorefrontBundles(
  bundles: ProductBundle[],
  mode: 'standard' | 'christmas',
): ProductBundle[] {
  return bundles.filter((bundle) => {
    const isChristmas = isChristmasBundle(bundle)
    return mode === 'christmas' ? isChristmas : !isChristmas
  })
}
