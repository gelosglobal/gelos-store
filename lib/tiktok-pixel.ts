export const TIKTOK_PIXEL_ID =
  process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID?.trim() || 'DCCPLP3C77UA7JK9K56G'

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
  return {
    contents: items.map((item) => ({
      content_id: item.id,
      content_type: 'product',
      content_name: item.name,
      quantity: item.quantity ?? 1,
      ...(typeof item.price === 'number' ? { price: item.price } : {}),
    })),
    value,
    currency: currency.trim().toUpperCase() || 'GHS',
  }
}

export function trackTikTokViewContent(product: {
  id: string
  name: string
  price: number
  category?: string
  currency?: string
}) {
  enqueueOrTrack('ViewContent', {
    contents: [
      {
        content_id: product.id,
        content_type: 'product',
        content_name: product.name,
        quantity: 1,
        price: product.price,
      },
    ],
    content_type: 'product',
    content_category: product.category,
    value: product.price,
    currency: product.currency?.trim().toUpperCase() || 'GHS',
  })
}

export function trackTikTokAddToCart(product: {
  id: string
  name: string
  price: number
  quantity: number
  currency?: string
}) {
  enqueueOrTrack('AddToCart', {
    contents: [
      {
        content_id: product.id,
        content_type: 'product',
        content_name: product.name,
        quantity: product.quantity,
        price: product.price,
      },
    ],
    value: product.price * product.quantity,
    currency: product.currency?.trim().toUpperCase() || 'GHS',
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
  enqueueOrTrack('Subscribe', {
    ...(typeof input?.value === 'number' ? { value: input.value } : {}),
    currency: input?.currency?.trim().toUpperCase() || 'GHS',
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
