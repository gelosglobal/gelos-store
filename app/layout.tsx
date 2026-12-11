import type { Metadata } from 'next'
import { Geist, Geist_Mono, Plus_Jakarta_Sans } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { CartProvider } from '@/components/cart-provider'
import { StorePromotionsProvider } from '@/components/store-promotions-provider'
import { CartUpsellSettingsProvider } from '@/components/cart-upsell-settings-provider'
import { AffiliateProvider } from '@/components/affiliate-provider'
import { LocationProvider } from '@/components/location-provider'
import { MarketSettingsProvider } from '@/components/market-settings-provider'
import { ProductsProvider } from '@/components/products-provider'
import { StorefrontChatDock } from '@/components/storefront-chat-dock'
import { LiveVisitorsTracker } from '@/components/live-visitors-tracker'
import { MetaPixel } from '@/components/meta-pixel'
import { TikTokPixel } from '@/components/tiktok-pixel'
import { MetaParamBuilder } from '@/components/meta-param-builder'
import { SiteNavbar } from '@/components/site-navbar'
import { SiteFooterShell } from '@/components/site-footer-shell'
import { Toaster } from 'sonner'
import { UploadThingSSRPlugin } from '@/components/uploadthing-ssr-plugin'
import './globals.css'

const _geist = Geist({ subsets: ['latin'] })
const _geistMono = Geist_Mono({ subsets: ['latin'] })

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
})

export const metadata: Metadata = {
  title: 'Gelos | Premium Dental Care',
  description: 'Discover premium dental care products including whitening kits, charcoal powder, tongue scrapers, and more.',
  other: {
    'facebook-domain-verification': '1lbp60a0z7kieudy5y5c9zceuc2rc7',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      {
        url: '/icon-light-32x32.png',
        sizes: '32x32',
        type: 'image/png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        sizes: '32x32',
        type: 'image/png',
        media: '(prefers-color-scheme: dark)',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body
        className={`${plusJakarta.variable} font-sans antialiased bg-background text-foreground`}
      >
        <UploadThingSSRPlugin />
        <ProductsProvider>
        <LocationProvider>
          <MarketSettingsProvider>
          <StorePromotionsProvider>
            <CartUpsellSettingsProvider>
            <AffiliateProvider>
            <CartProvider>
              <SiteNavbar />
              <LiveVisitorsTracker />
              <MetaPixel />
              <TikTokPixel />
              <MetaParamBuilder />
              {children}
              <SiteFooterShell />
              <StorefrontChatDock />
              <Toaster position="top-center" richColors closeButton />
              {process.env.NODE_ENV === 'production' && <Analytics />}
            </CartProvider>
            </AffiliateProvider>
            </CartUpsellSettingsProvider>
          </StorePromotionsProvider>
          </MarketSettingsProvider>
        </LocationProvider>
        </ProductsProvider>
      </body>
    </html>
  )
}
