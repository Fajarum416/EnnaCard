import { useEffect, useRef, useState, type ImgHTMLAttributes, type SyntheticEvent } from 'react'
import { ensureMediaCached, getMemoryCachedUrl, isRemoteUrl } from '../lib/mediaCache'

export type CachedImageProps = ImgHTMLAttributes<HTMLImageElement>

/**
 * Komponen <img> yang otomatis mengambil dan menyimpan gambar remote ke IndexedDB (Dexie),
 * sehingga tetap tampil saat offline di PWA maupun APK Android Capacitor.
 */
export function CachedImage({ src, onError, className, alt, ...rest }: CachedImageProps) {
  const remote = isRemoteUrl(src)
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!src) return null
    return remote ? getMemoryCachedUrl(src) : src
  })
  const [failed, setFailed] = useState(false)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    if (!src) {
      setResolvedSrc(null)
      setFailed(false)
      return
    }
    if (!remote) {
      setResolvedSrc(src)
      setFailed(false)
      return
    }

    const mem = getMemoryCachedUrl(src)
    if (mem) {
      setResolvedSrc(mem)
      setFailed(false)
      return
    }

    let cancelled = false
    setResolvedSrc(null)
    setFailed(false)

    void ensureMediaCached(src).then((cachedUrl) => {
      if (cancelled) return
      if (cachedUrl) {
        setResolvedSrc(cachedUrl)
      } else {
        setFailed(true)
        onErrorRef.current?.(new Event('error') as unknown as SyntheticEvent<HTMLImageElement>)
      }
    })

    return () => {
      cancelled = true
    }
  }, [src, remote])

  if (!src || failed) return null

  if (!resolvedSrc) {
    return (
      <div
        aria-label={alt}
        className={`${className ?? ''} animate-pulse bg-pill/70`}
      />
    )
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      onError={(e) => {
        setFailed(true)
        onErrorRef.current?.(e)
      }}
      {...rest}
    />
  )
}
