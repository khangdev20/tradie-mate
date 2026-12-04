import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { QuoteScreen } from '../../src/screens/invoices/QuoteScreen'
import { TaxReportScreen } from '../../src/screens/expenses/TaxReportScreen'

const navigation = { goBack: jest.fn(), navigate: jest.fn() }

function treeText(node: ReactTestRenderer.ReactTestInstance): string {
  const parts: string[] = []
  const walk = (n: ReactTestRenderer.ReactTestInstance | string) => {
    if (typeof n === 'string') {
      parts.push(n)
      return
    }
    if (n.children) n.children.forEach((c) => walk(c as ReactTestRenderer.ReactTestInstance))
  }
  walk(node)
  return parts.join(' ')
}

describe('ADR-0047 Slice 1 trust screens', () => {
  it('QuoteScreen shows coming soon without send/save success', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <QuoteScreen navigation={navigation as any} route={{ key: 'q', name: 'Quote' } as any} />
        </ThemeProvider>,
      )
    })
    const text = treeText(renderer!.root)
    expect(text).toMatch(/Quotes are coming soon/i)
    expect(text).not.toMatch(/Quote sent/i)
    expect(text).not.toMatch(/Draft saved/i)
  })

  it('TaxReportScreen is unavailable without invented amounts or Xero', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <TaxReportScreen navigation={navigation as any} route={{ key: 't', name: 'TaxReport' } as any} />
        </ThemeProvider>,
      )
    })
    const text = treeText(renderer!.root)
    expect(text).toMatch(/Tax report is not available yet/i)
    expect(text).not.toMatch(/\$3,359/)
    expect(text).not.toMatch(/Xero/i)
    expect(text).not.toMatch(/Send to Xero/i)
  })
})
