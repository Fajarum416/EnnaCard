import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('CSS 3D flip & iOS Safari legacy fallbacks', () => {
  const cssPath = resolve(__dirname, '../styles/index.css')
  const css = readFileSync(cssPath, 'utf-8')

  it('menyertakan prefix -webkit-backface-visibility dan -webkit-transform-style untuk iOS Safari', () => {
    expect(css).toContain('-webkit-backface-visibility: hidden')
    expect(css).toContain('-webkit-transform-style: preserve-3d')
    expect(css).toContain('.flip-3d-face-hidden')
    expect(css).toContain('visibility: hidden')
  })

  it('menyertakan fallback @supports untuk browser tanpa dukungan color-mix()', () => {
    expect(css).toContain('@supports not (background-color: color-mix(in oklab, red, blue))')
    expect(css).toContain('.badge-soft')
    expect(css).toContain('.bg-error\\/10')
    expect(css).toContain('.bg-warning\\/10')
    expect(css).toContain('.bg-success\\/10')
    expect(css).toContain('.bg-accent\\/10')
  })
})