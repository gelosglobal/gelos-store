import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { prisma } from '@/lib/prisma'
import {
  cancelOpenWaBatch,
  ensureOpenWaSession,
  getOpenWaBatch,
  getOpenWaSession,
  OpenWaError,
  sendOpenWaBulk,
} from '@/lib/openwa/client'
import { maskWhatsAppNumber, toOpenWaChatId, toOpenWaDigits } from '@/lib/openwa/phone'

const JOB_FILE = path.join(process.cwd(), '.openwa', 'broadcast.json')
const BATCH_SIZE = 100

export type BroadcastAudience = 'whatsapp_contacts' | 'customers'

export type BroadcastJob = {
  id: string
  sessionId: string
  message: string
  audience: BroadcastAudience | 'single'
  recipients: string[]
  cursor: number
  batchId: string | null
  batchSize: number
  status: 'queued' | 'sending' | 'completed' | 'cancelled' | 'failed'
  sent: number
  failed: number
  failures: Array<{ to: string; message: string }>
  error?: string
  createdAt: string
  updatedAt: string
}

function readJob(): BroadcastJob | null {
  if (!existsSync(JOB_FILE)) return null
  try {
    return JSON.parse(readFileSync(JOB_FILE, 'utf8')) as BroadcastJob
  } catch {
    return null
  }
}

function writeJob(job: BroadcastJob) {
  mkdirSync(path.dirname(JOB_FILE), { recursive: true })
  job.updatedAt = new Date().toISOString()
  writeFileSync(JOB_FILE, JSON.stringify(job), 'utf8')
  return job
}

function uniqueDigits(values: Array<string | null | undefined>) {
  const seen = new Set<string>()
  for (const value of values) {
    if (!value) continue
    const digits = toOpenWaDigits(value)
    if (digits) seen.add(digits)
  }
  return [...seen]
}

export async function listBroadcastRecipients(audience: BroadcastAudience) {
  if (audience === 'customers') {
    const rows = await prisma.customer.findMany({
      where: { phone: { not: '' } },
      select: { phone: true },
    })
    return uniqueDigits(rows.map((row) => row.phone))
  }

  const rows = await prisma.waAgentCustomer.findMany({
    select: { whatsappId: true, alternatePhone: true },
  })
  return uniqueDigits(
    rows.flatMap((row) => [row.whatsappId, row.alternatePhone]),
  )
}

export async function countBroadcastRecipients() {
  const [whatsappContacts, customers] = await Promise.all([
    listBroadcastRecipients('whatsapp_contacts'),
    listBroadcastRecipients('customers'),
  ])
  return {
    whatsappContacts: whatsappContacts.length,
    customers: customers.length,
  }
}

export function publicJob(job: BroadcastJob | null) {
  if (!job) return null
  return {
    id: job.id,
    status: job.status,
    audience: job.audience,
    recipients: job.recipients.length,
    processed: Math.min(job.cursor, job.recipients.length),
    sent: job.sent,
    failed: job.failed,
    failures: job.failures.slice(0, 20),
    error: job.error ?? null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  }
}

export function getBroadcastJob() {
  return readJob()
}

async function requireReadySession() {
  const session = await ensureOpenWaSession()
  const fresh = (await getOpenWaSession(session.id)) ?? session
  if (fresh.status !== 'ready') {
    throw new OpenWaError(
      'Link the WhatsApp number by scanning the QR code before sending.',
      409,
    )
  }
  return fresh
}

export async function startBroadcastJob(input: {
  message: string
  audience: BroadcastAudience
  to?: string
}) {
  const current = readJob()
  if (current && (current.status === 'queued' || current.status === 'sending')) {
    throw new OpenWaError('A broadcast is already sending.', 409)
  }

  const session = await requireReadySession()
  const single = input.to ? toOpenWaDigits(input.to) : null
  if (input.to && !single) {
    throw new OpenWaError('Enter a WhatsApp number with country code.', 400)
  }

  const recipients = single
    ? [single]
    : await listBroadcastRecipients(input.audience)

  if (recipients.length === 0) {
    throw new OpenWaError('No phone numbers to message.', 400)
  }

  const now = new Date().toISOString()
  const job = writeJob({
    id: `job_${Date.now()}`,
    sessionId: session.id,
    message: input.message,
    audience: single ? 'single' : input.audience,
    recipients,
    cursor: 0,
    batchId: null,
    batchSize: 0,
    status: 'queued',
    sent: 0,
    failed: 0,
    failures: [],
    createdAt: now,
    updatedAt: now,
  })

  return advanceBroadcastJob(job)
}

async function submitNextBatch(job: BroadcastJob) {
  if (job.cursor >= job.recipients.length) {
    job.status = 'completed'
    job.batchId = null
    return writeJob(job)
  }

  const slice = job.recipients.slice(job.cursor, job.cursor + BATCH_SIZE)
  const chatIds = slice
    .map((digits) => toOpenWaChatId(digits))
    .filter((chatId): chatId is string => Boolean(chatId))

  const batch = await sendOpenWaBulk(job.sessionId, chatIds, job.message)
  job.batchId = batch.batchId
  job.batchSize = chatIds.length
  job.status = 'sending'
  return writeJob(job)
}

export async function advanceBroadcastJob(existing?: BroadcastJob | null) {
  const job = existing ?? readJob()
  if (!job) return null
  if (job.status === 'completed' || job.status === 'cancelled' || job.status === 'failed') {
    return job
  }

  try {
    if (!job.batchId) return submitNextBatch(job)

    const batch = await getOpenWaBatch(job.sessionId, job.batchId)
    const done =
      batch.status === 'completed' ||
      batch.status === 'failed' ||
      batch.status === 'cancelled'

    if (!done) {
      job.status = 'sending'
      return writeJob(job)
    }

    for (const result of batch.results ?? []) {
      if (result.status === 'sent') job.sent += 1
      else if (result.status === 'failed' || result.status === 'cancelled') {
        job.failed += 1
        if (job.failures.length < 40) {
          job.failures.push({
            to: maskWhatsAppNumber(result.chatId ?? ''),
            message: result.error?.message || result.status || 'Send failed',
          })
        }
      }
    }

    const accounted = (batch.results ?? []).filter(
      (result) => result.status === 'sent' || result.status === 'failed' || result.status === 'cancelled',
    ).length
    if (accounted === 0 && batch.progress) {
      job.sent += batch.progress.sent ?? 0
      job.failed += (batch.progress.failed ?? 0) + (batch.progress.cancelled ?? 0)
    }

    job.cursor += job.batchSize || BATCH_SIZE
    job.batchId = null
    job.batchSize = 0

    if (batch.status === 'cancelled') {
      job.status = 'cancelled'
      return writeJob(job)
    }

    writeJob(job)
    return submitNextBatch(job)
  } catch (error) {
    job.status = 'failed'
    job.error = error instanceof Error ? error.message : 'Broadcast failed'
    return writeJob(job)
  }
}

export async function cancelBroadcastJob() {
  const job = readJob()
  if (!job) throw new OpenWaError('No broadcast is running.', 404)
  if (job.batchId && (job.status === 'queued' || job.status === 'sending')) {
    try {
      await cancelOpenWaBatch(job.sessionId, job.batchId)
    } catch {
      // The batch may already have finished.
    }
  }
  job.status = 'cancelled'
  job.batchId = null
  return writeJob(job)
}
