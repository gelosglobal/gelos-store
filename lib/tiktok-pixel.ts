import { convertFromBase, hasExchangeRate, USD_TO_LOCAL } from '@/lib/exchange-rates'

export const TIKTOK_PIXEL_ID =
  process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID?.trim() || 'DCCPLP3C77UA7JK9K56G'

/** TikTok ROAS accepts this ISO 4217 subset. GHS is not included. */
const TIKTOK_CURRENCIES = new Set([
  'AED', 'ARS', 'AUD', 'BDT', 'BHD', 'BIF', 'BOB', 'BRL', 'CAD', 'CHF', 'CLP',
  'CNY', 'COP', 'CRC', 'CZK', 'DKK', 'DZD', 'EGP', 'EUR', 'GBP', 'GTQ', 'HKD',
  'HNL', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KES', 'KHR', 'KRW', 'KWD',
  'KZT', 'MAD', 'MOP', 'MXN', 'MYR', 'NGN', 'NIO', 'NOK', 'NZD', 'OMR', 'PEN',
  'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RUB', 'SAR', 'SEK', 'SGD', 'THB',
  'TRY', 'TWD', 'UAH', 'USD', 'VES', 'VND', 'ZAR',
])

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

/** Convert unsupported shopper currencies (notably GHS) to USD for TikTok. */
export function toTikTokMoney(
  amount: number,
  currency?: string,
): { value: number; currency: string } {
  const code = currency?.trim().toUpperCase() || 'GHS'
  if (TIKTOK_CURRENCIES.has(code)) {
    return { value: roundMoney(amount), currency: code }
  }

  let amountInGhs = amount
  if (code !== 'GHS') {
    if (hasExchangeRate(code)) {
      const unitsPerGhs = convertFromBase(1_000_000, code) / 1_000_000
      if (unitsPerGhs > 0) amountInGhs = amount / unitsPerGhs
    } else {
      const localPerUsd = USD_TO_LOCAL[code]
      const usdPerGhs = convertFromBase(1_000_000, 'USD') / 1_000_000
      if (localPerUsd && localPerUsd > 0 && usdPerGhs > 0) {
        amountInGhs = amount / localPerUsd / usdPerGhs
      }
    }
  }

  return {
    value: convertFromBase(amountInGhs, 'USD'),
    currency: 'USD',
  }
}

export type TikTokPixelLineItem = {
  id: string
  quantity?: number
  name?: string
  price?: number
}

type TikTokQueueItem = [string, Record<string, unknown> | undefined]

declare global {
  interface Window {
    ttq?: {
      page?: (...args: unknown[]) => void
      track?: (event: string, params?: Record<string, unknown>) => void
      load?: (pixelId: string) => void
    }
    TiktokAnalyticsObject?: string
    __gelosTtqQueue?: TikTokQueueItem[]
  }
}

export function isTikTokPixelEnabled(): boolean {
  return Boolean(TIKTOK_PIXEL_ID)
}

function enqueueOrTrack(
  event: string,
  params?: Record<string, unknown>,
  eventId?: string,
) {
  if (typeof window === 'undefined' || !isTikTokPixelEnabled()) return
  const payload = eventId ? { ...(params ?? {}), event_id: eventId } : params
  if (typeof window.ttq?.track === 'function') {
    window.ttq.track(event, payload)
    return
  }
  window.__gelosTtqQueue = window.__gelosTtqQueue || []
  window.__gelosTtqQueue.push([event, payload])
}

export function flushTikTokQueue() {
  if (typeof window === 'undefined' || typeof window.ttq?.track !== 'function') {
    return
  }
  const queued = window.__gelosTtqQueue ?? []
  window.__gelosTtqQueue = []
  for (const [event, params] of queued) {
    window.ttq.track(event, params)
  }
}

export function trackTikTokPageView() {
  if (typeof window === 'undefined' || !isTikTokPixelEnabled()) return
  window.ttq?.page?.()
}

