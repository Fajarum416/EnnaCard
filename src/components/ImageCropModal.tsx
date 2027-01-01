import { useCallback, useEffect, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'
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
  outputHeight?: number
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
  outputHeight,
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

      const finalHeight = outputHeight ?? (aspect > 1.01 || aspect < 0.99 ? Math.round(outputSize / aspect) : outputSize)
      const result = await cropImageToWebp(
        objectUrl,
        croppedAreaPixels,
        outputSize,
        file.name,
        aspect > 1.5 ? 0.84 : 0.88,
        finalHeight,
      )
      await onConfirm(result)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses gambar.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!file || !objectUrl) return null

  const isBanner = aspect > 1.5
  const previewOutHeight = outputHeight ?? (isBanner ? Math.round(outputSize / aspect) : outputSize)

  return (
    <dialog data-tour-pause="crop-modal" className="modal modal-open modal-bottom sm:modal-middle z-[1100]">
      <div className="modal-box bg-base-100 border border-base-300 text-base-content w-[calc(100%-1.5rem)] max-w-md p-4 sm:p-5 space-y-3.5 pb-safe sm:pb-5">
        <div className="flex items-start justify-between gap-2 border-b border-base-300 pb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="m-0 font-bold text-base text-base-content truncate">{title}</h3>
              {queueLabel && (
                <span className="badge badge-soft badge-primary badge-xs sm:badge-sm font-bold tabular-nums shrink-0">
                  {queueLabel}
                </span>
              )}
            </div>
            {isBanner && (
              <p className="text-[11px] text-base-content/60 font-mono tabular-nums mt-0.5 m-0">
                Rasio 3:1 · {outputSize} × {previewOutHeight} px (hasil potong)
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Tutup modal crop"
            className="btn btn-xs btn-ghost btn-square text-base-content/60 hover:text-base-content shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Area Crop / Pratinjau */}
        <div className="space-y-1.5">
          <div
            className="relative w-full h-60 sm:h-72 rounded-box overflow-hidden border border-base-300"
            style={{
              backgroundImage:
                'linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.12) 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
            }}
          >
            {inspecting ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-base-content/60">
                Memeriksa gambar...
              </div>
            ) : passthroughKind ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-4">
                <div className="w-40 h-40 sm:w-48 sm:h-48 rounded-2xl border border-dashed border-primary/60 bg-base-100/40 p-2 flex items-center justify-center overflow-hidden">
                  <img src={objectUrl} alt="Pratinjau gambar" className="w-full h-full object-contain" />
                </div>
              </div>
            ) : (
              <>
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
                {isBanner && (
                  <div
                    className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[56%] border-x border-dashed border-white/65 pointer-events-none z-10"
                    aria-hidden="true"
                  />
                )}
              </>
            )}
          </div>
          {isBanner && !passthroughKind && (
            <p className="text-[10px] text-center text-base-content/55 m-0">
              Garis putus-putus = area tengah yang aman tampil di kartu Podium Top 3.
            </p>
          )}
        </div>

        {/* Kontrol Zoom atau Info Passthrough */}
        {passthroughKind ? (
          <div className="rounded-xl bg-primary/10 border border-primary/25 px-3 py-2 text-[11px] sm:text-xs text-base-content">
            {passthroughKind === 'animated'
              ? 'Animasi terdeteksi (GIF/WebP/APNG) — akan diupload langsung agar tetap bergerak.'
              : 'Gambar vektor SVG terdeteksi — akan diupload langsung agar tetap tajam.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-base-content/65">
              <span>Zoom &amp; geser gambar</span>
              <span className="font-mono tabular-nums">{zoom.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom gambar"
              className="range range-xs range-primary w-full"
            />
          </div>
        )}

        {errorMsg && (
          <div className="text-xs text-error font-medium bg-error/10 border border-error/25 rounded-xl px-3 py-2">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-base-300 pt-3">
          {!passthroughKind ? (
            <button
              type="button"
              onClick={() => {
                setCrop({ x: 0, y: 0 })
                setZoom(1)
              }}
              className="btn btn-ghost btn-xs gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="btn btn-outline border-base-300 btn-sm cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting || inspecting}
              onClick={() => void handleConfirm()}
              className="btn btn-primary btn-sm cursor-pointer"
            >
              {submitting
                ? 'Memproses...'
                : passthroughKind
                  ? 'Gunakan Langsung'
                  : 'Potong & Gunakan'}
            </button>
          </div>
        </div>
      </div>
      <form
        method="dialog"
        className="modal-backdrop bg-black/55"
        onClick={() => {
          if (!submitting) onCancel()
        }}
      >
        <button type="button">close</button>
      </form>
    </dialog>
  )
}
