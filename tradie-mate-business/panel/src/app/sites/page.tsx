'use client'

import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createSite } from '../../lib/api'
import type { SiteSummary } from '../../lib/api/sites'
import { useSites, useSiteVersions, usePublishSite } from '../../lib/queries/sites'
import { scopedKey } from '../../lib/queries/keys'
import { usePanelSession } from '../panel-session'
import { ConfirmDialog } from '../../components/confirm'
import { EmptyState, ErrorState, LoadingState } from '../../components/states'
import { formatDateTime } from '../../lib/format'

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  draft: { text: 'Draft', cls: 'panel-badge-draft' },
  live: { text: 'Live', cls: 'panel-badge-live' },
  suspended: { text: 'Suspended', cls: 'panel-badge-failed' },
  archived: { text: 'Archived', cls: 'panel-badge-draft' },
}

const BUILD_LABEL: Record<string, { text: string; cls: string }> = {
  queued: { text: 'Queued', cls: 'panel-badge-queued' },
  building: { text: 'Building', cls: 'panel-badge-building' },
  succeeded: { text: 'Succeeded', cls: 'panel-badge-live' },
  failed: { text: 'Failed', cls: 'panel-badge-failed' },
}

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_LABEL[status] ?? { text: status, cls: 'panel-badge-draft' }
  return <span className={`panel-badge ${s.cls}`}>{s.text}</span>
}

/** Latest build status for one site; polls while a build runs. */
function SiteBuildCell({ siteId }: { siteId: string }) {
  const versions = useSiteVersions(siteId)
  if (versions.isLoading) return <span className="panel-badge panel-badge-queued">Checking…</span>
  const latest = versions.data?.items?.[0]
  if (!latest) return <span className="text-tm-muted">Not published</span>
  const b = BUILD_LABEL[latest.status] ?? { text: latest.status, cls: 'panel-badge-draft' }
  return (
    <span className={`panel-badge ${b.cls}`} title={latest.buildError ?? undefined}>
      {b.text}
    </span>
  )
}

export default function SitesPage() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  const sites = useSites()
  const publish = usePublishSite()
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const intentKey = useRef<string>('')

  const create = useMutation({
    mutationFn: () => createSite({ slug: `site-${Date.now()}`, templateId: 'clean' }, profileId),
    onSuccess: () => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') }),
  })

  const confirmSite = sites.data?.sites.find((s: SiteSummary) => s.id === confirmId)

  function openConfirm(id: string) {
    intentKey.current = crypto.randomUUID()
    setConfirmId(id)
  }

  return (
    <main className="panel-main">
      <h1 className="panel-h1">Your sites</h1>
      <p className="panel-sub">One site per business. Create it, then publish when it is ready.</p>

      <div className="panel-bar">
        <div aria-live="polite">
          {publish.isPending && <span>Publishing…</span>}
          {publish.isSuccess && <span>Site build queued.</span>}
          {create.isPending && <span>Creating…</span>}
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

      {sites.isLoading && <LoadingState label="Loading your sites" rows={3} />}
      {(sites.error || create.error) && (
        <ErrorState message={(sites.error || create.error)?.message ?? 'Couldn’t load sites.'} onRetry={() => sites.refetch()} />
      )}
      {publish.error && <ErrorState message={publish.error.message} />}

      {sites.data && sites.data.sites.length === 0 && !sites.isLoading && (
        <EmptyState title="No sites yet" message="Create one to get started." />
      )}

      {sites.data && sites.data.sites.length > 0 && (
        <div className="overflow-x-auto">
          <table className="panel-table min-w-[540px]">
            <caption>Sites for your business and their build status</caption>
            <thead>
              <tr>
                <th scope="col">Address</th>
                <th scope="col">Template</th>
                <th scope="col">Status</th>
                <th scope="col">Latest build</th>
                <th scope="col">Updated</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {sites.data.sites.map((site: SiteSummary) => (
                <tr key={site.id}>
                  <td>{site.slug}</td>
                  <td>{site.templateId}</td>
                  <td><StatusBadge status={site.status} /></td>
                  <td><SiteBuildCell siteId={site.id} /></td>
                  <td>{formatDateTime(site.updatedAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="panel-btn panel-btn-secondary"
                      onClick={() => openConfirm(site.id)}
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
        </div>
      )}

      <ConfirmDialog
        open={!!confirmId}
        title="Publish this site?"
        confirmLabel="Publish"
        pending={publish.isPending}
        onCancel={() => setConfirmId(null)}
        onConfirm={() => {
          if (!confirmId) return
          publish.mutate({
            id: confirmId,
            idempotencyKey: intentKey.current,
            draftRevision: confirmSite?.draftRevision ?? 0,
          }, {
            onSuccess: () => setConfirmId(null),
          })
        }}
      >
        Publishing makes <strong>{confirmSite?.slug}</strong> live at its public address and replaces the
        current live version. Visitors will see the new draft.
      </ConfirmDialog>
    </main>
  )
}