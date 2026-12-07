/**
 * Restore main (non-Christmas) bundle sort order after Christmas seed bumped them.
 * Run: pnpm exec tsx --env-file=.env.local scripts/restore-standard-bundle-sort.ts
 */
import { prisma } from '../lib/prisma'

/** Live Bundles order: Fresh Breath, Gum Care, Student, then remaining. */
const STANDARD_SORT: Record<string, number> = {
  'watermelon-duo': 0,
  'fresh-breath-bundle': 0,
  'gum-care-bundle': 1,
  'student-bundle': 2,
  'couples-bundle': 3,
  'ultimate-oral-care-bundle': 4,
  'ultimate-bundle': 4,
}

const CHRISTMAS_IDS = [
  'simple-smile-combo',
  'quick-brightening-combo',
  'fresh-smile-combo',
  'care-correct-combo',
  'on-the-go-combo',
  'christmas-glow-combo',
  'premium-smile-kit',
]

async function main() {
  const rows = await prisma.productBundle.findMany({
    select: { bundleId: true, name: true, badge: true, sortOrder: true },
    orderBy: { sortOrder: 'asc' },
  })

  console.log('before:')
  for (const row of rows) {
    console.log(`  ${row.sortOrder} ${row.bundleId} (${row.name}) badge=${row.badge ?? '-'}`)
  }

  const christmasSet = new Set(CHRISTMAS_IDS)
  const standard = rows.filter(
    (row) =>
      !christmasSet.has(row.bundleId) &&
      (row.badge ?? '').trim().toLowerCase() !== 'christmas',
  )

  for (const [index, row] of standard.entries()) {
    const sortOrder =
      STANDARD_SORT[row.bundleId] ??
      Math.max(10, ...Object.values(STANDARD_SORT)) + 1 + index
    await prisma.productBundle.update({
      where: { bundleId: row.bundleId },
      data: { sortOrder },
    })
    console.log(`restored ${row.bundleId} -> sortOrder ${sortOrder}`)
  }

  // Keep Christmas combos at 0–6 among themselves (only used on /christmas-combos)
  for (const [index, bundleId] of CHRISTMAS_IDS.entries()) {
    const exists = await prisma.productBundle.findUnique({
      where: { bundleId },
      select: { bundleId: true },
    })
    if (!exists) continue
    await prisma.productBundle.update({
      where: { bundleId },
      data: { sortOrder: index },
    })
  }

  const after = await prisma.productBundle.findMany({
    select: { bundleId: true, name: true, badge: true, sortOrder: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  })
  console.log('after:')
  for (const row of after) {
    console.log(`  ${row.sortOrder} ${row.bundleId} (${row.name}) badge=${row.badge ?? '-'}`)
  }
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
