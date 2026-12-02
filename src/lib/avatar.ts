/**
 * Mengubah ukuran dan memotong gambar menjadi kotak (1:1) dalam format WebP/JPEG Data URL
 * agar aman disimpan langsung di kolom `profiles.avatar_url`.
 */
export function resizeImageToAvatarDataUrl(file: File, size: number = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('File bukan gambar yang valid'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia'))
          return
        }
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        const webp = canvas.toDataURL('image/webp', 0.82)
        if (webp.startsWith('data:image/webp')) {
          resolve(webp)
        } else {
          resolve(canvas.toDataURL('image/jpeg', 0.82))
        }
      }
      img.src = String(reader.result ?? '')
    }
    reader.readAsDataURL(file)
  })
}
