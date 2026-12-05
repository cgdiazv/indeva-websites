import type { Metadata, Viewport } from 'next'
import { Montserrat } from 'next/font/google'
import Script from 'next/script'
import './globals.css'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Analytics from '@/components/Analytics'
import SecureChatInitializer from '@/components/SecureChatInitializer'

// This pulls in Montserrat and optimizes it
const montserrat = Montserrat({ subsets: ['latin'] })
const GA_ID = 'G-LNFEHR878Q'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
}

export const metadata: Metadata = {
  title: 'Indeva Websites | Web Design, Hosting & Domains',
  description: 'Professional web design, high-speed managed cloud hosting, and end-to-end domain registration solutions.',
  icons: {
    icon: '/logo-indeva.png',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // The suppressHydrationWarning goes directly on the html tag below
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={montserrat.className}>
        {/* Google Analytics Setup */}
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
          strategy="afterInteractive"
        />
        <Script id="gtag-init" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_ID}', { page_path: window.location.pathname });`}
        </Script>

        {/* Chatbase AI Chatbot Setup */}
        <Script
          src="https://www.chatbase.co/embed.min.js"
          id="teiaJVIZDJR9ssASXZHuj"
          strategy="afterInteractive"
          data-domain="www.chatbase.co"
          defer
        />
        <SecureChatInitializer />

        <Navbar />
        <main className="min-h-screen">{children}</main>
        <Footer />
        <Analytics />
      </body>
    </html>
  )
}