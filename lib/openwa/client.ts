import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'

const SESSION_NAME = 'gelos-broadcast'
const SESSION_FILE = path.join(process.cwd(), '.openwa', 'session.json')
const KEY_FILE = path.join(process.cwd(), 'vendor', 'openwa', 'data', '.api-key')

export type OpenWaSession = {
  id: string
  name: string
  status: string
  phone: string | null
  pushName: string | null
  lastError: string | null
}

export type OpenWaBatchStatus = {
  batchId: string
  status: string
  progress?: {
    total?: number
    sent?: number
    failed?: number
    pending?: number
    cancelled?: number
  }
  results?: Array<{
    chatId?: string
    status?: string
    error?: { code?: string; message?: string }
  }>
}

export class OpenWaError extends Error {
  status: number

  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}

export function getOpenWaBaseUrl() {
  return (process.env.OPENWA_BASE_URL?.trim() || 'http://127.0.0.1:2785').replace(
    /\/$/,
    '',
  )
}

export function readOpenWaApiKey() {
  const fromEnv = process.env.OPENWA_API_KEY?.trim()
  if (fromEnv) return fromEnv
  if (!existsSync(KEY_FILE)) return ''
  try {
    return readFileSync(KEY_FILE, 'utf8').trim()
  } catch {
    return ''
  }
}

export function isOpenWaConfigured() {
  return Boolean(readOpenWaApiKey())
}

function readStoredSessionId() {
  const fromEnv = process.env.OPENWA_SESSION_ID?.trim()
  if (fromEnv) return fromEnv
  if (!existsSync(SESSION_FILE)) return ''
  try {
    const parsed = JSON.parse(readFileSync(SESSION_FILE, 'utf8')) as {
      id?: string
    }
    return parsed.id?.trim() || ''
  } catch {
    return ''
  }
}

function storeSessionId(id: string) {
  mkdirSync(path.dirname(SESSION_FILE), { recursive: true })
  writeFileSync(SESSION_FILE, JSON.stringify({ id, name: SESSION_NAME }), 'utf8')
}

async function openWaFetch<T>(
  pathname: string,
  init: RequestInit = {},
): Promise<T> {
  const apiKey = readOpenWaApiKey()
  if (!apiKey) {
    throw new OpenWaError(
      'OpenWA is not running yet, or its API key is missing.',
      503,
    )
  }

  let response: Response
  try {
    response = await fetch(`${getOpenWaBaseUrl()}${pathname}`, {
      ...init,
      headers: {
        'X-API-Key': apiKey,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
      cache: 'no-store',
    })
  } catch {
    throw new OpenWaError(
      'OpenWA is not reachable. Start the local OpenWA gateway first.',
      503,
    )
  }

  const text = await response.text()
  let body: unknown = null
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = { message: text.slice(0, 200) }
    }
  }

  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'message' in body
        ? Array.isArray((body as { message: unknown }).message)
          ? (body as { message: string[] }).message.join(', ')
          : String((body as { message: unknown }).message)
        : `OpenWA request failed (${response.status})`
    throw new OpenWaError(message, response.status)
  }

  return body as T
}

export async function getOpenWaHealth() {
  try {
    const response = await fetch(`${getOpenWaBaseUrl()}/api/health`, {
      cache: 'no-store',
    })
    if (!response.ok) return { reachable: false, status: 'down' }
    const body = (await response.json()) as { status?: string }
    return { reachable: true, status: body.status ?? 'ok' }
  } catch {
    return { reachable: false, status: 'down' }
  }
}

function asSession(value: unknown): OpenWaSession | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<OpenWaSession>
  if (!row.id || !row.name) return null
  return {
    id: row.id,
    name: row.name,
    status: row.status ?? 'created',
    phone: row.phone ?? null,
    pushName: row.pushName ?? null,
    lastError: row.lastError ?? null,
  }
}

export async function listOpenWaSessions() {
  const body = await openWaFetch<unknown>('/api/sessions')
  const rows = Array.isArray(body)
    ? body
    : body && typeof body === 'object' && Array.isArray((body as { data?: unknown }).data)
      ? ((body as { data: unknown[] }).data)
      : []
  return rows.map(asSession).filter((row): row is OpenWaSession => Boolean(row))
}

export async function getOpenWaSession(id: string) {
  return asSession(await openWaFetch<unknown>(`/api/sessions/${id}`))
}

export async function ensureOpenWaSession() {
  const storedId = readStoredSessionId()
  if (storedId) {
    try {
      const existing = await getOpenWaSession(storedId)
      if (existing) return existing
    } catch (error) {
      if (!(error instanceof OpenWaError) || error.status !== 404) throw error
    }
  }

  const sessions = await listOpenWaSessions()
  const named = sessions.find((session) => session.name === SESSION_NAME)
  if (named) {
    storeSessionId(named.id)
    return named
  }

  const created = asSession(
    await openWaFetch<unknown>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name: SESSION_NAME }),
    }),
  )
  if (!created) throw new OpenWaError('OpenWA did not return a session.')
  storeSessionId(created.id)
  return created
}

export async function startOpenWaSession(id: string) {
  try {
    const started = asSession(
      await openWaFetch<unknown>(`/api/sessions/${id}/start`, {
        method: 'POST',
      }),
    )
    return started ?? (await getOpenWaSession(id))
  } catch (error) {
    if (
      error instanceof OpenWaError &&
      error.status === 400 &&
      /already/i.test(error.message)
    ) {
      return getOpenWaSession(id)
    }
    throw error
  }
}

export async function getOpenWaQr(id: string) {
  try {
    const body = await openWaFetch<{ qrCode?: string; status?: string }>(
      `/api/sessions/${id}/qr`,
    )
    return body.qrCode ?? null
  } catch (error) {
    if (error instanceof OpenWaError && (error.status === 400 || error.status === 404)) {
      return null
    }
    throw error
  }
}

export async function sendOpenWaBulk(sessionId: string, chatIds: string[], text: string) {
  return openWaFetch<{ batchId: string; status: string; totalMessages: number }>(
    `/api/sessions/${sessionId}/messages/send-bulk`,
    {
      method: 'POST',
      body: JSON.stringify({
        messages: chatIds.map((chatId) => ({
          chatId,
          type: 'text',
          content: { text },
        })),
        options: {
          delayBetweenMessages: 4000,
          randomizeDelay: true,
          stopOnError: false,
        },
      }),
    },
  )
}

export async function getOpenWaBatch(sessionId: string, batchId: string) {
  return openWaFetch<OpenWaBatchStatus>(
    `/api/sessions/${sessionId}/messages/batch/${batchId}`,
  )
}

export async function cancelOpenWaBatch(sessionId: string, batchId: string) {
  return openWaFetch<OpenWaBatchStatus>(
    `/api/sessions/${sessionId}/messages/batch/${batchId}/cancel`,
    { method: 'POST' },
  )
}
