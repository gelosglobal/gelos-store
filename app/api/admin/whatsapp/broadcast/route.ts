import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminDatabaseReady } from '@/lib/db/admin-products'
import { prisma } from '@/lib/prisma'
import { OpenWaError } from '@/lib/openwa/client'
import {
  advanceBroadcastJob,
  cancelBroadcastJob,
  countBroadcastRecipients,
  getBroadcastJob,
  publicJob,
  startBroadcastJob,
} from '@/lib/openwa/broadcast-job'
import { getWhatsappAgentConfig } from '@/lib/whatsapp-agent/config'
import { sendTextMessage } from '@/lib/whatsapp-agent/whatsapp'
import * as store from '@/lib/whatsapp-agent/store'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const WINDOW_MS = 24 * 60 * 60 * 1000

const bodySchema = z.object({
  channel: z.enum(['cloud', 'openwa']).default('cloud'),
  message: z.string().trim().min(1).max(4096),
  audience: z
    .enum(['open_window', 'whatsapp_contacts', 'customers'])
    .default('open_window'),
  to: z.string().trim().max(30).optional(),
  action: z.enum(['cancel']).optional(),
})

function digitsOnly(value: string) {
  return value.replace(/\D/g, '')
}

async function openWindowIds() {
  const since = new Date(Date.now() - WINDOW_MS)
  const rows = await prisma.waAgentMessage.findMany({
    where: { role: 'user', createdAt: { gte: since } },
    select: { whatsappId: true },
  })
  return [...new Set(rows.map((row) => row.whatsappId).filter(Boolean))]
}

async function contactIds() {
  const rows = await prisma.waAgentCustomer.findMany({
    select: { whatsappId: true },
    orderBy: { updatedAt: 'desc' },
  })
  return rows.map((row) => row.whatsappId).filter(Boolean)
}

function errorResponse(error: unknown) {
  if (error instanceof OpenWaError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  return NextResponse.json(
    { error: error instanceof Error ? error.message : 'Broadcast failed' },
    { status: 502 },
  )
}

export async function GET(request: Request) {
  if (!isAdminDatabaseReady()) {
    return NextResponse.json(
      { error: 'Database is not connected.' },
      { status: 503 },
    )
  }

  const url = new URL(request.url)
  if (url.searchParams.get('job') === '1') {
    try {
      const job = await advanceBroadcastJob()
      return NextResponse.json({ job: publicJob(job) })
    } catch (error) {
      return errorResponse(error)
    }
  }

  const [contacts, openIds, openwaCounts] = await Promise.all([
    contactIds(),
    openWindowIds(),
    countBroadcastRecipients(),
  ])

  return NextResponse.json({
    whatsappContacts: contacts.length,
    openWindow: openIds.length,
    customers: openwaCounts.customers,
    openwaContacts: openwaCounts.whatsappContacts,
    job: publicJob(getBroadcastJob()),
  })
}

async function sendCloudBroadcast(input: {
  message: string
  audience: 'open_window' | 'whatsapp_contacts' | 'customers'
  to?: string
}) {
  const config = getWhatsappAgentConfig()
  if (!config.meta.accessToken || !config.meta.phoneNumberId) {
    return NextResponse.json(
      { error: 'WhatsApp Cloud API credentials are not configured.' },
      { status: 503 },
    )
  }

  const single = input.to ? digitsOnly(input.to) : ''
  if (input.to && single.length < 10) {
    return NextResponse.json(
      { error: 'Enter a WhatsApp number with country code.' },
      { status: 400 },
    )
  }

  const audience = input.audience === 'customers' ? 'whatsapp_contacts' : input.audience
  const recipients = single
    ? [single]
    : audience === 'whatsapp_contacts'
      ? await contactIds()
      : await openWindowIds()

  if (recipients.length === 0) {
    return NextResponse.json(
      {
        error:
          audience === 'open_window'
            ? 'No WhatsApp contacts have messaged in the last 24 hours.'
            : 'No WhatsApp contacts to message.',
      },
      { status: 400 },
    )
  }

  let sent = 0
  const failures: Array<{ to: string; message: string }> = []

  for (const whatsappId of recipients) {
    try {
      await sendTextMessage(whatsappId, input.message, config.meta)
      await store.saveMessage({
        whatsappId,
        role: 'assistant',
        content: input.message,
      })
      sent += 1
    } catch (error) {
      failures.push({
        to: whatsappId.length <= 4 ? '****' : `***${whatsappId.slice(-4)}`,
        message: error instanceof Error ? error.message : 'Send failed',
      })
    }
  }

  return NextResponse.json({
    ok: true,
    channel: 'cloud',
    recipients: recipients.length,
    sent,
    failed: failures.length,
    failures: failures.slice(0, 20),
  })
}

export async function POST(request: Request) {
  if (!isAdminDatabaseReady()) {
    return NextResponse.json(
      { error: 'Database is not connected.' },
      { status: 503 },
    )
  }

  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 })
  }

  if (
    json &&
    typeof json === 'object' &&
    'action' in json &&
    (json as { action?: string }).action === 'cancel'
  ) {
    try {
      const job = await cancelBroadcastJob()
      return NextResponse.json({ job: publicJob(job) })
    } catch (error) {
      return errorResponse(error)
    }
  }

  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid broadcast' },
      { status: 400 },
    )
  }

  if (parsed.data.channel === 'cloud') {
    return sendCloudBroadcast(parsed.data)
  }

  try {
    const audience =
      parsed.data.audience === 'customers' ? 'customers' : 'whatsapp_contacts'
    const job = await startBroadcastJob({
      message: parsed.data.message,
      audience,
      to: parsed.data.to,
    })
    if (!job) {
      return NextResponse.json({ error: 'Broadcast could not be started.' }, { status: 502 })
    }
    return NextResponse.json({
      ok: true,
      channel: 'openwa',
      job: publicJob(job),
      recipients: job.recipients.length,
      sent: job.sent,
      failed: job.failed,
      failures: job.failures,
    })
  } catch (error) {
    return errorResponse(error)
  }
}
