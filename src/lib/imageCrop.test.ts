import { describe, expect, it } from 'vitest'
import { detectAnimatedBytes } from './imageCrop'

function asciiBytes(str: string): number[] {
  return Array.from(str).map((ch) => ch.charCodeAt(0))
}

describe('imageCrop animated/vector detection', () => {
  it('mendeteksi GIF dan SVG', () => {
    const gifHeader = new Uint8Array(asciiBytes('GIF89a\x01\x00\x01\x00'))
    expect(detectAnimatedBytes(gifHeader, 'image/gif')).toEqual({
      isAnimated: true,
      isSvg: false,
    })

    const svgBytes = new Uint8Array(asciiBytes('<svg></svg>'))
    expect(detectAnimatedBytes(svgBytes, 'image/svg+xml')).toEqual({
      isAnimated: false,
      isSvg: true,
    })
  })

  it('membedakan PNG statis vs APNG (chunk acTL)', () => {
    const staticPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...asciiBytes('IHDR')])
    expect(detectAnimatedBytes(staticPng, 'image/png')).toEqual({
      isAnimated: false,
      isSvg: false,
    })

    const apng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...asciiBytes('IHDR....acTL')])
    expect(detectAnimatedBytes(apng, 'image/png')).toEqual({
      isAnimated: true,
      isSvg: false,
    })
  })

  it('membedakan WebP statis vs Animated WebP (VP8X flag / ANIM chunk)', () => {
    const staticWebp = new Uint8Array([
      ...asciiBytes('RIFF'),
      0x20, 0x00, 0x00, 0x00,
      ...asciiBytes('WEBP'),
      ...asciiBytes('VP8 '),
      0x00, 0x00, 0x00, 0x00,
    ])
    expect(detectAnimatedBytes(staticWebp, 'image/webp')).toEqual({
      isAnimated: false,
      isSvg: false,
    })

    const animatedWebp = new Uint8Array([
      ...asciiBytes('RIFF'),
      0x20, 0x00, 0x00, 0x00,
      ...asciiBytes('WEBP'),
      ...asciiBytes('VP8X'),
      0x0a, 0x00, 0x00, 0x00,
      0x02, // animation bit
    ])
    expect(detectAnimatedBytes(animatedWebp, 'image/webp')).toEqual({
      isAnimated: true,
      isSvg: false,
    })
  })
})
