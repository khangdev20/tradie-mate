'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import {
  DashboardLinksProvider,
  DashboardShellHeader,
  DashboardSidebar,
  DashLayout,
  isOsPanelRoute,
} from '@tradiemate/ui'
import { usePanelSession, usePanelSessionActions } from '../panel-session'
import { panelWorkspace } from '../../lib/workspace'
import { editorHref, webHomeHref } from './_links'

/** No sidebar badges until the API supplies real counts (ADR-0042 D12). */
const NO_BADGES = {}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = usePanelSession()
  const { signOut, signingOut, notice } = usePanelSessionActions()
  const pathname = usePathname()
  const density = isOsPanelRoute(pathname) ? 'os' : 'comfortable'
  const workspace = panelWorkspace(session)
  const account = { name: workspace.name, initials: workspace.initials, meta: workspace.meta }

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
        sidebar={<DashboardSidebar density={density} workspace={workspace} badges={NO_BADGES} />}
      >
        {children}
      </DashLayout>
    </DashboardLinksProvider>
  )
}