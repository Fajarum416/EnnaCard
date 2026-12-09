export interface RectLike {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface Point2D {
  x: number
  y: number
}

export interface DragGrabOffset {
  /** Selisih centerX kartu terhadap clientX jari/kursor saat mulai drag */
  dx: number
  /** Selisih centerY kartu terhadap clientY jari/kursor saat mulai drag */
  dy: number
  width: number
  height: number
}

export interface DropCandidate<K> {
  key: K
  rect: RectLike
}

type DragLikeEvent = MouseEvent | TouchEvent | PointerEvent | null | undefined

/**
 * Mengonversi event drag / PanInfo.point (pageX/pageY) menjadi koordinat viewport (clientX/clientY)
 * agar selalu sejajar dengan `element.getBoundingClientRect()` meskipun halaman di-scroll.
 */
export function resolveViewportPoint(
  event: DragLikeEvent,
  pagePoint: Point2D,
  scrollOffset?: Point2D,
): Point2D {
  if (event && 'clientX' in event && typeof event.clientX === 'number' && typeof event.clientY === 'number') {
    return { x: event.clientX, y: event.clientY }
  }

  if (event && 'changedTouches' in event) {
    const touch = event.changedTouches?.[0] ?? event.touches?.[0]
    if (touch && typeof touch.clientX === 'number' && typeof touch.clientY === 'number') {
      return { x: touch.clientX, y: touch.clientY }
    }
  }

  const sx = scrollOffset?.x ?? (typeof window !== 'undefined' ? window.scrollX : 0)
  const sy = scrollOffset?.y ?? (typeof window !== 'undefined' ? window.scrollY : 0)
  return {
    x: pagePoint.x - sx,
    y: pagePoint.y - sy,
  }
}

/**
 * Mencatat posisi relatif pegangan jari/kursor terhadap titik tengah elemen kartu saat `onDragStart`.
 */
export function captureDragGrabOffset(
  element: HTMLElement | null | undefined,
  event: DragLikeEvent,
  pagePoint: Point2D,
  scrollOffset?: Point2D,
): DragGrabOffset | null {
  if (!element) return null
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const pointer = resolveViewportPoint(event, pagePoint, scrollOffset)
  const centerX = rect.left + rect.width / 2
  const centerY = rect.top + rect.height / 2
  return {
    dx: centerX - pointer.x,
    dy: centerY - pointer.y,
    width: rect.width,
    height: rect.height,
  }
}

/**
 * Menghitung posisi bounding-box kartu di viewport berdasarkan posisi pointer saat ini dan `grabOffset`.
 */
export function projectDraggedRect(
  viewportPointer: Point2D,
  grab: DragGrabOffset | null | undefined,
): RectLike | null {
  if (!grab || grab.width <= 0 || grab.height <= 0) return null
  const centerX = viewportPointer.x + grab.dx
  const centerY = viewportPointer.y + grab.dy
  const halfW = grab.width / 2
  const halfH = grab.height / 2
  return {
    left: centerX - halfW,
    right: centerX + halfW,
    top: centerY - halfH,
    bottom: centerY + halfH,
    width: grab.width,
    height: grab.height,
  }
}

function isPointInRect(point: Point2D, rect: RectLike, padding: number): boolean {
  return (
    point.x >= rect.left - padding &&
    point.x <= rect.right + padding &&
    point.y >= rect.top - padding &&
    point.y <= rect.bottom + padding
  )
}

function getOverlapArea(a: RectLike, b: RectLike): number {
  const overlapW = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const overlapH = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  if (overlapW <= 0 || overlapH <= 0) return 0
  return overlapW * overlapH
}

function distanceSquared(a: Point2D, b: Point2D): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

/**
 * Menentukan kotak target terbaik tempat kartu dijatuhkan.
 * Memprioritaskan kotak dengan irisan visual (overlap) terbesar dengan kartu,
 * serta mendukung deteksi titik tengah kartu maupun titik pointer.
 */
export function findBestDropTarget<K>(
  candidates: DropCandidate<K>[],
  viewportPointer: Point2D,
  draggedRect?: RectLike | null,
  paddingPx: number = 10,
  minOverlapRatio: number = 0.28,
): K | null {
  if (candidates.length === 0) return null

  const cardCenter: Point2D | null =
    draggedRect && draggedRect.width > 0 && draggedRect.height > 0
      ? {
          x: draggedRect.left + draggedRect.width / 2,
          y: draggedRect.top + draggedRect.height / 2,
        }
      : null

  const aimPoint = cardCenter ?? viewportPointer
  const draggedArea = draggedRect ? draggedRect.width * draggedRect.height : 0

  let bestKey: K | null = null
  let bestOverlap = -1
  let bestDistSq = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    const { rect } = candidate
    const candidateArea = rect.width * rect.height
    if (candidateArea <= 0) continue

    const overlapArea = draggedRect ? getOverlapArea(draggedRect, rect) : 0
    const smallerArea = draggedArea > 0 ? Math.min(draggedArea, candidateArea) : candidateArea
    const overlapRatio = smallerArea > 0 ? overlapArea / smallerArea : 0

    const centerHit = cardCenter ? isPointInRect(cardCenter, rect, paddingPx) : false
    const pointerHit = isPointInRect(viewportPointer, rect, paddingPx)

    if (!centerHit && !pointerHit && overlapRatio < minOverlapRatio) {
      continue
    }

    const candidateCenter: Point2D = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    }
    const distSq = distanceSquared(aimPoint, candidateCenter)

    if (
      overlapArea > bestOverlap + 1 ||
      (Math.abs(overlapArea - bestOverlap) <= 1 && distSq < bestDistSq)
    ) {
      bestKey = candidate.key
      bestOverlap = overlapArea
      bestDistSq = distSq
    }
  }

  return bestKey
}