// src/components/DurationWheel.tsx
import { useEffect, useMemo, useRef, useState } from 'react'

type Props = {
  days: number
  hours: number
  minutes: number
  onChange: (d: number, h: number, m: number, formatted: string) => void
  maxDays?: number
}

const ITEM_H = 36
const VISIBLE_ROWS = 5
const PAD = ((VISIBLE_ROWS - 1) / 2) * ITEM_H
const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0')
const formatDuration = (d: number, h: number, m: number) => `${pad2(d)}:${pad2(h)}:${pad2(m)}`

export default function DurationWheel({
  days, hours, minutes, onChange, maxDays = 30
}: Props) {
  // which column is expanded: 'd' | 'h' | 'm' | null
  const [activeCol, setActiveCol] = useState<'d'|'h'|'m'|null>(null)

  // close if focus leaves the whole widget
  const onBlurAll = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setActiveCol(null)
  }

  const dayRange  = useMemo(() => Array.from({ length: maxDays + 1 }, (_, i) => i), [maxDays])
  const hourRange = useMemo(() => Array.from({ length: 24 }, (_, i) => i), [])
  const minRange  = useMemo(() => Array.from({ length: 60 }, (_, i) => i), [])

  const emitChange = (d: number, h: number, m: number) => {
    onChange(d, h, m, formatDuration(d, h, m))
  }

  return (
    <div
      className="rounded-2xl border border-line bg-surface p-3"
      onBlur={onBlurAll}
    >
      <div className="grid grid-cols-3 gap-3">
        <WheelColumn
          label="Days"
          value={days}
          range={dayRange}
          isOpen={activeCol === 'd'}
          onEnter={() => setActiveCol('d')}
          onLeave={() => setActiveCol(null)}
          onValue={(v) => emitChange(v, hours, minutes)}
        />
        <WheelColumn
          label="Hours"
          value={hours}
          range={hourRange}
          isOpen={activeCol === 'h'}
          onEnter={() => setActiveCol('h')}
          onLeave={() => setActiveCol(null)}
          onValue={(v) => emitChange(days, v, minutes)}
        />
        <WheelColumn
          label="Minutes"  // ← kept as minutes to match DD:HH:MM
          value={minutes}
          range={minRange}
          isOpen={activeCol === 'm'}
          onEnter={() => setActiveCol('m')}
          onLeave={() => setActiveCol(null)}
          onValue={(v) => emitChange(days, hours, v)}
        />
      </div>
    </div>
  )
}

function WheelColumn({
  label, value, range, onValue, isOpen, onEnter, onLeave
}: {
  label: string
  value: number
  range: number[]
  onValue: (v: number) => void
  isOpen: boolean
  onEnter: () => void
  onLeave: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const snapTimer = useRef<number | null>(null)

  // keep selected item centered according to open/closed height
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.scrollTop = (isOpen ? PAD : 0) + value * ITEM_H
  }, [value, isOpen])

  const nearest = (top: number) => {
    const idx = Math.round((top - (isOpen ? PAD : 0)) / ITEM_H)
    return Math.min(Math.max(idx, 0), range.length - 1)
  }

  const snap = () => {
    const el = ref.current
    if (!el) return
    const idx = nearest(el.scrollTop)
    el.scrollTo({ top: (isOpen ? PAD : 0) + idx * ITEM_H, behavior: 'smooth' })
    if (range[idx] !== value) onValue(range[idx])
  }

  const onScroll = () => {
    if (snapTimer.current) window.clearTimeout(snapTimer.current)
    snapTimer.current = window.setTimeout(snap, 80)
  }

  const step = (delta: number) => {
    const idx = Math.min(Math.max(value + delta, 0), range.length - 1)
    onValue(range[idx])
    const el = ref.current
    if (el) el.scrollTo({ top: (isOpen ? PAD : 0) + idx * ITEM_H, behavior: 'smooth' })
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); step(-1) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); step(1) }
    else if (e.key === 'Home') { e.preventDefault(); step(-9999) }
    else if (e.key === 'End') { e.preventDefault(); step(9999) }
  }

  const height = (isOpen ? VISIBLE_ROWS : 1) * ITEM_H
  const padTop = isOpen ? PAD : 0
  const padBottom = isOpen ? PAD : 0

  return (
    <div onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <div className="text-xs text-muted mb-1">{label}</div>
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        tabIndex={0}
        onFocus={onEnter}
        onBlur={onLeave}
        onScroll={onScroll}
        onKeyDown={onKey}
        className="relative rounded-xl border border-line bg-white/70"
        style={{
          height,
          paddingTop: padTop,
          paddingBottom: padBottom,
          overflowY: 'auto',
          scrollSnapType: 'y mandatory',
          transition: 'height 160ms ease, padding 160ms ease'
        }}
      >
        {range.map(n => (
          <div
            key={n}
            role="option"
            aria-selected={n === value}
            className="flex h-9 items-center justify-center text-ink/80"
            style={{ scrollSnapAlign: 'center' }}
          >
            <span className={n === value ? 'font-semibold text-ink' : ''}>
              {pad2(n)}
            </span>
          </div>
        ))}

        {/* selection highlight & fades only when open */}
        {isOpen && (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute left-1 right-1 rounded-lg border border-ink/20"
              style={{ top: (VISIBLE_ROWS / 2) * ITEM_H - ITEM_H / 2, height: ITEM_H }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0"
              style={{
                top: 0, height: PAD,
                background: 'linear-gradient(to bottom, rgba(255,255,255,.85), rgba(255,255,255,0))'
              }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0"
              style={{
                bottom: 0, height: PAD,
                background: 'linear-gradient(to top, rgba(255,255,255,.85), rgba(255,255,255,0))'
              }}
            />
          </>
        )}
      </div>

      {isOpen && (
        <div className="mt-2 flex justify-center gap-2">
          <button type="button" className="btn btn-sm" onClick={() => step(-1)} aria-label={`Decrease ${label}`}>–</button>
          <button type="button" className="btn btn-sm" onClick={() => step(1)}  aria-label={`Increase ${label}`}>+</button>
        </div>
      )}
    </div>
  )
}
