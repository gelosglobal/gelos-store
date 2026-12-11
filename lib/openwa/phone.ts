/** Digits with country code, suitable for an OpenWA chat id. */
export function toOpenWaDigits(raw: string): string | null {
  let digits = raw.replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `233${digits.slice(1)}`
  } else if (digits.length === 9) {
    digits = `233${digits}`
  }
  if (digits.length < 10 || digits.length > 15) return null
  return digits
}

export function toOpenWaChatId(raw: string): string | null {
  const digits = toOpenWaDigits(raw)
  return digits ? `${digits}@c.us` : null
}

export function maskWhatsAppNumber(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length <= 4) return '****'
  return `***${digits.slice(-4)}`
}
