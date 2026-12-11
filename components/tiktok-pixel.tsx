'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { isStorefrontChromeHidden } from '@/lib/dentist/portal'
import {
  applyTikTokIdentity,
  flushTikTokQueue,
  identifyTikTokUser,
  isTikTokPixelEnabled,
  TIKTOK_PIXEL_ID,
  trackTikTokPageView,
} from '@/lib/tiktok-pixel'

export function TikTokPixel() {
  const pathname = usePathname()
  const lastTrackedPath = useRef('')
  const isFirstNavigation = useRef(true)

  useEffect(() => {
    if (!isTikTokPixelEnabled()) return

    const rememberField = (event: Event) => {
      const target = event.target
      if (!(target instanceof HTMLInputElement)) return
      const type = target.type
      const autocomplete = target.autocomplete
      if (type === 'email' || autocomplete === 'email') {
        identifyTikTokUser({ email: target.value })
      }
      if (type === 'tel' || autocomplete === 'tel' || autocomplete === 'tel-national') {
        identifyTikTokUser({ phone: target.value })
      }
    }

    document.addEventListener('change', rememberField, true)
    document.addEventListener('blur', rememberField, true)
    applyTikTokIdentity()
    return () => {
      document.removeEventListener('change', rememberField, true)
      document.removeEventListener('blur', rememberField, true)
    }
  }, [])

  useEffect(() => {
    if (!isTikTokPixelEnabled() || !pathname || isStorefrontChromeHidden(pathname)) {
      return
    }

    const path = `${pathname}${window.location.search}`

    if (isFirstNavigation.current) {
      isFirstNavigation.current = false
      lastTrackedPath.current = path
      flushTikTokQueue()
      return
    }

    if (lastTrackedPath.current === path) return
    lastTrackedPath.current = path
    trackTikTokPageView()
  }, [pathname])

  if (!isTikTokPixelEnabled() || !TIKTOK_PIXEL_ID) return null

  return (
    <Script
      id="tiktok-pixel"
      strategy="afterInteractive"
      onLoad={() => {
        applyTikTokIdentity()
        flushTikTokQueue()
      }}
    >
      {`
        !function (w, d, t) {
          w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(
          var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script")
          ;n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};
          ttq.load('${TIKTOK_PIXEL_ID}');
          ttq.page();
        }(window, document, 'ttq');
      `}
    </Script>
  )
}
