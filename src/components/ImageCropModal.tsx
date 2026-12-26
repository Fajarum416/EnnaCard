import { useCallback, useEffect, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import 'react-easy-crop/react-easy-crop.css'
import {
  cropImageToWebp,
  fileToDataUrl,
  inspectImageFile,
  type CroppedImageResult,
} from '../lib/imageCrop'

interface ImageCropModalProps {
  file: File | null
  title?: string
  cropShape?: 'round' | 'rect'
  aspect?: number
  outputSize?: number
  allowPassthrough?: boolean
  queueLabel?: string
  onCancel: () => void
  onConfirm: (result: CroppedImageResult) => void | Promise<void>
}

export function ImageCropModal({
  file,
  title = 'Sesuaikan Gambar',
  cropShape = 'rect',
  aspect = 1,
  outputSize = 512,
  allowPassthrough = true,
  queueLabel,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [passthroughKind, setPassthroughKind] = useState<'animated' | 'svg' | null>(null)
  const [inspecting, setInspecting] = useState(false)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!file) {
      setObjectUrl(null)
      setPassthroughKind(null)
      setErrorMsg(null)
      return
    }

    const url = URL.createObjectURL(file)
    setObjectUrl(url)
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setCroppedAreaPixels(null)
    setErrorMsg(null)

    let cancelled = false
    if (allowPassthrough) {
      setInspecting(true)
      void inspectImageFile(file)
        .then((res) => {
          if (cancelled) return
          if (res.isAnimated) setPassthroughKind('animated')
          else if (res.isSvg) setPassthroughKind('svg')
          else setPassthroughKind(null)
        })
        .finally(() => {
          if (!cancelled) setInspecting(false)
        })
    } else {
      setPassthroughKind(null)
      setInspecting(false)
    }

    return () => {
      cancelled = true
      URL.revokeObjectURL(url)
    }
  }, [file, allowPassthrough])

  useEffect(() => {
    if (!file) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onCancel()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [file, submitting, onCancel])

  const onCropComplete = useCallback((_croppedArea: Area, croppedPixels: Area) => {
    setCroppedAreaPixels(croppedPixels)
  }, [])

  const handleConfirm = async () => {
    if (!file || !objectUrl || submitting || inspecting) return
    setSubmitting(true)
    setErrorMsg(null)
    try {
      if (passthroughKind) {
        const dataUrl = await fileToDataUrl(file)
        await onConfirm({ file, dataUrl, wasCropped: false })
        return
      }

      if (!croppedAreaPixels) {
        setErrorMsg('Area potong belum siap, silakan geser gambar sebentar.')
        setSubmitting(false)
        return
      }

      const result = await cropImageToWebp(objectUrl, croppedAreaPixels, outputSize, file.name)
      await onConfirm(result)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses gambar.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!file || !objectUrl) return null

  return (
    <dialog className="modal modal-open z-[1100]">
      <div className="modal-box bg-panel border border-line text-ink w-[calc(100%-1.5rem)] max-w-md p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="m-0 font-bold text-base sm:text-lg text-ink truncate">{title}</h3>
            {queueLabel && (
              <span className="badge badge-soft badge-accent badge-xs sm:badge-sm font-bold tabular-nums shrink-0">
                {queueLabel}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Tutup modal crop"
            className="btn btn-xs sm:btn-sm btn-ghost btn-circle text-muted hover:text-ink cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Area Crop / Pratinjau */}
        <div
          className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden border border-line"
          style={{
            backgroundImage:
              'linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.12) 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
          }}
        >
          {inspecting ? (
            <div className="w-full h-full flex items-center justify-center text-xs text-muted">
              Memeriksa gambar...
            </div>
          ) : passthroughKind ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-4">
              <div className="w-40 h-40 sm:w-48 sm:h-48 rounded-2xl border border-dashed border-accent/60 bg-panel/40 p-2 flex items-center justify-center overflow-hidden">
                <img src={objectUrl} alt="Pratinjau gambar" className="w-full h-full object-contain" />
              </div>
            </div>
          ) : (
            <Cropper
              image={objectUrl}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              cropShape={cropShape}
              showGrid={cropShape === 'rect'}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          )}
        </div>

        {/* Kontrol Zoom atau Info Passthrough */}
        {passthroughKind ? (
          <div className="rounded-xl bg-accent/10 border border-accent/25 px-3 py-2 text-[11px] sm:text-xs text-ink">
            {passthroughKind === 'animated'
              ? 'Animasi terdeteksi (GIF/WebP/APNG) — akan diupload langsung agar tetap bergerak.'
              : 'Gambar vektor SVG terdeteksi — akan diupload langsung agar tetap tajam.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Geser gambar untuk memposisikan</span>
              <button
                type="button"
                onClick={() => {
                  setCrop({ x: 0, y: 0 })
                  setZoom(1)
                }}
                className="text-accent font-semibold hover:underline cursor-pointer"
              >
                Reset ({zoom.toFixed(1)}x)
              </button>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold text-muted">-</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom gambar"
                className="range range-xs range-primary flex-1"
              />
              <span className="text-xs font-bold text-muted">+</span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="text-xs text-error font-medium bg-error/10 border border-error/25 rounded-xl px-3 py-2">
            {errorMsg}
          </div>
        )}

        <div className="modal-action border-t border-line pt-3 mt-1 flex justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="btn btn-sm btn-ghost border border-line text-ink hover:bg-pill rounded-xl font-semibold cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting || inspecting}
            onClick={() => void handleConfirm()}
            className="btn btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-xl px-5 font-bold cursor-pointer"
          >
            {submitting
              ? 'Memproses...'
              : passthroughKind
                ? 'Gunakan Langsung'
                : 'Potong & Gunakan'}
          </button>
        </div>
      </div>
      <form
        method="dialog"
        className="modal-backdrop"
        onClick={() => {
          if (!submitting) onCancel()
        }}
      >
        <button type="button">close</button>
      </form>
    </dialog>
  )
}
