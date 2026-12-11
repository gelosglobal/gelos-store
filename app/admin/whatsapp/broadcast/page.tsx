'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, QrCode, Send } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPageHeader } from '@/components/admin/admin-page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

type Channel = 'cloud' | 'openwa'
type Audience = 'open_window' | 'whatsapp_contacts' | 'customers'

type SessionState = {
  reachable?: boolean
  configured?: boolean
  status?: string
  phone?: string | null
  pushName?: string | null
  qrCode?: string | null
  lastError?: string | null
  error?: string
}

type BroadcastJob = {
  id: string
  status: string
  recipients: number
  processed: number
  sent: number
  failed: number
  error?: string | null
  failures?: Array<{ to: string; message: string }>
}

export default function AdminWhatsappBroadcastPage() {
  const [message, setMessage] = useState('')
  const [channel, setChannel] = useState<Channel>('cloud')
  const [audience, setAudience] = useState<Audience>('open_window')
  const [testNumber, setTestNumber] = useState('')
  const [counts, setCounts] = useState({
    whatsappContacts: 0,
    openWindow: 0,
    customers: 0,
    openwaContacts: 0,
  })
  const [session, setSession] = useState<SessionState | null>(null)
  const [job, setJob] = useState<BroadcastJob | null>(null)
  const [loading, setLoading] = useState(true)
  const [linking, setLinking] = useState(false)
  const [sending, setSending] = useState(false)

  const loadCounts = useCallback(async () => {
    const res = await fetch('/api/admin/whatsapp/broadcast')
    const data = (await res.json()) as {
      whatsappContacts?: number
      openWindow?: number
      customers?: number
      openwaContacts?: number
      job?: BroadcastJob | null
      error?: string
    }
    if (!res.ok) throw new Error(data.error ?? 'Could not load recipients')
    setCounts({
      whatsappContacts: data.whatsappContacts ?? 0,
      openWindow: data.openWindow ?? 0,
      customers: data.customers ?? 0,
      openwaContacts: data.openwaContacts ?? 0,
    })
    if (data.job) setJob(data.job)
  }, [])

  const loadSession = useCallback(async (start = false) => {
    const res = await fetch('/api/admin/whatsapp/openwa', {
      method: start ? 'POST' : 'GET',
    })
    const data = (await res.json()) as SessionState
    if (!res.ok) throw new Error(data.error ?? 'Could not read the WhatsApp link')
    setSession(data)
    return data
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        await Promise.all([loadCounts(), loadSession(false)])
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : 'Could not load broadcast')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadCounts, loadSession])

  useEffect(() => {
    if (channel !== 'openwa') return
    const timer = window.setInterval(() => {
      void loadSession(false).catch(() => undefined)
    }, 4000)
    return () => window.clearInterval(timer)
  }, [channel, loadSession])

  useEffect(() => {
    if (!job || (job.status !== 'queued' && job.status !== 'sending')) return
    const timer = window.setInterval(() => {
      void fetch('/api/admin/whatsapp/broadcast?job=1')
        .then(async (res) => {
          const data = (await res.json()) as { job?: BroadcastJob | null; error?: string }
          if (!res.ok) throw new Error(data.error ?? 'Could not refresh broadcast')
          if (data.job) setJob(data.job)
          if (data.job && data.job.status !== 'queued' && data.job.status !== 'sending') {
            toast.success('Broadcast finished', {
              description: `${data.job.sent} sent · ${data.job.failed} failed`,
            })
          }
        })
        .catch((error: unknown) => {
          toast.error(error instanceof Error ? error.message : 'Could not refresh broadcast')
        })
    }, 4000)
    return () => window.clearInterval(timer)
  }, [job])

  const linkNumber = async () => {
    setLinking(true)
    try {
      const data = await loadSession(true)
      if (data.status === 'ready') toast.success('WhatsApp is linked')
      else toast.message('Scan the QR code with the WhatsApp phone')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start linking')
    } finally {
      setLinking(false)
    }
  }

  const send = async (payload: Record<string, unknown>) => {
    if (message.trim().length < 1) {
      toast.error('Write a message first.')
      return
    }
    setSending(true)
    try {
      const res = await fetch('/api/admin/whatsapp/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, message, audience, ...payload }),
      })
      const data = (await res.json()) as {
        job?: BroadcastJob
        sent?: number
        failed?: number
        error?: string
      }
      if (!res.ok) throw new Error(data.error ?? 'Broadcast failed')
      if (data.job) setJob(data.job)
      if (channel === 'cloud') {
        toast.success('Broadcast finished', {
          description: `${(data as { sent?: number }).sent ?? 0} sent · ${(data as { failed?: number }).failed ?? 0} failed`,
        })
        await loadCounts()
      } else {
        toast.success('Broadcast queued', {
          description: `${data.job?.recipients ?? 0} recipient${data.job?.recipients === 1 ? '' : 's'}`,
        })
      }
    } catch (error) {
      const messageText = error instanceof Error ? error.message : 'Broadcast failed'
      toast.error(messageText)
      if (channel === 'openwa') {
        await loadSession(false).catch(() => undefined)
      }
    } finally {
      setSending(false)
    }
  }

  const cancel = async () => {
    setSending(true)
    try {
      const res = await fetch('/api/admin/whatsapp/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      })
      const data = (await res.json()) as { job?: BroadcastJob; error?: string }
      if (!res.ok) throw new Error(data.error ?? 'Could not cancel')
      if (data.job) setJob(data.job)
      toast.success('Broadcast cancelled')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not cancel')
    } finally {
      setSending(false)
    }
  }

  const recipientCount =
    channel === 'cloud'
      ? audience === 'whatsapp_contacts'
        ? counts.whatsappContacts
        : counts.openWindow
      : audience === 'customers'
        ? counts.customers
        : counts.openwaContacts
  const linked = session?.status === 'ready'
  const busy = channel === 'openwa' && (job?.status === 'queued' || job?.status === 'sending')
  const canSend =
    message.trim().length >= 1 &&
    recipientCount > 0 &&
    (channel === 'cloud' || linked)

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="WhatsApp broadcast"
        description="Cloud API stays on the current business number. OpenWA sends from a separate linked WhatsApp number."
      >
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              className="h-9 gap-2 bg-neutral-950 hover:bg-neutral-800"
              disabled={
                sending || busy || !canSend
              }
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send broadcast
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Send this WhatsApp message?</AlertDialogTitle>
              <AlertDialogDescription>
                This sends to {recipientCount} contact{recipientCount === 1 ? '' : 's'} through{' '}
                {channel === 'cloud' ? 'the Cloud API business number' : 'the separate OpenWA number'}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={sending}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-neutral-950 text-white hover:bg-neutral-800"
                onClick={() => void send({})}
                disabled={sending}
              >
                {sending ? 'Sending…' : 'Send'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </AdminPageHeader>

      <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="space-y-2">
          <Label htmlFor="broadcast-channel">Send from</Label>
          <select
            id="broadcast-channel"
            value={channel}
            onChange={(event) => {
              const next = event.target.value as Channel
              setChannel(next)
              setAudience(next === 'cloud' ? 'open_window' : 'whatsapp_contacts')
            }}
            className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
          >
            <option value="cloud">Cloud API business number</option>
            <option value="openwa">Other WhatsApp number (OpenWA)</option>
          </select>
        </div>
      </div>

      {channel === 'openwa' ? (
      <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-neutral-950">Other WhatsApp number</p>
            <p className="text-sm text-neutral-500">
              {loading
                ? 'Checking the local gateway…'
                : session?.reachable
                  ? linked
                    ? `Ready${session.phone ? ` · ${session.phone}` : ''}${session.pushName ? ` · ${session.pushName}` : ''}`
                    : `Status: ${session.status ?? 'not linked'}`
                  : session?.lastError || 'OpenWA is not running on this computer.'}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-10 gap-2"
            disabled={linking || session?.reachable === false}
            onClick={() => void linkNumber()}
          >
            {linking ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
            {linked ? 'Refresh link' : 'Link WhatsApp'}
          </Button>
        </div>
        {session?.qrCode ? (
          <div className="flex flex-col items-start gap-2">
            {/* QR is a data URL from the local OpenWA gateway. */}
            <img
              src={session.qrCode}
              alt="WhatsApp linking QR code"
              className="h-56 w-56 rounded-xl border border-neutral-200 bg-white p-2"
            />
            <p className="text-xs text-neutral-500">
              This number is not linked right now. On the phone, open WhatsApp → Linked devices → Link a device, then scan this code.
            </p>
          </div>
        ) : null}
        {session?.lastError && session.reachable ? (
          <p className="text-xs text-red-600">{session.lastError}</p>
        ) : null}
        <p className="text-xs text-neutral-500">
          Link a different WhatsApp number here. The Cloud API number stays on the official API.
        </p>
      </div>
      ) : null}

      <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="space-y-2">
          <Label htmlFor="broadcast-message">Message</Label>
          <Textarea
            id="broadcast-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Write the WhatsApp message…"
            className="min-h-[180px]"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="broadcast-audience">Recipients</Label>
          <select
            id="broadcast-audience"
            value={audience}
            onChange={(event) => setAudience(event.target.value as Audience)}
            className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
          >
            {channel === 'cloud' ? (
              <>
                <option value="open_window">
                  Messaged in the last 24 hours ({loading ? '…' : counts.openWindow})
                </option>
                <option value="whatsapp_contacts">
                  All WhatsApp contacts ({loading ? '…' : counts.whatsappContacts})
                </option>
              </>
            ) : (
              <>
                <option value="whatsapp_contacts">
                  WhatsApp contacts ({loading ? '…' : counts.openwaContacts})
                </option>
                <option value="customers">
                  Customers with a phone ({loading ? '…' : counts.customers})
                </option>
              </>
            )}
          </select>
          {channel === 'cloud' ? (
            <p className="text-xs text-neutral-500">
              WhatsApp accepts a normal message only while the 24-hour chat window is open.
              Contacts outside that window can fail until an approved template is available.
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="broadcast-test">Send to one number</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="broadcast-test"
              value={testNumber}
              onChange={(event) => setTestNumber(event.target.value)}
              placeholder="2335XXXXXXXX"
              className="h-10"
            />
            <Button
              type="button"
              variant="outline"
              className="h-10 gap-2"
              disabled={
                sending ||
                busy ||
                (channel === 'openwa' && !linked) ||
                !testNumber.trim() ||
                message.trim().length < 1
              }
              onClick={() => void send({ to: testNumber })}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send one
            </Button>
          </div>
        </div>

        {channel === 'openwa' && job ? (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm">
            <p className="font-medium text-neutral-950">Last broadcast: {job.status}</p>
            <p className="text-neutral-600">
              {job.processed} of {job.recipients} processed · {job.sent} sent · {job.failed} failed
            </p>
            {job.error ? <p className="mt-1 text-red-600">{job.error}</p> : null}
            {job.failures?.[0]?.message ? (
              <p className="mt-1 text-red-600">{job.failures[0].message}</p>
            ) : null}
            {busy ? (
              <Button
                type="button"
                variant="outline"
                className="mt-3 h-9"
                disabled={sending}
                onClick={() => void cancel()}
              >
                Cancel broadcast
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
