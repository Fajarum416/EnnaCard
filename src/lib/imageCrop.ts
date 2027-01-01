export interface PixelCropArea {
  x: number
  y: number
  width: number
  height: number
}

export interface ImageInspectionResult {
  isAnimated: boolean
  isSvg: boolean
}

export interface CroppedImageResult {
  file: File
  dataUrl: string
  wasCropped: boolean
}

function includesAscii(bytes: Uint8Array, pattern: string, maxSearchBytes: number = bytes.length): boolean {
  const limit = Math.min(bytes.length, maxSearchBytes)
  const targetLen = pattern.length
  if (limit < targetLen) return false
  for (let i = 0; i <= limit - targetLen; i++) {
    let match = true
    for (let j = 0; j < targetLen; j++) {
      if (bytes[i + j] !== pattern.charCodeAt(j)) {
        match = false
        break
      }
    }
    if (match) return true
  }
  return false
}

/**
 * Mendeteksi gambar bergerak (GIF, Animated WebP, APNG) atau vektor SVG
 * dari potongan byte awal file agar tidak merusak animasi dengan `<canvas>`.
 */
export function detectAnimatedBytes(
  bytes: Uint8Array,
  mimeOrExt: string = '',
): ImageInspectionResult {
  const lower = mimeOrExt.toLowerCase()
  if (lower.includes('svg')) {
    return { isAnimated: false, isSvg: true }
  }
  if (lower.includes('gif') || includesAscii(bytes, 'GIF87a', 6) || includesAscii(bytes, 'GIF89a', 6)) {
    return { isAnimated: true, isSvg: false }
  }

  // PNG -> cek chunk `acTL` (penanda APNG)
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  if (isPng) {
    const isApng = includesAscii(bytes, 'acTL', 4096)
    return { isAnimated: isApng, isSvg: false }
  }

  // WebP -> cek header RIFF....WEBP lalu flag VP8X animation bit (0x02) atau chunk `ANIM`
  const isWebp =
    bytes.length >= 16 &&
    includesAscii(bytes, 'RIFF', 4) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  if (isWebp) {
    const hasVp8xAnim =
      bytes.length >= 21 &&
      bytes[12] === 0x56 &&
      bytes[13] === 0x50 &&
      bytes[14] === 0x38 &&
      bytes[15] === 0x58 &&
      (bytes[20] & 0x02) !== 0
    const hasAnimChunk = includesAscii(bytes, 'ANIM', 4096)
    return { isAnimated: hasVp8xAnim || hasAnimChunk, isSvg: false }
  }

  return { isAnimated: false, isSvg: false }
}

export async function inspectImageFile(file: File): Promise<ImageInspectionResult> {
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  const hint = `${file.type} ${ext}`
  if (hint.includes('svg')) {
    return { isAnimated: false, isSvg: true }
  }
  if (hint.includes('gif')) {
    return { isAnimated: true, isSvg: false }
  }
  try {
    const slice = file.slice(0, 65_536)
    const buffer = await slice.arrayBuffer()
    return detectAnimatedBytes(new Uint8Array(buffer), hint)
  } catch {
    return { isAnimated: false, isSvg: false }
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'))
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('File gambar tidak dapat dimuat'))
    img.src = src
  })
}

/**
 * Memotong gambar sesuai area `pixelCrop` ke ukuran `outputSize x outputHeight`
 * (default persegi `outputSize x outputSize`) dalam format WebP (menjaga transparansi alpha channel).
 */
export async function cropImageToWebp(
  imageSrc: string,
  pixelCrop: PixelCropArea,
  outputSize: number = 512,
  fileNameBase: string = 'cropped',
  quality: number = 0.88,
  outputHeight?: number,
): Promise<CroppedImageResult> {
  const img = await loadImage(imageSrc)
  const outW = outputSize
  const outH = outputHeight ?? outputSize
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas tidak tersedia')
  }

  const sx = Math.max(0, Math.round(pixelCrop.x))
  const sy = Math.max(0, Math.round(pixelCrop.y))
  const sw = Math.max(1, Math.round(pixelCrop.width))
  const sh = Math.max(1, Math.round(pixelCrop.height))

  ctx.clearRect(0, 0, outW, outH)
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b)
        else reject(new Error('Gagal mengekspor hasil crop gambar'))
      },
      'image/webp',
      quality,
    )
  })

  const mime = blob.type || 'image/webp'
  const ext = mime === 'image/png' ? 'png' : 'webp'
  const safeBase = fileNameBase.replace(/\.[^.]+$/, '') || 'image'
  const croppedFile = new File([blob], `${safeBase}.${ext}`, { type: mime })
  const dataUrl = await fileToDataUrl(croppedFile)

  return {
    file: croppedFile,
    dataUrl,
    wasCropped: true,
  }
}
