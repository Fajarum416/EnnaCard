import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export interface SlidingTabOption<T extends string> {
  value: T
  label: ReactNode
}

interface SlidingTabsProps<T extends string> {
  ariaLabel?: string
  value: T
  options: SlidingTabOption<T>[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  fullWidth?: boolean
  className?: string
  indicatorClassName?: string
  buttonClassName?: string
  activeButtonClassName?: string
  inactiveButtonClassName?: string
}

/**
 * Reusable segmented control / tab switcher styled with DaisyUI v5 boxed tabs
 * and a smooth sliding active indicator.
 */
export function SlidingTabs<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  size = 'md',
  fullWidth = false,
  className,
  indicatorClassName = 'bg-primary rounded-lg shadow-xs',
  buttonClassName,
  activeButtonClassName = 'text-primary-content font-semibold',
  inactiveButtonClassName = 'text-base-content/70 hover:text-base-content hover:bg-base-200/70 font-medium',
}: SlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map())
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [canAnimate, setCanAnimate] = useState(false)

  const updateIndicator = useCallback(() => {
    const btn = buttonRefs.current.get(value)
    if (!btn) return
    setRect({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
    })
  }, [value])

  useLayoutEffect(() => {
    updateIndicator()
  }, [updateIndicator, options])

  useEffect(() => {
    const raf = requestAnimationFrame(() => setCanAnimate(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => updateIndicator())
    observer.observe(el)
    return () => observer.disconnect()
  }, [updateIndicator])

  const defaultContainer = `tabs tabs-box bg-base-100 border border-base-300 p-1 max-w-full overflow-x-auto no-scrollbar flex-nowrap items-center gap-1 ${
    fullWidth ? 'flex w-full' : 'inline-flex'
  } ${size === 'sm' ? 'tabs-xs' : 'tabs-sm'}`

  const defaultButton = `tab whitespace-nowrap transition-colors cursor-pointer ${
    fullWidth ? 'flex-1 justify-center' : 'shrink-0'
  } ${size === 'sm' ? 'px-2.5' : 'px-3.5'}`

  return (
    <div
      ref={containerRef}
      className={`relative ${className ?? defaultContainer}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {rect && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 ${indicatorClassName} ${
            canAnimate ? 'transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]' : ''
          }`}
          style={{
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
          }}
        />
      )}
      {options.map((o) => {
        const isActive = o.value === value
        return (
          <button
            key={o.value}
            ref={(el) => {
              if (el) buttonRefs.current.set(o.value, el)
              else buttonRefs.current.delete(o.value)
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`relative z-10 border-0 bg-transparent cursor-pointer whitespace-nowrap transition-colors duration-200 ${
              buttonClassName ?? defaultButton
            } ${
              isActive
                ? activeButtonClassName
                : inactiveButtonClassName
            }`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
