/**
 * Seed / upsert Christmas combo product bundles.
 * Run: pnpm exec tsx --env-file=.env.local scripts/seed-christmas-combos.ts
 */
import { existsSync } from 'fs'
import path from 'path'
import { prisma } from '../lib/prisma'

type ComboDef = {
  bundleId: string
  name: string
  description: string
  imageFile: string
  price: number
  productIds: string[]
  sortOrder: number
}

const COMBOS: ComboDef[] = [
  {
    bundleId: 'simple-smile-combo',
    name: 'Simple Smile Combo',
    description:
      'Bamboo brushes, foaming mouthwash, portable flosser, whitening strips, and flavored toothpaste — an easy Christmas starter set.',
    imageFile: 'simple-smile-combo.jpg',
    price: 500,
    productIds: ['8', '21', '36', '7', '1'],
    sortOrder: 0,
  },
  {
    bundleId: 'quick-brightening-combo',
    name: 'Quick Brightening Combo',
    description:
      'Electric toothbrush, water flosser, stain mouthwash, purple whitening strips, and toothpaste for a brighter smile fast.',
    imageFile: 'quick-brightening-combo.jpg',
    price: 800,
    productIds: ['25', '35', '55', '7', '1'],
    sortOrder: 1,
  },
  {
    bundleId: 'fresh-smile-combo',
    name: 'Fresh Smile Combo',
    description:
      'SonicWave brush, water flosser, stain mouthwash, coconut mint pulling oil, and toothpaste for all-day freshness.',
    imageFile: 'fresh-smile-combo.jpg',
    price: 1000,
    productIds: ['25', '35', '55', '31', '1'],
    sortOrder: 2,
  },
  {
    bundleId: 'care-correct-combo',
    name: 'Care & Correct Combo',
    description:
      'Electric brush, foaming mouthwash, flosser, V34 colour corrector, pulling oil, and toothpaste — care plus shade correction.',
    imageFile: 'care-correct-combo.jpg',
    price: 1150,
    productIds: ['25', '21', '35', '39', '31', '1'],
    sortOrder: 3,
  },
  {
    bundleId: 'on-the-go-combo',
    name: 'On-the-Go Combo',
    description:
      'Travel-ready electric brush, flosser, stain mouthwash, whitening strips, and toothpaste for smiles on the move.',
    imageFile: 'on-the-go-combo.jpg',
    price: 1200,
    productIds: ['25', '35', '55', '7', '1'],
    sortOrder: 4,
  },
  {
    bundleId: 'christmas-glow-combo',
    name: 'Christmas Glow Combo',
    description:
      'Matching pink brush & flosser, foaming mouthwash, strips, stain mouthwash, LED whitening device, and toothpaste.',
    imageFile: 'christmas-glow-combo.jpg',
    price: 1500,
    productIds: ['25', '35', '21', '7', '55', '10', '1'],
    sortOrder: 5,
  },
  {
    bundleId: 'premium-smile-kit',
    name: 'Premium Smile Kit',
    description:
      'Mint brush & flosser, foaming mouthwash, toothpaste, and the full V34 3-in-1 shade correction kit.',
    imageFile: 'premium-smile-kit.jpg',
    price: 1700,
    productIds: ['25', '35', '21', '1', '3'],
    sortOrder: 6,
  },
]

async function resolveCoverImage(
  combo: ComboDef,
  productImageById: Map<string, string>,
): Promise<string> {
  const publicPath = path.join(
    process.cwd(),
    'public/gelos/christmas-combos',
    combo.imageFile,
  )
  if (existsSync(publicPath)) {
    return `/gelos/christmas-combos/${combo.imageFile}`
  }

  for (const productId of combo.productIds) {
    const image = productImageById.get(productId)?.trim()
    if (image) return image
  }

  return ''
}

async function main() {
  const products = await prisma.product.findMany({
    where: { productId: { in: COMBOS.flatMap((c) => c.productIds) } },
    select: { productId: true, image: true },
  })
  const productImageById = new Map(
    products.map((product) => [product.productId, product.image]),
  )

  for (const combo of COMBOS) {
    const image = await resolveCoverImage(combo, productImageById)
    const data = {
      name: combo.name,
      description: combo.description,
      image,
      badge: 'Christmas',
      productIds: combo.productIds,
      price: combo.price,
      active: true,
      sortOrder: combo.sortOrder,
    }

    const existing = await prisma.productBundle.findUnique({
      where: { bundleId: combo.bundleId },
      select: { bundleId: true },
    })

    if (existing) {
      await prisma.productBundle.update({
        where: { bundleId: combo.bundleId },
        data,
      })
      console.log(`updated ${combo.bundleId} image=${image ? 'yes' : 'fallback'}`)
    } else {
      await prisma.productBundle.create({
        data: {
          bundleId: combo.bundleId,
          ...data,
        },
      })
      console.log(`created ${combo.bundleId} image=${image ? 'yes' : 'fallback'}`)
    }
  }

  // Do not rewrite standard bundle sortOrder — Christmas combos live on
  // /christmas-combos and are filtered out of /shop?bundles=true.
  console.log(`done — ${COMBOS.length} Christmas combos ready (badge=Christmas)`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
