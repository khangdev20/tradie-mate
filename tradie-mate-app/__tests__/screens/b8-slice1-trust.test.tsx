import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { QuoteScreen } from '../../src/screens/invoices/QuoteScreen'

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
})
