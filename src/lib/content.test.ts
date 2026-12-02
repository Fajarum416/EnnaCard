import { describe, it, expect } from 'vitest'
import { useContentStore } from '../store/useContentStore'

describe('CMS Content Store', () => {
  it('initializes useContentStore with built-in fallback chapters', () => {
    const store = useContentStore.getState()
    expect(store.getVocabByLevel('n5').length).toBeGreaterThan(0)
    expect(store.getVocabByLevel('n4').length).toBeGreaterThan(0)
    expect(store.getKanjiByLevel('n5').length).toBeGreaterThan(0)
    expect(store.getKanjiByLevel('n4').length).toBeGreaterThan(0)
    expect(store.getKanjiByLevel('jft').length).toBeGreaterThan(0)
  })
})
