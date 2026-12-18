import { useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, CheckCircle2, Loader2, Play, Truck } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cycleApi, plotApi, referenceApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'
import { cn } from '@/lib/utils'

const PHASES = [
  { key: 'tillage' as const, label: 'Olah Tanah' },
  { key: 'planting' as const, label: 'Penanaman' },
  { key: 'maintenance' as const, label: 'Perawatan' },
  { key: 'harvest' as const, label: 'Panen' }
]

export default function KalenderPage() {
  const queryClient = useQueryClient()
  const { activePlotPublicId } = useAuthStore()

  const [cropId, setCropId] = useState('')
  const [plantingDate, setPlantingDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [yieldTons, setYieldTons] = useState('')

  const { data: plots = [] } = useQuery({ queryKey: ['plots'], queryFn: plotApi.listPlots })

  const activePlot = useMemo(
    () => plots.find(p => p.public_id === activePlotPublicId) ?? plots[0] ?? null,
    [plots, activePlotPublicId]
  )

  const { data: crops = [] } = useQuery({ queryKey: ['crops'], queryFn: referenceApi.listCrops })

  const { data: calendar } = useQuery({
    queryKey: ['calendar', activePlot?.public_id],
    queryFn: () => cycleApi.getCalendar(activePlot!.public_id),
    enabled: Boolean(activePlot?.public_id)
  })

  const startCycleMutation = useMutation({
    mutationFn: () =>
      cycleApi.createCycle(activePlot!.public_id, {
        crop_id: Number(cropId || crops[0]?.id),
        planting_date: plantingDate
      }),
    onSuccess: () => {
      toast.success('Siklus tanam baru dimulai beserta 4 fase rencana!')
      queryClient.invalidateQueries({ queryKey: ['calendar', activePlot?.public_id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const updatePhaseMutation = useMutation({
    mutationFn: (payload: {
      phase: 'tillage' | 'planting' | 'maintenance' | 'harvest'
      status?: 'active' | 'closed'
      actual_yield_tons?: number
    }) => cycleApi.updatePhase(calendar!.active_cycle!.public_id, payload),
    onSuccess: () => {
      toast.success('Fase siklus tanam diperbarui!')
      queryClient.invalidateQueries({ queryKey: ['calendar', activePlot?.public_id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  if (!activePlot) {
    return (
      <Card>
        <CardContent className='p-8 text-center text-sm text-muted-foreground'>
          Pilih blok lahan terlebih dahulu.
        </CardContent>
      </Card>
    )
  }

  const cycle = calendar?.active_cycle

  return (
    <div className='space-y-5'>
      <div className='grid gap-5 lg:grid-cols-12'>
        {/* Active Cycle or Start New Cycle */}
        <Card className='rounded-xl border-border/80 lg:col-span-7'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2 text-base'>
              <CalendarDays className='size-4 text-[#10B981]' />
              Siklus Tanam Aktif — {activePlot.plot_name}
            </CardTitle>
            <CardDescription className='text-xs'>
              Kelola progres 4 fase budidaya dari Olah Tanah hingga Panen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!cycle ? (
              <form
                onSubmit={e => {
                  e.preventDefault()
                  startCycleMutation.mutate()
                }}
                className='space-y-4 rounded-xl border border-dashed p-4'
              >
                <p className='text-sm font-semibold'>Mulai Siklus Tanam Baru</p>
                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='space-y-1'>
                    <Label className='text-xs'>Pilih Komoditas</Label>
                    <select
                      value={cropId || crops[0]?.id || ''}
                      onChange={e => setCropId(e.target.value)}
                      className='flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs'
                    >
                      {crops.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.growth_duration_days} hari)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>Tanggal Tanam</Label>
                    <Input
                      type='date'
                      value={plantingDate}
                      onChange={e => setPlantingDate(e.target.value)}
                      className='h-9 text-xs'
                    />
                  </div>
                </div>
                <Button
                  type='submit'
                  disabled={startCycleMutation.isPending || crops.length === 0}
                  className='bg-[#10B981] text-white hover:bg-[#059669]'
                >
                  {startCycleMutation.isPending ? (
                    <Loader2 className='mr-2 size-4 animate-spin' />
                  ) : (
                    <Play className='mr-2 size-4' />
                  )}
                  Mulai Siklus Tanam
                </Button>
              </form>
            ) : (
              <div className='space-y-5'>
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/30 p-3.5 text-xs'>
                  <div>
                    <p className='text-base font-bold'>{cycle.crop?.name ?? `Tanaman #${cycle.crop_id}`}</p>
                    <p className='text-sm text-muted-foreground'>
                      Mulai Tanam:{' '}
                      {new Date(cycle.planting_date).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}{' '}
                      • Perkiraan Panen:{' '}
                      {cycle.estimated_harvest_date
                        ? new Date(cycle.estimated_harvest_date).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })
                        : '—'}
                    </p>
                  </div>
                  <Badge className='bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700'>
                    Tahap: {PHASES.find(p => p.key === cycle.current_phase)?.label ?? cycle.current_phase}
                  </Badge>
                </div>

                {/* Phase Cards */}
                <div className='grid gap-3 sm:grid-cols-2'>
                  {PHASES.map(phase => {
                    const plan = calendar?.phases?.find(p => p.phase === phase.key)
                    const isCurrent = cycle.current_phase === phase.key

                    return (
                      <div
                        key={phase.key}
                        className={cn(
                          'rounded-xl border p-3 text-xs transition',
                          isCurrent && 'border-[#10B981] bg-emerald-50/40 dark:bg-emerald-950/20'
                        )}
                      >
                        <div className='flex items-center justify-between'>
                          <span className='font-bold'>{phase.label}</span>
                          {isCurrent && <Badge className='bg-[#10B981] text-[10px] text-white'>Aktif</Badge>}
                        </div>
                        {plan && (
                          <p className='mt-1 text-[11px] text-muted-foreground'>
                            Rencana:{' '}
                            {new Date(plan.planned_start).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric'
                            })}{' '}
                            s/d{' '}
                            {new Date(plan.planned_end).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </p>
                        )}
                        <Button
                          size='sm'
                          variant={isCurrent ? 'secondary' : 'outline'}
                          disabled={isCurrent || updatePhaseMutation.isPending}
                          onClick={() => updatePhaseMutation.mutate({ phase: phase.key })}
                          className='mt-2.5 h-7 w-full text-xs'
                        >
                          Pindah ke {phase.label}
                        </Button>
                      </div>
                    )
                  })}
                </div>

                {/* Close Cycle / Record Harvest */}
                <div className='flex flex-wrap items-end gap-2 rounded-xl border p-3.5'>
                  <div className='flex-1 space-y-1'>
                    <Label className='text-xs font-semibold'>Catat Hasil Panen (Ton) &amp; Selesaikan Musim Tanam</Label>
                    <Input
                      type='number'
                      step='0.1'
                      min='0'
                      placeholder='Contoh: 5.4'
                      value={yieldTons}
                      onChange={e => setYieldTons(e.target.value)}
                      className='h-8 text-xs'
                    />
                  </div>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={updatePhaseMutation.isPending}
                    onClick={() =>
                      updatePhaseMutation.mutate({
                        phase: 'harvest',
                        status: 'closed',
                        actual_yield_tons: yieldTons ? parseFloat(yieldTons) : undefined
                      })
                    }
                    className='h-8 text-xs'
                  >
                    <CheckCircle2 className='mr-1.5 size-3.5 text-[#10B981]' />
                    Selesaikan Siklus
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Logistics Jobs */}
        <Card className='rounded-xl border-border/80 lg:col-span-5'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2 text-base'>
              <Truck className='size-4 text-[#10B981]' />
              Jadwal Logistik & Pengiriman Mitra
            </CardTitle>
            <CardDescription className='text-xs'>
              Pengiriman kapur dolomit, pupuk, dan penjemputan hasil panen oleh PT Pertanian.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-3'>
            {(calendar?.logistics_jobs ?? []).length === 0 ? (
              <p className='rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground'>
                Belum ada jadwal logistik untuk siklus ini.
              </p>
            ) : (
              calendar!.logistics_jobs.map(job => (
                <div key={job.public_id} className='rounded-xl border p-3 text-xs'>
                  <div className='flex items-center justify-between'>
                    <span className='font-bold capitalize'>{job.job_type.replace('_', ' ')}</span>
                    <Badge variant='outline' className='uppercase'>
                      {job.status}
                    </Badge>
                  </div>
                  <p className='mt-1 text-muted-foreground'>
                    Jadwal: {new Date(job.scheduled_at).toLocaleString('id-ID')}
                  </p>
                  {job.quantity !== null && (
                    <p className='mt-0.5 font-medium'>
                      Jumlah: {job.quantity} {job.unit ?? ''}
                    </p>
                  )}
                  {job.note && <p className='mt-0.5 text-muted-foreground'>{job.note}</p>}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