function cartPayload(
  items: TikTokPixelLineItem[],
  value: number,
  currency = 'GHS',
) {
  const money = toTikTokMoney(value, currency)
  return {
    contents: items.map((item) => ({
      content_id: item.id,
      content_type: 'product',
      content_name: item.name,
      quantity: item.quantity ?? 1,
      ...(typeof item.price === 'number'
        ? { price: toTikTokMoney(item.price, currency).value }
        : {}),
    })),
    value: money.value,
    currency: money.currency,
  }
}

export function trackTikTokViewContent(product: {
  id: string
  name: string
  price: number
  category?: string
  currency?: string
}) {
  const money = toTikTokMoney(product.price, product.currency)
  enqueueOrTrack('ViewContent', {
    contents: [
      {
        content_id: product.id,
        content_type: 'product',
        content_name: product.name,
        quantity: 1,
        price: money.value,
      },
    ],
    content_type: 'product',
    content_category: product.category,
    value: money.value,
    currency: money.currency,
  })
}

export function trackTikTokAddToCart(product: {
  id: string
  name: string
  price: number
  quantity: number
  currency?: string
}) {
  const unit = toTikTokMoney(product.price, product.currency)
  const total = toTikTokMoney(product.price * product.quantity, product.currency)
  enqueueOrTrack('AddToCart', {
    contents: [
      {
        content_id: product.id,
        content_type: 'product',
        content_name: product.name,
        quantity: product.quantity,
        price: unit.value,
      },
    ],
    value: total.value,
    currency: total.currency,
  })
}

export function trackTikTokInitiateCheckout(
  items: TikTokPixelLineItem[],
  value: number,
  currency = 'GHS',
) {
  enqueueOrTrack('InitiateCheckout', cartPayload(items, value, currency))
}

export function trackTikTokViewCart(
  items: TikTokPixelLineItem[],
  value: number,
  currency = 'GHS',
) {
  enqueueOrTrack('ViewCart', cartPayload(items, value, currency))
}

export function trackTikTokViewCategory(input: {
  category: string
  contentIds: string[]
}) {
  enqueueOrTrack('ViewContent', {
    content_type: 'product_group',
    content_category: input.category,
    contents: input.contentIds.map((id) => ({
      content_id: id,
      content_type: 'product',
      quantity: 1,
    })),
  })
}

export function trackTikTokSearch(searchString: string) {
  enqueueOrTrack('Search', { query: searchString })
}

export function trackTikTokContact() {
  enqueueOrTrack('Contact')
}

export function trackTikTokLead(contentName?: string) {
  enqueueOrTrack('SubmitForm', {
    ...(contentName ? { content_name: contentName } : {}),
  })
}

export function trackTikTokSubscribe(input?: {
  value?: number
  currency?: string
}) {
  const money =
    typeof input?.value === 'number'
      ? toTikTokMoney(input.value, input.currency)
      : { value: undefined, currency: toTikTokMoney(0, input?.currency).currency }
  enqueueOrTrack('Subscribe', {
    ...(typeof money.value === 'number' ? { value: money.value } : {}),
    currency: money.currency,
  })
}

export function trackTikTokSchedule(contentName?: string) {
  enqueueOrTrack('SubmitForm', {
    content_name: contentName || 'Schedule',
  })
}

export function trackTikTokCompleteRegistration(contentName?: string) {
  enqueueOrTrack('CompleteRegistration', {
    ...(contentName ? { content_name: contentName } : {}),
  })
}

export function trackTikTokAddPaymentInfo(
  items: TikTokPixelLineItem[],
  value: number,
  currency = 'GHS',
) {
  enqueueOrTrack('AddPaymentInfo', cartPayload(items, value, currency))
}

export function trackTikTokPurchase(input: {
  value: number
  currency?: string
  orderId?: string
  items: TikTokPixelLineItem[]
}) {
  const payload = {
    ...cartPayload(input.items, input.value, input.currency ?? 'GHS'),
    ...(input.orderId ? { order_id: input.orderId } : {}),
  }
  enqueueOrTrack('PlaceAnOrder', payload, input.orderId ? `${input.orderId}:order` : undefined)
  enqueueOrTrack('CompletePayment', payload, input.orderId)
}
