'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createSite, listSites, PanelApiError, publishSite, type SiteRow } from '../../lib/api'
import { usePanelSession } from '../panel-session'

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  draft: { text: 'Draft', cls: 'panel-badge-draft' },
  live: { text: 'Live', cls: 'panel-badge-live' },
}

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_LABEL[status] ?? { text: status, cls: 'panel-badge-draft' }
  // Convey status with text as well as colour (WCAG).
  return <span className={`panel-badge ${s.cls}`}>{s.text}</span>
}

export default function SitesPage() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  const queryKey = ['sites', orgId]
  const sites = useQuery({
    queryKey, queryFn: listSites,
    retry: (attempt, error) => attempt < 1 && !(error instanceof PanelApiError && error.status < 500),
  })

  const create = useMutation({
    mutationFn: () => createSite({ slug: `site-${Date.now()}`, templateId: 'clean' }, profileId),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  })

  const publish = useMutation({
    mutationFn: (id: string) => publishSite(id, profileId),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  })

  return (
    <main className="panel-main">
      <h1 className="panel-h1">Your sites</h1>
      <p className="panel-sub">One site per business. Create it, then publish when it is ready.</p>

      <div className="panel-bar">
        <div aria-live="polite">
          {sites.isLoading && <span>Loading your sites…</span>}
          {publish.isPending && <span>Publishing…</span>}
        </div>
        <button
          type="button"
          className="panel-btn"
          onClick={() => create.mutate()}
          disabled={create.isPending || !sites.data || sites.data.sites.length > 0}
        >
          {create.isPending ? 'Creating…' : 'Create site'}
        </button>
      </div>

      {(sites.error || create.error || publish.error) && (
        <div className="panel-msg panel-msg-error" role="alert">
          {(sites.error || create.error || publish.error)?.message}
        </div>
      )}

      {sites.data && sites.data.sites.length === 0 && !sites.isLoading && (
        <div className="panel-msg">No sites yet. Create one to get started.</div>
      )}

      {sites.data && sites.data.sites.length > 0 && (
        <table className="panel-table">
          <caption>Sites for your business and their build status</caption>
          <thead>
            <tr>
              <th scope="col">Address</th>
              <th scope="col">Template</th>
              <th scope="col">Status</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {sites.data.sites.map((site: SiteRow) => (
              <tr key={site.id}>
                <td>{site.slug}</td>
                <td>{site.templateId}</td>
                <td>
                  <StatusBadge status={site.status} />
                </td>
                <td>
                  <button
                    type="button"
                    className="panel-btn panel-btn-secondary"
                    onClick={() => publish.mutate(site.id)}
                    disabled={publish.isPending}
                    aria-label={`Publish site ${site.slug}`}
                  >
                    Publish
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  )
}
