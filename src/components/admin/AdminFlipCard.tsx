import type { DragEvent, ReactNode } from 'react'

interface AdminFlipCardProps {
  flipped: boolean
  onToggleFlip: () => void
  front: ReactNode
  back: ReactNode
  footerLeft?: ReactNode
  onEdit: () => void
  onDelete: () => void
  disabled?: boolean
  heightClass?: string
  draggable?: boolean
  isDragging?: boolean
  onDragStart?: (e: DragEvent<HTMLDivElement>) => void
  onDragEnd?: () => void
  selectable?: boolean
  selected?: boolean
  onToggleSelect?: () => void
}

/**
 * 3D flip card for admin CMS content grids, matching student review flashcard animation
 * with a static bottom action bar for one-click Edit and Delete, plus drag-to-chapter
 * and multi-select support for moving cards between chapters.
 */
export function AdminFlipCard({
  flipped,
  onToggleFlip,
  front,
  back,
  footerLeft,
  onEdit,
  onDelete,
  disabled = false,
  heightClass = 'h-48',
  draggable = false,
  isDragging = false,
  onDragStart,
  onDragEnd,
  selectable = false,
  selected = false,
  onToggleSelect,
}: AdminFlipCardProps) {
  return (
    <div
      draggable={draggable && !disabled}
      onDragStart={draggable && !disabled ? onDragStart : undefined}
      onDragEnd={draggable && !disabled ? onDragEnd : undefined}
      className={`relative bg-panel rounded-2xl overflow-hidden shadow-xs transition-all flex flex-col ${
        selected
          ? 'border-2 border-accent ring-2 ring-accent/20'
          : 'border border-line hover:border-accent/40'
      } ${isDragging ? 'opacity-45 scale-[0.98]' : ''} ${
        draggable && !disabled ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {/* Multi-select checkbox badge */}
      {selectable && !disabled && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onToggleSelect?.()
          }}
          aria-label={selected ? 'Batal pilih kartu' : 'Pilih kartu'}
          className={`absolute top-2 right-2 z-20 w-5 h-5 rounded-md border flex items-center justify-center text-[11px] font-bold cursor-pointer transition-colors ${
            selected
              ? 'bg-accent border-accent text-white shadow-xs'
              : 'bg-panel/90 border-line text-transparent hover:border-accent'
          }`}
        >
          ✓
        </button>
      )}

      {/* Clickable 3D Flip Body */}
      <button
        type="button"
        onClick={() => {
          if (selectable && !disabled) {
            onToggleSelect?.()
          } else {
            onToggleFlip()
          }
        }}
        aria-pressed={selectable ? selected : flipped}
        className={`relative w-full ${heightClass} text-left cursor-pointer select-none bg-transparent border-0 p-0 flip-3d-scene-lg focus:outline-none`}
      >
        <div
          className={`relative w-full h-full transition-transform duration-500 flip-3d-inner ${
            flipped ? 'is-flipped' : ''
          }`}
        >
          {/* Front Face */}
          <div
            aria-hidden={flipped}
            className={`absolute inset-0 flip-3d-face p-3.5 flex flex-col justify-between bg-panel ${
              flipped ? 'flip-3d-face-hidden' : ''
            }`}
          >
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center overflow-hidden">
              {front}
            </div>
            <div className="flex items-center justify-between gap-1 text-[10px] text-muted/80 pt-1">
              {draggable && !disabled ? (
                <span className="inline-flex items-center gap-0.5 text-muted/65" title="Tarik kartu ini ke Bab tujuan">
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="9" cy="6" r="1.5" />
                    <circle cx="15" cy="6" r="1.5" />
                    <circle cx="9" cy="12" r="1.5" />
                    <circle cx="15" cy="12" r="1.5" />
                    <circle cx="9" cy="18" r="1.5" />
                    <circle cx="15" cy="18" r="1.5" />
                  </svg>
                  <span className="hidden sm:inline">Geser ke bab</span>
                </span>
              ) : (
                <span />
              )}
              <span className="flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>{selectable ? (selected ? 'Dipilih' : 'Pilih') : 'Klik balik'}</span>
              </span>
            </div>
          </div>

          {/* Back Face */}
          <div
            aria-hidden={!flipped}
            className={`absolute inset-0 flip-3d-face-back p-3.5 flex flex-col justify-between bg-bg/40 ${
              !flipped ? 'flip-3d-face-hidden' : ''
            }`}
          >
            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center text-center">
              {back}
            </div>
            <div className="flex items-center justify-end gap-1 text-[10px] text-muted/80 pt-1">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>Depan</span>
            </div>
          </div>
        </div>
      </button>

      {/* Static Footer Bar (does not flip) */}
      <div className="border-t border-line bg-bg/40 px-3 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex items-center gap-1 flex-wrap">{footerLeft}</div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={onEdit}
            className="btn btn-ghost btn-xs text-xs font-semibold text-ink hover:text-accent"
          >
            Edit
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onDelete}
            className="btn btn-ghost btn-xs text-xs font-semibold text-error"
          >
            Hapus
          </button>
        </div>
      </div>
    </div>
  )
}
