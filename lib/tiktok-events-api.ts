import { createHash } from 'crypto'
import type { CheckoutLineItem } from '@/lib/checkout'
import { getPublicAppUrl } from '@/lib/env'
import { TIKTOK_PIXEL_ID, toTikTokMoney } from '@/lib/tiktok-pixel'

const EVENTS_API_URL = 'https://business-api.tiktok.com/open_api/v1.3/event/track/'

function getAccessToken(): string | undefined {
  return process.env.TIKTOK_TOKEN?.trim() || undefined
}

export function isTikTokEventsApiConfigured(): boolean {
  return Boolean(getAccessToken() && TIKTOK_PIXEL_ID)
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function hashEmail(email: string | undefined): string | undefined {
  const normalized = email?.trim().toLowerCase()
  return normalized ? sha256(normalized) : undefined
}

function hashPhone(phone: string | undefined): string | undefined {
  const raw = phone?.trim()
  let digits = raw?.replace(/\D/g, '') ?? ''
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (!digits) return undefined
  if (!raw?.startsWith('+') && digits.startsWith('0') && digits.length === 10) {
    digits = `233${digits.slice(1)}`
  } else if (!raw?.startsWith('+') && digits.length === 9) {
    digits = `233${digits}`
  }
  return sha256(`+${digits}`)
}

function hashExternalId(value: string | undefined): string | undefined {
  const normalized = value?.trim()
  return normalized ? sha256(normalized) : undefined
}

function clientIp(request?: Request): string | undefined {
  if (!request) return undefined
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || request.headers.get('x-real-ip')?.trim() || undefined
}

function pageUrl(request: Request | undefined, fallbackPath: string, explicit?: string): string {
  const trimmed = explicit?.trim()
  if (trimmed) return trimmed
  const referer = request?.headers.get('referer')?.trim()
  if (referer) return referer
  return `${getPublicAppUrl().replace(/\/$/, '')}${fallbackPath}`
}

type TikTokServerEventInput = {
  event: string
  eventId: string
  eventSourceUrl: string
  request?: Request
  email?: string
  phone?: string
  externalId?: string
  properties?: Record<string, unknown>
}

async function sendTikTokEvent(input: TikTokServerEventInput): Promise<boolean> {
  const accessToken = getAccessToken()
  if (!accessToken || !TIKTOK_PIXEL_ID) return false

  const user: Record<string, string> = {}
  const email = hashEmail(input.email)
  const phone = hashPhone(input.phone)
  const externalId = hashExternalId(input.externalId)
  const ip = clientIp(input.request)
  const userAgent = input.request?.headers.get('user-agent')?.trim()
  if (email) user.email = email
  if (phone) user.phone = phone
  if (externalId) user.external_id = externalId
  if (ip) user.ip = ip
  if (userAgent) user.user_agent = userAgent

  const payload = {
    event_source: 'web',
    event_source_id: TIKTOK_PIXEL_ID,
    data: [
      {
        event: input.event,
        event_time: Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        user,
        page: { url: input.eventSourceUrl },
        ...(input.properties ? { properties: input.properties } : {}),
      },
    ],
  }

  try {
    const res = await fetch(EVENTS_API_URL, {
      method: 'POST',
      headers: {
        'Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    const body = (await res.json().catch(() => null)) as
      | { code?: number; message?: string }
      | null

    if (!res.ok || (body && body.code !== 0 && body.code !== undefined)) {
      console.error(
        `[tiktok-events] ${input.event} failed (${res.status})`,
        body?.message ?? '',
      )
      return false
    }
    return true
  } catch (error) {
    console.error(`[tiktok-events] ${input.event} request error`, error)
    return false
  }
}

export type TikTokPurchaseInput = {
  orderNumber: string
  total: number
  currency: string
  items: CheckoutLineItem[]
  customerEmail?: string
  customerPhone?: string
  externalId?: string
  eventSourceUrl?: string
  request?: Request
}

export async function sendTikTokPurchase(
  input: TikTokPurchaseInput,
): Promise<boolean> {
  if (!isTikTokEventsApiConfigured()) return false
  const value = Number(input.total)
  if (!Number.isFinite(value) || value < 0) return false

  const money = toTikTokMoney(value, input.currency)
  return sendTikTokEvent({
    event: 'CompletePayment',
    eventId: input.orderNumber,
    eventSourceUrl: pageUrl(input.request, '/checkout/success', input.eventSourceUrl),
    request: input.request,
    email: input.customerEmail,
    phone: input.customerPhone,
    externalId: input.externalId,
    properties: {
      currency: money.currency,
      value: money.value,
      content_type: 'product',
      ...(input.items[0]?.id
        ? { content_id: String(input.items[0].id) }
        : {}),
      content_ids: input.items.map((item) => String(item.id)).filter(Boolean),
      order_id: input.orderNumber,
      contents: input.items.map((item) => ({
        content_id: String(item.id),
        content_type: 'product',
        quantity: item.quantity,
        price: toTikTokMoney(item.price, input.currency).value,
      })),
    },
  })
}

export type TikTokInitiateCheckoutInput = {
  eventId: string
  total: number
  currency: string
  items: { id: string; quantity: number }[]
  customerEmail?: string
  customerPhone?: string
  externalId?: string
  eventSourceUrl?: string
  request?: Request
}

export async function sendTikTokInitiateCheckout(
  input: TikTokInitiateCheckoutInput,
): Promise<boolean> {
  if (!isTikTokEventsApiConfigured()) return false
  const value = Number(input.total)
  if (!Number.isFinite(value) || value < 0) return false

  const money = toTikTokMoney(value, input.currency)
  return sendTikTokEvent({
    event: 'InitiateCheckout',
    eventId: input.eventId,
    eventSourceUrl: pageUrl(input.request, '/checkout', input.eventSourceUrl),
    request: input.request,
    email: input.customerEmail,
    phone: input.customerPhone,
    externalId: input.externalId,
    properties: {
      currency: money.currency,
      value: money.value,
      content_type: 'product',
      ...(input.items[0]?.id
        ? { content_id: String(input.items[0].id) }
        : {}),
      content_ids: input.items.map((item) => String(item.id)).filter(Boolean),
      contents: input.items.map((item) => ({
        content_id: String(item.id),
        content_type: 'product',
        quantity: item.quantity,
      })),
    },
  })
}
