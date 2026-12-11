import { NextResponse } from 'next/server'
import {
  ensureOpenWaSession,
  getOpenWaHealth,
  getOpenWaQr,
  getOpenWaSession,
  isOpenWaConfigured,
  OpenWaError,
  startOpenWaSession,
} from '@/lib/openwa/client'
import { maskWhatsAppNumber } from '@/lib/openwa/phone'

export const dynamic = 'force-dynamic'

function errorResponse(error: unknown) {
  if (error instanceof OpenWaError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  return NextResponse.json(
    { error: error instanceof Error ? error.message : 'OpenWA request failed' },
    { status: 502 },
  )
}

async function sessionState(startIfNeeded: boolean) {
  const health = await getOpenWaHealth()
  if (!health.reachable) {
    return {
      reachable: false,
      configured: isOpenWaConfigured(),
      status: 'down',
      phone: null,
      pushName: null,
      qrCode: null,
      lastError: 'OpenWA is not running on this machine.',
    }
  }

  let session = await ensureOpenWaSession()
  if (
    startIfNeeded &&
    (session.status === 'created' ||
      session.status === 'disconnected' ||
      session.status === 'failed')
  ) {
    session = (await startOpenWaSession(session.id)) ?? session
  }

  const fresh = (await getOpenWaSession(session.id)) ?? session
  const qrCode =
    fresh.status === 'qr_ready' || fresh.status === 'initializing'
      ? await getOpenWaQr(fresh.id)
      : null

  return {
    reachable: true,
    configured: isOpenWaConfigured(),
    status: fresh.status,
    phone: fresh.phone ? maskWhatsAppNumber(fresh.phone) : null,
    pushName: fresh.pushName,
    qrCode,
    lastError: fresh.lastError,
  }
}

export async function GET() {
  try {
    return NextResponse.json(await sessionState(false))
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST() {
  try {
    return NextResponse.json(await sessionState(true))
  } catch (error) {
    return errorResponse(error)
  }
}
