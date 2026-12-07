import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const CHRISTMAS_BANNER = '/gelos/christmas-combos/christmas-combos-banner.jpg'

const bannerHeights =
  'lg:min-h-[min(82vh,860px)] xl:min-h-[min(86vh,940px)]'

export function BundlePromoSection() {
  return (
    <section
      aria-labelledby="bundles-heading"
      className="px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-12 xl:px-12 xl:py-14"
    >
      <Link
        href="/christmas-combos"
        className={cn(
          'relative mx-auto block w-full max-w-7xl overflow-hidden rounded-[2rem] bg-[#9ec9e8] shadow-xl',
          'lg:max-w-[90rem] lg:rounded-[2.5rem] xl:max-w-[100rem]',
          'transition-opacity hover:opacity-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950',
          bannerHeights,
        )}
      >
        <div className="relative h-[min(58vw,17.5rem)] w-full sm:h-[min(54vw,22rem)] lg:absolute lg:inset-0 lg:h-full">
          <Image
            src={CHRISTMAS_BANNER}
            alt=""
            fill
            priority={false}
            className="object-cover object-[center_42%] lg:object-[center_center]"
            sizes="(max-width: 1024px) 100vw, 90rem"
            aria-hidden
          />
        </div>

        <div
          className={cn(
            'relative z-10 bg-white px-4 py-7 sm:px-6 sm:py-8',
            'lg:absolute lg:inset-x-0 lg:bottom-10 lg:bg-transparent lg:px-10 lg:py-0',
            'xl:bottom-14 xl:px-14',
          )}
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-600 sm:text-xs lg:sr-only">
            Limited-time gift sets
          </p>

          <h2
            id="bundles-heading"
            className="mt-2.5 text-[1.75rem] font-bold leading-[1.08] tracking-tight text-neutral-950 sm:mt-3 sm:text-4xl lg:sr-only"
          >
            Christmas Combos
          </h2>

          <p className="mt-3 max-w-md text-sm leading-relaxed text-neutral-600 sm:mt-4 sm:text-base lg:sr-only">
            Gift a brighter smile this Christmas
          </p>

          <span className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 px-7 py-3.5 text-sm font-semibold text-white sm:mt-7 sm:w-auto sm:justify-start lg:mt-0 lg:inline-flex lg:bg-neutral-950/90 lg:px-8 lg:text-base lg:backdrop-blur-sm">
            Shop Christmas Combos
            <ArrowRight className="size-4" aria-hidden />
          </span>
        </div>
      </Link>
    </section>
  )
}
