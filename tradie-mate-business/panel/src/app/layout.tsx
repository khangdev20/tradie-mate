import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { Providers } from './providers'
import { PanelSessionGate } from './panel-session'
import { env } from '../config/env'
import { webAppUrl } from '../config/web-url'

export const metadata: Metadata = {
  title: 'TradieMate Business',
  description: 'Manage your business sites',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <PanelSessionGate urls={{
            coreAuthUrl: env.CORE_AUTH_URL.replace(/\/$/, ''),
            webOrigin: new URL(webAppUrl).origin,
            panelOrigin: new URL(env.PANEL_URL ?? 'http://localhost:4200').origin,
          }}>
            {children}
          </PanelSessionGate>
        </Providers>
      </body>
    </html>
  )
}
