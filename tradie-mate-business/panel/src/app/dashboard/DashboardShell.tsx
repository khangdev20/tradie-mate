'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import {
  DashboardLinksProvider,
  DashboardShellHeader,
  DashboardSidebar,
  DashLayout,
  dashboardWorkspace,
  isOsPanelRoute,
} from '@tradiemate/ui'
import { usePanelSession, usePanelSessionActions } from '../panel-session'
import { editorHref, webHomeHref } from './_links'

function roleLabel(role: 'owner' | 'manager') {
  return role === 'owner' ? 'Owner' : 'Manager'
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = usePanelSession()
  const { signOut, signingOut, notice } = usePanelSessionActions()
  const pathname = usePathname()
  const density = isOsPanelRoute(pathname) ? 'os' : 'comfortable'
  const account = {
    name: dashboardWorkspace.name,
    initials: dashboardWorkspace.initials,
    meta: `${roleLabel(session.role)} · ${dashboardWorkspace.meta}`,
  }

  return (
    <DashboardLinksProvider editorHref={editorHref} backHref={webHomeHref}>
      <DashLayout
        density={density}
        header={
          <DashboardShellHeader
            account={account}
            settingsHref="/dashboard/settings"
            onSignOut={() => { void signOut() }}
            signingOut={signingOut}
            notice={notice || undefined}
            density={density}
          />
        }
        sidebar={<DashboardSidebar density={density} />}
      >
        {children}
      </DashLayout>
    </DashboardLinksProvider>
  )
}