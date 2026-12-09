import { describe, expect, it } from 'vitest'
import {
  findBestDropTarget,
  projectDraggedRect,
  resolveViewportPoint,
  type DropCandidate,
  type RectLike,
} from './dragHitTest'

function makeRect(left: number, top: number, width: number, height: number): RectLike {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  }
}

describe('dragHitTest', () => {
  const targets: DropCandidate<string>[] = [
    { key: 'top-left', rect: makeRect(20, 120, 140, 140) },
    { key: 'top-right', rect: makeRect(172, 120, 140, 140) },
    { key: 'bottom-left', rect: makeRect(20, 272, 140, 140) },
    { key: 'bottom-right', rect: makeRect(172, 272, 140, 140) },
  ]

  it('mengoreksi info.point (pageX/pageY) dengan scrollY saat halaman tergulir ke bawah', () => {
    // Kotak bottom-left berada di viewport Y: 272..412 (tengah = 342).
    // Saat window.scrollY = 180, info.point.y dari motion bernilai 342 + 180 = 522.
    const viewportPoint = resolveViewportPoint(
      undefined,
      { x: 90, y: 522 },
      { x: 0, y: 180 },
    )
    expect(viewportPoint).toEqual({ x: 90, y: 342 })

    const hit = findBestDropTarget(targets, viewportPoint)
    expect(hit).toBe('bottom-left')
  })

  it('memakai clientX/clientY asli dari PointerEvent/MouseEvent bila tersedia', () => {
    const fakePointerEvent = { clientX: 240, clientY: 190 } as PointerEvent
    const viewportPoint = resolveViewportPoint(
      fakePointerEvent,
      { x: 240, y: 490 },
      { x: 0, y: 300 },
    )
    expect(viewportPoint).toEqual({ x: 240, y: 190 })
    expect(findBestDropTarget(targets, viewportPoint)).toBe('top-right')
  })

  it('tetap masuk ke kotak target saat jempol memegang tepi bawah kartu tapi badan kartu sudah masuk kotak', () => {
    // Kartu tinggi 56px dipegang di tepi bawah (center kartu 24px di atas jempol -> dy = -24).
    // Jempol masih di Y = 430 (18px di bawah batas bawah kotak bottom-left = 412),
    // namun kartu membentang di Y = 378..434 (irisan 34px / 56px = ~60% di dalam kotak bottom-left).
    const pointer = { x: 90, y: 430 }
    const draggedRect = projectDraggedRect(pointer, {
      dx: 0,
      dy: -24,
      width: 140,
      height: 56,
    })

    const hit = findBestDropTarget(targets, pointer, draggedRect)
    expect(hit).toBe('bottom-left')
  })

  it('memilih kotak dengan luas overlap terbesar saat kartu menyentuh dua kotak bersebelahan', () => {
    // Kartu berada sebagian besar di atas top-right (X: 150..290 -> 10px di top-left, 118px di top-right)
    const draggedRect = makeRect(150, 160, 140, 60)
    const pointer = { x: 155, y: 190 }

    const hit = findBestDropTarget(targets, pointer, draggedRect)
    expect(hit).toBe('top-right')
  })

  it('mengembalikan null jika kartu dilepas di area kosong atau hanya menyerempet tipis sudut kotak', () => {
    // Hanya menyerempet 8x8 px (< 28% luas kartu 140x56) dan pointer di luar padding
    const draggedRect = makeRect(152, 404, 140, 56)
    const pointer = { x: 222, y: 445 }

    // Terhadap kotak bottom-left (20..160, 272..412) hanya overlap 8x8 = 64 px2; terhadap bottom-right overlap 120x8 = 960 px2 (12.2% < 28%)
    const hit = findBestDropTarget(targets, pointer, draggedRect)
    expect(hit).toBeNull()
  })
})