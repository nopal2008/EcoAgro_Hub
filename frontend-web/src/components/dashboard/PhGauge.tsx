import { cn } from '@/lib/utils'

interface PhGaugeProps {
  value: number | null
  targetPh?: number | null
}

export function PhGauge({ value, targetPh = 6.4 }: PhGaugeProps) {
  const clamped = value === null ? 6.5 : Math.max(3, Math.min(10, value))
  const ratio = (clamped - 3) / 7

  // Semi-circle from 180deg (left) to 0deg (right)
  const rad = Math.PI * (1 - ratio)
  const cx = 60
  const cy = 58
  const r = 46
  const dotX = cx + r * Math.cos(rad)
  const dotY = cy - r * Math.sin(rad)

  const status =
    value === null
      ? { label: 'Belum terukur', color: 'text-muted-foreground', dot: '#71717A' }
      : value < 5.5
        ? { label: 'Asam • Perlu pengapuran', color: 'text-red-600', dot: '#EF4444' }
        : value <= 7.2
          ? { label: 'Optimal untuk tanam', color: 'text-emerald-600', dot: '#10B981' }
          : { label: 'Basa • Perlu penyesuaian', color: 'text-amber-600', dot: '#F59E0B' }

  return (
    <div className='flex items-center gap-4'>
      <div className='relative h-[68px] w-[112px] shrink-0'>
        <svg viewBox='0 0 120 68' className='h-full w-full'>
          {/* Base track */}
          <path
            d='M 14 58 A 46 46 0 0 1 106 58'
            fill='none'
            stroke='currentColor'
            className='text-zinc-200 dark:text-zinc-800'
            strokeWidth='9'
            strokeLinecap='round'
          />
          {/* Acid zone */}
          <path
            d='M 14 58 A 46 46 0 0 1 42 16'
            fill='none'
            stroke='#EF4444'
            strokeWidth='9'
            strokeLinecap='round'
            opacity='0.85'
          />
          {/* Optimal zone */}
          <path
            d='M 42 16 A 46 46 0 0 1 82 17'
            fill='none'
            stroke='#10B981'
            strokeWidth='9'
            opacity='0.9'
          />
          {/* Alkaline zone */}
          <path
            d='M 82 17 A 46 46 0 0 1 106 58'
            fill='none'
            stroke='#F59E0B'
            strokeWidth='9'
            strokeLinecap='round'
            opacity='0.85'
          />
          {/* Clean indicator dot ON the arc (never overlaps center text) */}
          {value !== null && (
            <g>
              <circle cx={dotX} cy={dotY} r='6.5' fill='#FFFFFF' stroke={status.dot} strokeWidth='3' />
            </g>
          )}
        </svg>
        <div className='pointer-events-none absolute inset-x-0 bottom-0.5 text-center'>
          <span className='font-mono text-base font-bold tracking-tight tabular-nums text-foreground'>
            {value !== null ? value.toFixed(1) : '—'}
          </span>
        </div>
      </div>

      <div className='min-w-0 flex-1'>
        <p className='text-2xl font-semibold tracking-tight tabular-nums text-foreground'>
          {value !== null ? value.toFixed(2) : '—'}
          <span className='ml-1 text-xs font-normal text-muted-foreground'>pH</span>
        </p>
        <p className={cn('mt-0.5 text-xs font-medium', status.color)}>{status.label}</p>
        <p className='mt-0.5 text-[11px] text-muted-foreground tabular-nums'>
          Target pH {(targetPh ?? 6.4).toFixed(1)}
        </p>
      </div>
    </div>
  )
}
