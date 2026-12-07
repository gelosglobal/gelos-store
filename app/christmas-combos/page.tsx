'use client'

import { BundleUpsellsSection } from '@/components/bundle-upsells-section'

export default function ChristmasCombosPage() {
  return (
    <div className="min-h-screen bg-white text-foreground">
      <section className="bg-neutral-950">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/80 sm:text-xs">
            Limited-time gift sets
          </p>
          <h1 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Christmas Combos
          </h1>
          <p className="mt-3 max-w-xl text-sm text-white/75 sm:text-base">
            Curated Gelos gift sets for brighter smiles this season — add a full
            routine to your cart in one tap.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8 lg:py-14">
        <BundleUpsellsSection
          catalog="christmas"
          showAll
          limit={12}
          heading="Christmas Combos"
          description="Seasonal Gelos sets — gift a full routine in one tap."
        />
      </section>
    </div>
  )
}
