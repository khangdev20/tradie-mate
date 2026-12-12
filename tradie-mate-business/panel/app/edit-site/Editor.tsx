'use client'

/**
 * ADR-0043 option A: v2 site-details editor. What you edit is what publishes.
 * The Puck block canvas stays a labelled sample and cannot publish.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
// useMemo kept for previewDoc
import { Button, ButtonLink, DashboardPage } from '@tradiemate/ui'
import { meResponseSchema, siteSlugSchema } from '@tradiemate/contracts/panel'
import { parseSiteDocument, type SiteDocument } from '@tradiemate/site-schema'
import { renderSite } from '@tradiemate/site-sections'
import { ConfirmDialog } from '../../components/confirm'
import { EmptyState, ErrorState, LoadingState, PlanMissingState, SampleDataTag } from '../../components/states'
import { PanelApiError, request } from '../../lib/api'
import { brandFailsButtonContrast } from '../../lib/contrast'
import { useTemplates } from '../../lib/queries/website'
import {
  useCreateSite,
  usePublishSite,
  useRollbackSite,
  useSaveDraft,
  useSite,
  useSites,
  useSiteVersions,
  useSwitchTemplate,
} from '../../lib/queries/sites'
import { usePanelSession } from '../panel-session'
import { SampleCanvas } from './SampleCanvas'

type FormState = {
  headline: string
  subline: string
  showCallButton: boolean
  brandColor: string
  buttonShape: 'square' | 'rounded' | 'pill'
  templateId: string
}

type SaveStatus = 'clean' | 'unsaved' | 'saving' | 'saved' | 'failed' | 'conflict'

function documentToForm(doc: SiteDocument): FormState {
  return {
    headline: doc.content.hero?.headline ?? '',
    subline: doc.content.hero?.subline ?? '',
    showCallButton: doc.content.hero?.showCallButton ?? true,
    brandColor: doc.themeOverrides.brandColor ?? '#1f6feb',
    buttonShape: doc.themeOverrides.buttonShape ?? 'rounded',
    templateId: doc.templateId,
  }
}

function applyForm(doc: SiteDocument, form: FormState): SiteDocument {
  return parseSiteDocument({
    ...doc,
    templateId: form.templateId,
    themeOverrides: {
      ...doc.themeOverrides,
      brandColor: form.brandColor,
      buttonShape: form.buttonShape,
    },
    content: {
      ...doc.content,
      hero: {
        headline: form.headline,
        ...(form.subline.trim() ? { subline: form.subline.trim() } : {}),
        showCallButton: form.showCallButton,
      },
    },
  })
}

export function Editor() {
  const { orgName } = usePanelSession()
  const sites = useSites()
  const templates = useTemplates()
  const [me, setMe] = useState<{ plan: { website: boolean } } | null>(null)
  const [meError, setMeError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    request('/v1/me', undefined, { schema: meResponseSchema })
      .then((data) => { if (!cancelled) { setMe(data); setMeError(null) } })
      .catch((err: unknown) => {
        if (!cancelled) setMeError(err instanceof Error ? err.message : 'Couldn’t load your plan')
      })
    return () => { cancelled = true }
  }, [])

  const siteId = sites.data?.sites[0]?.id
  const siteQuery = useSite(siteId)
  const versions = useSiteVersions(siteId)
  const saveDraft = useSaveDraft()
  const createSite = useCreateSite()
  const switchTemplate = useSwitchTemplate()
  const publish = usePublishSite()
  const rollback = useRollbackSite()

  const [revision, setRevision] = useState(0)
  const [baseDoc, setBaseDoc] = useState<SiteDocument | null>(null)
  const [form, setForm] = useState<FormState | null>(null)
  const [status, setStatus] = useState<SaveStatus>('clean')
  const [conflictRevision, setConflictRevision] = useState<number | null>(null)
  const [publishOpen, setPublishOpen] = useState(false)
  const [reloadOpen, setReloadOpen] = useState(false)
  const [restoreId, setRestoreId] = useState<{ id: string; number: number } | null>(null)
  const [setupSlug, setSetupSlug] = useState('')
  const [setupTemplate, setSetupTemplate] = useState('clean')
  const [canvasOpen, setCanvasOpen] = useState(false)
  const intentKey = useRef('')
  const restoreKey = useRef('')
  const saveQueued = useRef(false)
  const savingRef = useRef(false)
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const formRef = useRef(form)
  const revisionRef = useRef(revision)
  const baseRef = useRef(baseDoc)
  const statusRef = useRef(status)
  const runSaveRef = useRef<() => Promise<void>>(async () => {})
  const hydratedSiteId = useRef<string | null>(null)

  useEffect(() => { formRef.current = form }, [form])
  useEffect(() => { revisionRef.current = revision }, [revision])
  useEffect(() => { baseRef.current = baseDoc }, [baseDoc])
  useEffect(() => { statusRef.current = status }, [status])

  // Hydrate once per site id (or after explicit "Load the latest draft"). Do not
  // clobber local edits when save invalidates the query.
  useEffect(() => {
    if (!siteId) {
      hydratedSiteId.current = null
      return
    }
    if (!siteQuery.data?.draft) return
    if (hydratedSiteId.current === siteId && form !== null) return
    try {
      const doc = parseSiteDocument(siteQuery.data.draft)
      setBaseDoc(doc)
      setForm(documentToForm(doc))
      setRevision(siteQuery.data.draftRevision)
      setStatus('clean')
      setConflictRevision(null)
      hydratedSiteId.current = siteId
    } catch {
      setMeError('The saved draft could not be read.')
    }
  }, [siteId, siteQuery.data, form])

  const previewDoc = useMemo(() => {
    if (!baseDoc || !form) return null
    try { return applyForm(baseDoc, form) } catch { return baseDoc }
  }, [baseDoc, form])

  const contrastWarn = form ? brandFailsButtonContrast(form.brandColor) : false
  const templateOwned = templates.data?.templates.find((t) => t.id === form?.templateId)?.owned
    ?? form?.templateId === 'clean'
  const latestBuild = versions.data?.items?.[0]
  const publishing = latestBuild?.status === 'queued' || latestBuild?.status === 'building'

  const runSave = useCallback(async () => {
    if (!siteId || !baseRef.current || !formRef.current) return
    if (statusRef.current === 'conflict') return
    if (savingRef.current) {
      saveQueued.current = true
      return
    }
    let doc: SiteDocument
    try {
      doc = applyForm(baseRef.current, formRef.current)
    } catch {
      setStatus('failed')
      return
    }
    savingRef.current = true
    setStatus('saving')
    let conflicted = false
    try {
      const result = await saveDraft.mutateAsync({
        id: siteId, draft: doc, revision: revisionRef.current,
      })
      setBaseDoc(doc)
      setRevision(result.draftRevision)
      setStatus('saved')
    } catch (err) {
      if (err instanceof PanelApiError && err.status === 409) {
        const details = err.details as { draftRevision?: number } | undefined
        setConflictRevision(typeof details?.draftRevision === 'number' ? details.draftRevision : null)
        setStatus('conflict')
        conflicted = true
        saveQueued.current = false
      } else {
        setStatus('failed')
        saveQueued.current = false
      }
    } finally {
      savingRef.current = false
      if (saveQueued.current && !conflicted) {
        saveQueued.current = false
        void runSaveRef.current()
      }
    }
  }, [saveDraft, siteId])

  useEffect(() => { runSaveRef.current = runSave }, [runSave])

  const markUnsaved = useCallback((patch: Partial<FormState>) => {
    setForm((current) => (current ? { ...current, ...patch } : current))
    setStatus((s) => (s === 'conflict' ? s : 'unsaved'))
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    autosaveTimer.current = setTimeout(() => { void runSaveRef.current() }, 2000)
  }, [])

  useEffect(() => () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current) }, [])

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (statusRef.current === 'unsaved' || statusRef.current === 'saving' || statusRef.current === 'failed') {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    const parsed = siteSlugSchema.safeParse(setupSlug.trim())
    if (!parsed.success) return
    hydratedSiteId.current = null
    setForm(null)
    await createSite.mutateAsync({ slug: parsed.data, templateId: setupTemplate })
  }

  async function loadLatestDraft() {
    setReloadOpen(false)
    const result = await siteQuery.refetch()
    const data = result.data
    if (!data?.draft || !siteId) return
    try {
      const doc = parseSiteDocument(data.draft)
      setBaseDoc(doc)
      setForm(documentToForm(doc))
      setRevision(data.draftRevision)
      setStatus('clean')
      setConflictRevision(null)
      hydratedSiteId.current = siteId
    } catch {
      setMeError('The saved draft could not be read.')
    }
  }

  async function onTemplateChange(templateId: string) {
    if (!siteId || !form) return
    markUnsaved({ templateId })
    try {
      const result = await switchTemplate.mutateAsync({
        id: siteId, templateId, revision: revisionRef.current,
      })
      setRevision(result.draftRevision)
    } catch (err) {
      if (err instanceof PanelApiError && err.status === 409) {
        const details = err.details as { draftRevision?: number } | undefined
        setConflictRevision(typeof details?.draftRevision === 'number' ? details.draftRevision : null)
        setStatus('conflict')
      }
    }
  }

  function openPublish() {
    intentKey.current = crypto.randomUUID()
    setPublishOpen(true)
  }

  function openRestore(id: string, number: number) {
    restoreKey.current = crypto.randomUUID()
    setRestoreId({ id, number })
  }

  const statusLabel = {
    clean: 'All changes saved',
    unsaved: 'Unsaved changes',
    saving: 'Saving…',
    saved: 'Saved',
    failed: 'Save failed',
    conflict: 'This draft was changed somewhere else',
  }[status]

  if (sites.isLoading || (!me && !meError) || (siteId && siteQuery.isLoading)) {
    return (
      <DashboardPage title="Edit your site">
        <LoadingState label="Loading your website editor" rows={6} />
      </DashboardPage>
    )
  }

  if (meError || sites.error) {
    return (
      <DashboardPage title="Edit your site">
        <ErrorState message={meError ?? sites.error?.message ?? 'Couldn’t load the editor.'} onRetry={() => { sites.refetch(); setMeError(null) }} />
      </DashboardPage>
    )
  }

  if (me && !me.plan.website) {
    return (
      <DashboardPage title="Edit your site">
        <PlanMissingState plan="website" message="Add the website plan to edit and publish your site." />
      </DashboardPage>
    )
  }

  if (!siteId) {
    return (
      <DashboardPage title="Edit your site" lead="Set up your website address and a starting template.">
        <EmptyState
          title="Set up your website"
          message="Choose a short address and a free template. You can change the look after."
          action={
            <form className="mt-4 flex max-w-md flex-col gap-3" onSubmit={onCreate}>
              <label className="text-[13px] font-medium" htmlFor="setup-slug">
                Website address
                <span id="setup-slug-hint" className="mt-1 block font-normal text-tm-muted">
                  Letters, numbers and hyphens. This becomes your public address.
                </span>
              </label>
              <input
                id="setup-slug"
                className="panel-input min-h-11"
                value={setupSlug}
                onChange={(e) => setSetupSlug(e.target.value.toLowerCase())}
                aria-describedby="setup-slug-hint"
                required
                pattern="[a-z0-9][a-z0-9-]{1,61}[a-z0-9]"
              />
              <label className="text-[13px] font-medium" htmlFor="setup-template">Template</label>
              <select
                id="setup-template"
                className="panel-input min-h-11"
                value={setupTemplate}
                onChange={(e) => setSetupTemplate(e.target.value)}
              >
                {(templates.data?.templates ?? [{ id: 'clean', name: 'Clean' }]).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <Button type="submit" disabled={createSite.isPending} className="min-h-11!">
                {createSite.isPending ? 'Creating…' : 'Create website'}
              </Button>
              {createSite.error ? <p role="alert" className="text-[13px] text-tm-danger-text">{createSite.error.message}</p> : null}
            </form>
          }
        />
      </DashboardPage>
    )
  }

  if (!form || !previewDoc) {
    return (
      <DashboardPage title="Edit your site">
        <ErrorState message="The draft could not be opened." onRetry={() => siteQuery.refetch()} />
      </DashboardPage>
    )
  }

  const radius = form.buttonShape === 'pill' ? '999px' : form.buttonShape === 'square' ? '4px' : '12px'

  return (
    <DashboardPage
      title="Edit your site"
      lead={`${sites.data?.sites[0]?.slug ?? 'Your site'} · ${orgName ?? 'Your business'}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span aria-live="polite" className="text-[13px] text-tm-muted">{statusLabel}</span>
          <Button type="button" variant="secondary" className="min-h-11!" disabled={status === 'saving' || status === 'conflict'} onClick={() => void runSave()}>
            Save
          </Button>
          <Button type="button" className="min-h-11!" disabled={status === 'conflict' || status === 'unsaved' || status === 'saving'} onClick={openPublish}>
            Publish
          </Button>
        </div>
      }
    >
      {status === 'conflict' ? (
        <div role="alert" className="mb-4 rounded-tm-os-card border border-tm-danger-text/40 bg-tm-danger-tint px-4 py-3 text-[13px]">
          <p className="m-0 font-medium">This draft was changed somewhere else{conflictRevision != null ? ` (revision ${conflictRevision})` : ''}.</p>
          <p className="mt-1 m-0">Your text is still here. Load the latest draft to continue — that discards these local changes.</p>
          <Button type="button" size="sm" variant="secondary" className="mt-3 min-h-11!" onClick={() => setReloadOpen(true)}>
            Load the latest draft
          </Button>
        </div>
      ) : null}

      {status === 'failed' ? (
        <ErrorState message="Couldn’t save. Your text is still here." onRetry={() => void runSave()} />
      ) : null}

      {!templateOwned ? (
        <p role="status" className="mb-4 text-[13px] text-tm-warn-text">
          You can keep editing. Publishing needs this template to be bought first.
        </p>
      ) : null}

      {latestBuild?.status === 'failed' ? (
        <div role="alert" className="mb-4 rounded-tm-os-card border border-tm-danger-text/40 bg-tm-danger-tint px-4 py-3 text-[13px]">
          The site could not be built. Your previous version is still live.
        </div>
      ) : null}

      {publishing ? (
        <p role="status" aria-live="polite" className="mb-4 text-[13px] text-tm-muted">
          {latestBuild?.status === 'queued' ? 'Publish queued…' : 'Building your site…'}
        </p>
      ) : null}

      {latestBuild?.status === 'succeeded' ? (
        <p role="status" className="mb-4 text-[13px] text-tm-cta">Live · version {latestBuild.number}</p>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void runSave() }}>
          <h2 className="text-[15px] font-semibold">Site details</h2>

          <label className="text-[13px] font-medium" htmlFor="hero-headline">
            Hero headline
            <span id="hero-headline-hint" className="mt-1 block font-normal text-tm-muted">Shown large at the top of your home page.</span>
          </label>
          <input
            id="hero-headline"
            className="panel-input min-h-11"
            value={form.headline}
            onChange={(e) => markUnsaved({ headline: e.target.value })}
            aria-describedby="hero-headline-hint"
            disabled={status === 'conflict'}
          />

          <label className="text-[13px] font-medium" htmlFor="hero-subline">
            Subline
            <span id="hero-subline-hint" className="mt-1 block font-normal text-tm-muted">Optional supporting sentence under the headline.</span>
          </label>
          <input
            id="hero-subline"
            className="panel-input min-h-11"
            value={form.subline}
            onChange={(e) => markUnsaved({ subline: e.target.value })}
            aria-describedby="hero-subline-hint"
            disabled={status === 'conflict'}
          />

          <label className="flex min-h-11 items-center gap-2 text-[13px] font-medium">
            <input
              type="checkbox"
              checked={form.showCallButton}
              onChange={(e) => markUnsaved({ showCallButton: e.target.checked })}
              disabled={status === 'conflict'}
            />
            Show call button
          </label>

          <label className="text-[13px] font-medium" htmlFor="brand-color">
            Brand colour
            <span id="brand-color-hint" className="mt-1 block font-normal text-tm-muted">Used on buttons. Needs enough contrast with white text.</span>
          </label>
          <input
            id="brand-color"
            type="color"
            className="h-11 w-20 cursor-pointer rounded-lg border border-tm-hairline bg-tm-surface p-1"
            value={form.brandColor}
            onChange={(e) => markUnsaved({ brandColor: e.target.value })}
            aria-describedby="brand-color-hint brand-contrast-warn"
            disabled={status === 'conflict'}
          />
          {contrastWarn ? (
            <p id="brand-contrast-warn" className="text-[13px] text-tm-warn-text">
              This colour may be hard to read on white button text (needs 4.5:1 contrast).
            </p>
          ) : <span id="brand-contrast-warn" className="sr-only">Contrast looks ok.</span>}

          <fieldset className="border-0 p-0">
            <legend className="text-[13px] font-medium">Button shape</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(['square', 'rounded', 'pill'] as const).map((shape) => (
                <label key={shape} className="flex min-h-11 items-center gap-2 rounded-lg border border-tm-hairline px-3 text-[13px]">
                  <input
                    type="radio"
                    name="button-shape"
                    checked={form.buttonShape === shape}
                    onChange={() => markUnsaved({ buttonShape: shape })}
                    disabled={status === 'conflict'}
                  />
                  {shape}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="text-[13px] font-medium" htmlFor="template-id">Template</label>
          <select
            id="template-id"
            className="panel-input min-h-11"
            value={form.templateId}
            onChange={(e) => void onTemplateChange(e.target.value)}
            disabled={status === 'conflict'}
          >
            {(templates.data?.templates ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}{t.owned ? '' : ' (buy to publish)'}
              </option>
            ))}
          </select>
        </form>

        <section aria-label="Hero preview" className="rounded-tm-os-card border border-tm-hairline bg-tm-surface p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="m-0 text-[15px] font-semibold">Preview</h2>
            <SampleDataTag />
          </div>
          <div
            className="overflow-hidden rounded-xl border border-tm-hairline"
            style={{
              // Match published hero chrome (business/sites inline styles).
              ['--brand' as string]: form.brandColor,
              ['--accent' as string]: form.brandColor,
            }}
          >
            <style>{`
              .tm-editor-preview .tm-hero { border-top: 4px solid var(--accent); padding: 48px 20px; text-align: center; }
              .tm-editor-preview .tm-hero__title { font-size: 28px; margin: 0 0 12px; }
              .tm-editor-preview .tm-hero__subline { color: #605e58; margin: 0 0 20px; }
              .tm-editor-preview .tm-hero__call { display: inline-flex; min-height: 44px; align-items: center; padding: 12px 20px; border-radius: ${radius}; background: var(--brand); color: #fff; text-decoration: none; }
            `}</style>
            <div className="tm-editor-preview">
              {renderSite(previewDoc, {
                coreData: { name: orgName ?? undefined, phone: null },
                headingLevel: 2,
              })}
            </div>
          </div>
          <p className="mt-2 text-[12px] text-tm-muted">Same hero component the published site uses.</p>
        </section>
      </div>

      <section className="mt-10" aria-labelledby="versions-heading">
        <h2 id="versions-heading" className="text-[15px] font-semibold">Versions</h2>
        {versions.isLoading ? <LoadingState label="Loading versions" rows={3} /> : null}
        {versions.data && versions.data.items.length === 0 ? (
          <p className="text-[13px] text-tm-muted">No published versions yet.</p>
        ) : null}
        {versions.data && versions.data.items.length > 0 ? (
          <div className="mt-3 overflow-x-auto">
            <table className="panel-table min-w-[480px]">
              <caption className="sr-only">Published and queued versions</caption>
              <thead>
                <tr>
                  <th scope="col">Version</th>
                  <th scope="col">Status</th>
                  <th scope="col">Queued</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {versions.data.items.map((v) => (
                  <tr key={v.id}>
                    <td>{v.number}</td>
                    <td>{v.status}</td>
                    <td>{new Date(v.createdAt).toLocaleString()}</td>
                    <td>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="min-h-11!"
                        disabled={v.status !== 'succeeded' || rollback.isPending}
                        onClick={() => openRestore(v.id, v.number)}
                      >
                        {`Restore version ${v.number}`}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="mt-10" aria-labelledby="sample-canvas-heading">
        <h2 id="sample-canvas-heading" className="text-[15px] font-semibold">Design preview (Sample data)</h2>
        <p className="text-[13px] text-tm-muted">
          Multi-page block layouts are a labelled sample. They are not saved or published from this editor.
        </p>
        <Button type="button" variant="secondary" size="sm" className="mt-2 min-h-11!" onClick={() => setCanvasOpen((o) => !o)}>
          {canvasOpen ? 'Hide design preview' : 'Show design preview'}
        </Button>
        {canvasOpen ? (
          <div className="mt-4">
            <SampleDataTag />
            <SampleCanvas />
          </div>
        ) : null}
      </section>

      <p className="mt-8">
        <ButtonLink href="/sites" variant="secondary" size="sm">Back to sites</ButtonLink>
      </p>

      <ConfirmDialog
        open={publishOpen}
        title="Publish this website?"
        confirmLabel="Publish"
        pending={publish.isPending}
        onCancel={() => setPublishOpen(false)}
        onConfirm={() => {
          if (!siteId) return
          publish.mutate(
            { id: siteId, idempotencyKey: intentKey.current, draftRevision: revision },
            {
              onSuccess: () => setPublishOpen(false),
              onError: (err) => {
                if (err instanceof PanelApiError && err.code === 'TEMPLATE_REQUIRED') setPublishOpen(false)
              },
            },
          )
        }}
      >
        Publishing updates the live site at <strong>{sites.data?.sites[0]?.slug}</strong>. Visitors will see this draft.
        {publish.error ? <p role="alert" className="mt-2 text-tm-danger-text">{publish.error.message}</p> : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={reloadOpen}
        title="Load the latest draft?"
        confirmLabel="Load latest draft"
        onCancel={() => setReloadOpen(false)}
        onConfirm={() => { void loadLatestDraft() }}
      >
        This discards the text you have typed in this tab and loads what is saved on the server.
      </ConfirmDialog>

      <ConfirmDialog
        open={!!restoreId}
        title={restoreId ? `Restore version ${restoreId.number}?` : 'Restore version'}
        confirmLabel={restoreId ? `Restore version ${restoreId.number}` : 'Restore'}
        pending={rollback.isPending}
        onCancel={() => setRestoreId(null)}
        onConfirm={() => {
          if (!siteId || !restoreId) return
          rollback.mutate(
            { id: siteId, versionId: restoreId.id, idempotencyKey: restoreKey.current },
            { onSuccess: () => setRestoreId(null) },
          )
        }}
      >
        This queues a new publish from version {restoreId?.number}. Your current draft text stays as it is.
      </ConfirmDialog>
    </DashboardPage>
  )
}
