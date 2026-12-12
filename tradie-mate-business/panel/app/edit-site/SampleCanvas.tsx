'use client'

/** Labelled sample-only Puck canvas. Does not save or publish (ADR-0043). */
import '@measured/puck/puck.css'
import { Puck } from '@measured/puck'
import type { Data } from '@measured/puck'
import { useMemo, useState } from 'react'
import { createPuckConfig } from '../../components/site-editor/puck.config'
import { getPack, packPageToData, type PackPageKey } from '../../components/site-editor/packs'

export function SampleCanvas() {
  const pack = getPack('harbour')
  const [page] = useState<PackPageKey>('home')
  const config = useMemo(() => createPuckConfig(pack), [pack])
  const data = packPageToData(pack, page) as unknown as Data

  return (
    <div className="tm-editor overflow-hidden rounded-tm-os-card border border-dashed border-tm-hairline" aria-label="Sample design canvas">
      <Puck
        config={config}
        data={data}
        onChange={() => { /* sample only */ }}
        onPublish={() => { /* sample cannot publish */ }}
      />
    </div>
  )
}
