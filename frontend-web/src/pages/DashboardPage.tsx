import { useMemo, useState } from 'react'

import { Link } from 'react-router-dom'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  CloudSun,
  Compass,
  FlaskConical,
  Handshake,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Sprout,
  Wind
} from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'

import { ManualPhModal } from '@/components/dashboard/ManualPhModal'
import { PhGauge } from '@/components/dashboard/PhGauge'
import { RequestVisitModal } from '@/components/dashboard/RequestVisitModal'
import DashboardMiniMap from '@/components/map/DashboardMiniMap'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { cycleApi, decisionApi, iotApi, plotApi, taskApi, visitApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/auth'

const PHASE_STEPS = [
  { key: 'tillage', label: 'Olah Tanah' },
  { key: 'planting', label: 'Penanaman' },
  { key: 'maintenance', label: 'Perawatan' },
  { key: 'harvest', label: 'Panen' }
] as const

export default function FarmerDashboardPage() {
  const queryClient = useQueryClient()
  const { activePlotPublicId, setActivePlotPublicId } = useAuthStore()

  const [phModalOpen, setPhModalOpen] = useState(false)
  const [visitModalOpen, setVisitModalOpen] = useState(false)

  const { data: plots = [], isLoading: plotsLoading } = useQuery({
    queryKey: ['plots'],
    queryFn: plotApi.listPlots
  })

  const activePlot = useMemo(
    () => plots.find(p => p.public_id === activePlotPublicId) ?? plots[0] ?? null,
    [plots, activePlotPublicId]
  )

  const {
    data: dashboard,
    isLoading: dashboardLoading,
    error: dashboardError
  } = useQuery({
    queryKey: ['plot-dashboard', activePlot?.public_id, activePlot?.active_mode],
    queryFn: () => plotApi.getDashboard(activePlot!.public_id, activePlot!.active_mode),
    enabled: Boolean(activePlot?.public_id)
  })

  const { data: devices = [] } = useQuery({
    queryKey: ['devices', activePlot?.public_id],
    queryFn: () => iotApi.listDevices(activePlot!.public_id),
    enabled: Boolean(activePlot?.public_id)
  })

  const { data: visits = [] } = useQuery({
    queryKey: ['visits'],
    queryFn: visitApi.list
  })

  const { data: calendar } = useQuery({
    queryKey: ['calendar', activePlot?.public_id],
    queryFn: () => cycleApi.getCalendar(activePlot!.public_id),
    enabled: Boolean(activePlot?.public_id)
  })

  const { data: weather } = useQuery({
    queryKey: ['weather', activePlot?.public_id],
    queryFn: () => decisionApi.getWeather(activePlot!.public_id),
    enabled: Boolean(activePlot?.public_id)
  })

  const syncWeatherMutation = useMutation({
    mutationFn: () => plotApi.syncWeather(activePlot!.public_id),
    onSuccess: () => {
      toast.success('Data cuaca BMKG / Open-Meteo berhasil disinkronisasi!')
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['weather', activePlot?.public_id] })
      queryClient.invalidateQueries({ queryKey: ['calendar', activePlot?.public_id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const runCropMatchMutation = useMutation({
    mutationFn: () => decisionApi.runCalculation(activePlot!.public_id, 'crop_match'),
    onSuccess: () => {
      toast.success('Rekomendasi tanaman berdasarkan pH & musim berhasil dihitung!')
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const toggleTaskMutation = useMutation({
    mutationFn: ({ taskId, completed }: { taskId: number; completed: boolean }) =>
      taskApi.updateStatus(taskId, completed ? 'completed' : 'pending'),
    onSuccess: () => {
      toast.success('Status aksi diperbarui')
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const upcomingVisit = useMemo(
    () => visits.find(v => v.status === 'scheduled' || v.status === 'requested'),
    [visits]
  )

  const rainfallChartData = useMemo(() => {
    const list = weather?.forecast_48h ?? calendar?.rainfall_outlook ?? []

    return list.slice(0, 10).map((item, idx) => ({
      time: item.valid_at
        ? new Date(item.valid_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        : `+${idx * 3}j`,
      rain: Number(item.rain_probability_pct ?? item.rainfall_mm ?? 0)
    }))
  }, [weather, calendar])

  if (plotsLoading) {
    return (
      <div className='space-y-5'>
        <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className='h-32 rounded-2xl' />
          ))}
        </div>
        <Skeleton className='h-[420px] rounded-2xl' />
      </div>
    )
  }

  if (!activePlot) {
    return (
      <Card className='mx-auto max-w-xl rounded-2xl border-border/80 text-center shadow-none'>
        <CardHeader>
          <CardTitle>Belum ada blok lahan</CardTitle>
          <CardDescription>
            Mulai dengan menggambar poligon blok lahan pertama Anda di halaman Peta Interaktif.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link to='/peta'>
            <Button className='rounded-full bg-zinc-950 px-6 text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950'>
              Buka Peta & Tambah Blok
            </Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const metrics = dashboard?.metrics
  const riskStatus = dashboard?.plot?.risk_status ?? activePlot.risk_status
  const openAlerts = dashboard?.alerts ?? []
  const pendingTasks = dashboard?.pending_tasks ?? []
  const cropRecs = dashboard?.crop_recommendations ?? []

  const currentPhaseIndex = PHASE_STEPS.findIndex(
    s => s.key === (calendar?.active_cycle?.current_phase ?? 'planting')
  )

  const hasTemp = metrics?.temperature_c !== null && metrics?.temperature_c !== undefined

  return (
    <div className='space-y-5'>
      {/* Subtle Fallback Banner */}
      {dashboard?.fallback_active && (
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'>
          <span>
            <strong>Fallback API aktif:</strong>{' '}
            {dashboard.fallback_reason ?? 'Sensor IoT offline > 15 menit, memakai sumber API BMKG/NASA.'}
          </span>
          <Badge variant='outline' className='border-amber-300 text-amber-800 dark:text-amber-200'>
            Sumber: {dashboard.data_source ?? 'api'}
          </Badge>
        </div>
      )}

      {dashboardError && (
        <div className='rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700'>
          Gagal memuat ringkasan blok: {parseApiError(dashboardError).detail}
        </div>
      )}

      {/* ROW 1: 4 AdminCN-style Minimalist KPI Cards */}
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        {/* KPI 1: Cuaca & Angin */}
        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          <CardContent className='p-5'>
            <div className='flex items-center justify-between'>
              <div className='flex items-center gap-2'>
                <span className='flex size-8 items-center justify-center rounded-lg bg-muted text-sky-600 dark:text-sky-400'>
                  <CloudSun className='size-4' />
                </span>
                <span className='text-xs font-medium text-muted-foreground'>Cuaca & Angin</span>
              </div>
              <Button
                variant='ghost'
                size='icon'
                className='size-7 rounded-full text-muted-foreground hover:text-foreground'
                title='Sinkronisasi Cuaca'
                disabled={syncWeatherMutation.isPending}
                onClick={() => syncWeatherMutation.mutate()}
              >
                <RefreshCw className={cn('size-3.5', syncWeatherMutation.isPending && 'animate-spin')} />
              </Button>
            </div>

            {dashboardLoading ? (
              <Skeleton className='mt-4 h-12 w-full' />
            ) : hasTemp ? (
              <div className='mt-3 flex items-end justify-between'>
                <div>
                  <p className='text-2xl font-semibold tracking-tight tabular-nums'>
                    {Number(metrics.temperature_c).toFixed(1)}°C
                  </p>
                  <p className='mt-0.5 flex items-center gap-1 text-xs text-muted-foreground tabular-nums'>
                    <Wind className='size-3' />
                    {metrics?.wind_speed_kmh !== null && metrics?.wind_speed_kmh !== undefined
                      ? `${Number(metrics.wind_speed_kmh).toFixed(1)} km/jam`
                      : 'Angin stabil'}
                  </p>
                </div>
                <div className='flex flex-col items-center'>
                  <div
                    className='flex size-9 items-center justify-center rounded-full border border-border bg-muted/50'
                    title={`Arah angin ${metrics?.wind_bearing_deg ?? 0}°`}
                  >
                    <Compass
                      className='size-4 text-foreground transition-transform'
                      style={{ transform: `rotate(${Number(metrics?.wind_bearing_deg ?? 0)}deg)` }}
                    />
                  </div>
                  <span className='mt-1 text-[10px] uppercase tracking-wider text-muted-foreground'>
                    {dashboard?.data_source ?? 'BMKG'}
                  </span>
                </div>
              </div>
            ) : (
              <div className='mt-3 flex items-center justify-between gap-2'>
                <div>
                  <p className='text-sm font-medium text-foreground'>Belum tersinkron</p>
                  <p className='text-[11px] text-muted-foreground'>Tarik data BMKG terbaru</p>
                </div>
                <Button
                  size='sm'
                  variant='outline'
                  disabled={syncWeatherMutation.isPending}
                  onClick={() => syncWeatherMutation.mutate()}
                  className='h-8 rounded-full px-3 text-xs'
                >
                  {syncWeatherMutation.isPending ? (
                    <Loader2 className='size-3.5 animate-spin' />
                  ) : (
                    'Sinkronkan'
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* KPI 2: pH Tanah & Air */}
        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          <CardContent className='p-5'>
            <div className='flex items-center justify-between'>
              <span className='text-xs font-medium text-muted-foreground'>pH Tanah & Air</span>
              {dashboard?.dose_locked ? (
                <Badge variant='destructive' className='gap-1 rounded-full text-[10px]'>
                  <Lock className='size-2.5' />
                  Dosis Terkunci
                </Badge>
              ) : (
                <Badge variant='secondary' className='rounded-full text-[10px] font-medium capitalize'>
                  {metrics?.soil_ph_source ?? 'Terukur'}
                </Badge>
              )}
            </div>

            <div className='mt-2.5 space-y-2'>
              {dashboardLoading ? (
                <Skeleton className='h-14 w-full' />
              ) : (
                <>
                  <PhGauge value={metrics?.soil_ph ?? null} targetPh={activePlot.target_ph} />
                  {dashboard?.dose_locked && (
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => setPhModalOpen(true)}
                      className='h-7 w-full rounded-full border-red-200 bg-red-50/70 text-[11px] text-red-700 hover:bg-red-100'
                    >
                      <FlaskConical className='mr-1.5 size-3' />
                      Input pH Manual
                    </Button>
                  )}
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* KPI 3: Tingkat Risiko & Alerts */}
        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          <CardContent className='p-5'>
            <div className='flex items-center justify-between'>
              <div className='flex items-center gap-2'>
                <span
                  className={cn(
                    'flex size-8 items-center justify-center rounded-lg',
                    riskStatus === 'critical'
                      ? 'bg-red-50 text-red-600 dark:bg-red-950/50'
                      : riskStatus === 'warning'
                        ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50'
                        : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50'
                  )}
                >
                  {riskStatus === 'optimal' ? (
                    <CheckCircle2 className='size-4' />
                  ) : (
                    <AlertTriangle className='size-4' />
                  )}
                </span>
                <span className='text-xs font-medium text-muted-foreground'>Tingkat Risiko</span>
              </div>
              <Link
                to='/peta'
                className='inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-foreground'
              >
                Kelola
                <ArrowUpRight className='size-3' />
              </Link>
            </div>

            {dashboardLoading ? (
              <Skeleton className='mt-4 h-12 w-full' />
            ) : (
              <div className='mt-3'>
                <p className='text-2xl font-semibold tracking-tight'>
                  {riskStatus === 'critical' ? 'Kritis' : riskStatus === 'warning' ? 'Sedang' : 'Optimal'}
                </p>
                <p className='mt-0.5 text-xs text-muted-foreground tabular-nums'>
                  {openAlerts.length} peringatan aktif pada blok ini
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* KPI 4: Kolaborasi PT Pertanian */}
        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          <CardContent className='p-5'>
            <div className='flex items-center justify-between'>
              <div className='flex items-center gap-2'>
                <span className='flex size-8 items-center justify-center rounded-lg bg-muted text-[#10B981]'>
                  <Handshake className='size-4' />
                </span>
                <span className='text-xs font-medium text-muted-foreground'>Kolaborasi Mitra</span>
              </div>
              <Link
                to='/kolaborasi'
                className='inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-foreground'
              >
                Chat
                <ArrowUpRight className='size-3' />
              </Link>
            </div>

            <div className='mt-3'>
              <p className='truncate text-base font-semibold text-foreground'>
                {activePlot.company?.name ?? 'PT Pertanian Mitra'}
              </p>
              <p className='mt-0.5 text-xs text-muted-foreground'>
                {upcomingVisit
                  ? `Kunjungan: ${upcomingVisit.status === 'scheduled' && upcomingVisit.scheduled_at ? new Date(upcomingVisit.scheduled_at).toLocaleDateString('id-ID') : 'Menunggu jadwal'}`
                  : 'Belum ada jadwal kunjungan'}
              </p>
              <div className='mt-2'>
                <Badge variant='secondary' className='rounded-full text-[11px] font-medium'>
                  {pendingTasks.length} tugas aktif
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ROW 2: 60% GIS Map / 40% Collaboration Panel */}
      <div className='grid gap-5 lg:grid-cols-12'>
        {/* Left: GIS Map */}
        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:col-span-7'>
          <CardHeader className='flex flex-row items-center justify-between pb-3'>
            <div>
              <CardTitle className='text-base font-semibold'>Peta Interaktif & Warning System</CardTitle>
              <CardDescription className='text-xs'>
                {activePlot.plot_name} • {Number(activePlot.area_hectares).toFixed(2)} Ha • Tanah{' '}
                {activePlot.soil_type}
              </CardDescription>
            </div>
            <Link to='/peta'>
              <Button variant='outline' size='sm' className='h-8 rounded-full px-3 text-xs'>
                Layar Penuh
                <ArrowUpRight className='ml-1 size-3.5' />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <DashboardMiniMap
              plots={plots}
              activePlot={activePlot}
              devices={devices}
              alerts={openAlerts}
              onSelectPlot={publicId => setActivePlotPublicId(publicId)}
            />
          </CardContent>
        </Card>

        {/* Right: Collaboration & Action Checklist */}
        <Card className='flex flex-col rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:col-span-5'>
          <CardHeader className='pb-3'>
            <CardTitle className='text-base font-semibold'>Panduan Aksi & Kolaborasi</CardTitle>
            <CardDescription className='text-xs'>
              Tindakan agronomi harian dan pendampingan agronomis PT Pertanian.
            </CardDescription>
          </CardHeader>
          <CardContent className='flex flex-1 flex-col justify-between gap-4'>
            <div className='space-y-2.5'>
              {pendingTasks.length === 0 ? (
                <div className='rounded-xl border border-dashed p-5 text-center text-xs text-muted-foreground'>
                  Semua tugas harian telah selesai. Tidak ada tindakan mendesak.
                </div>
              ) : (
                pendingTasks.slice(0, 4).map(task => {
                  const isDone = task.status === 'completed'

                  return (
                    <div
                      key={task.id}
                      className='flex items-start gap-3 rounded-xl border border-border/80 bg-muted/20 p-3.5 transition hover:bg-muted/40'
                    >
                      <Checkbox
                        checked={isDone}
                        onCheckedChange={checked =>
                          toggleTaskMutation.mutate({
                            taskId: task.id,
                            completed: Boolean(checked)
                          })
                        }
                        className='mt-0.5'
                      />
                      <div className='min-w-0 flex-1'>
                        <div className='flex items-start justify-between gap-2'>
                          <p className={cn('text-xs font-semibold', isDone && 'line-through opacity-60')}>
                            {task.title}
                          </p>
                          <Badge
                            variant='outline'
                            className={cn(
                              'shrink-0 rounded-full text-[10px] capitalize',
                              task.priority === 'urgent' || task.priority === 'high'
                                ? 'border-red-200 bg-red-50 text-red-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                            )}
                          >
                            {task.priority}
                          </Badge>
                        </div>
                        {task.condition_detected && (
                          <p className='mt-1 text-[11px] text-muted-foreground'>
                            <strong className='text-foreground/80'>Kondisi:</strong> {task.condition_detected}
                          </p>
                        )}
                        {task.crop_impact && (
                          <p className='text-[11px] text-muted-foreground'>
                            <strong className='text-foreground/80'>Dampak:</strong> {task.crop_impact}
                          </p>
                        )}
                        {task.exact_action && (
                          <p className='mt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400'>
                            Aksi: {task.exact_action}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className='space-y-3'>
              <div className='rounded-xl border border-border bg-muted/30 p-3.5'>
                <div className='flex items-center justify-between'>
                  <div className='flex items-center gap-2'>
                    <MessageSquare className='size-4 text-[#10B981]' />
                    <span className='text-xs font-semibold'>Konsultasi Agronomis</span>
                  </div>
                  <span className='inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600'>
                    <span className='size-1.5 rounded-full bg-[#10B981]' /> Online
                  </span>
                </div>
                <p className='mt-1.5 text-xs text-muted-foreground'>
                  Kirim foto daun untuk Pra-Diagnosa AI + validasi agronomis beserta snapshot sensor terkini.
                </p>
                <Link to='/kolaborasi' className='mt-2.5 inline-block'>
                  <Button variant='outline' size='sm' className='h-8 rounded-full px-3.5 text-xs'>
                    Buka Ruang Konsultasi
                  </Button>
                </Link>
              </div>

              <Button
                onClick={() => setVisitModalOpen(true)}
                className='h-10 w-full rounded-full bg-zinc-950 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950 dark:hover:bg-emerald-400'
              >
                <CalendarPlus className='mr-2 size-4' />
                Ajukan Kunjungan Lapangan PT Pertanian
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ROW 3: 50% Crop Recommendations / 50% Seasonal Calendar */}
      <div className='grid gap-5 lg:grid-cols-2'>
        {/* Left: Crop Match Engine */}
        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          <CardHeader className='flex flex-row items-center justify-between pb-3'>
            <div>
              <CardTitle className='text-base font-semibold'>Rekomendasi Tanaman</CardTitle>
              <CardDescription className='text-xs'>
                3 komoditas paling cocok untuk pH tanah & fase musim blok ini
              </CardDescription>
            </div>
            <Link to='/rekomendasi'>
              <Button variant='ghost' size='sm' className='h-8 rounded-full px-3 text-xs text-muted-foreground'>
                Kalkulator
                <ArrowUpRight className='ml-1 size-3.5' />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {cropRecs.length === 0 ? (
              <div className='flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-6 text-center'>
                <p className='text-xs text-muted-foreground'>
                  Belum ada hasil pencocokan tanaman untuk kondisi pH & musim saat ini.
                </p>
                <Button
                  size='sm'
                  disabled={runCropMatchMutation.isPending}
                  onClick={() => runCropMatchMutation.mutate()}
                  className='h-8 rounded-full bg-zinc-950 px-4 text-xs text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950'
                >
                  {runCropMatchMutation.isPending ? (
                    <Loader2 className='mr-1.5 size-3.5 animate-spin' />
                  ) : (
                    <Sparkles className='mr-1.5 size-3.5' />
                  )}
                  Hitung Crop Match Sekarang
                </Button>
              </div>
            ) : (
              <div className='grid gap-3 sm:grid-cols-3'>
                {cropRecs.slice(0, 3).map(rec => (
                  <div
                    key={rec.id}
                    className='rounded-xl border border-border/80 bg-muted/20 p-3.5 transition hover:border-foreground/30'
                  >
                    <div className='flex items-center justify-between gap-1'>
                      <Sprout className='size-4 text-[#10B981]' />
                      <Badge variant='secondary' className='rounded-full text-[10px] font-semibold tabular-nums'>
                        {Math.round(Number(rec.match_score_pct))}% Cocok
                      </Badge>
                    </div>
                    <p className='mt-2.5 text-sm font-semibold'>{rec.crop?.name ?? `Tanaman #${rec.crop_id}`}</p>
                    {rec.crop && (
                      <p className='mt-0.5 text-[11px] text-muted-foreground tabular-nums'>
                        pH {rec.crop.min_ph} – {rec.crop.max_ph}
                      </p>
                    )}
                    <p className='mt-1 line-clamp-2 text-[11px] text-muted-foreground'>
                      {rec.reason ?? `Musim ideal: ${rec.crop?.preferred_season ?? 'Semua musim'}`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Seasonal Calendar + 48h Rain Forecast */}
        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          <CardHeader className='flex flex-row items-center justify-between pb-3'>
            <div>
              <CardTitle className='text-base font-semibold'>Kalender Aksi Musiman</CardTitle>
              <CardDescription className='text-xs'>
                {calendar?.active_cycle
                  ? `${calendar.active_cycle.crop?.name ?? 'Tanaman'} • Est. panen ${
                      calendar.active_cycle.estimated_harvest_date
                        ? new Date(calendar.active_cycle.estimated_harvest_date).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })
                        : '—'
                    }`
                  : 'Belum ada siklus tanam aktif pada blok ini'}
              </CardDescription>
            </div>
            <Link to='/kalender'>
              <Button variant='ghost' size='sm' className='h-8 rounded-full px-3 text-xs text-muted-foreground'>
                Kelola
                <ArrowUpRight className='ml-1 size-3.5' />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid grid-cols-4 gap-2.5'>
              {PHASE_STEPS.map((step, idx) => {
                const done = calendar?.active_cycle && idx < currentPhaseIndex
                const active = calendar?.active_cycle && idx === currentPhaseIndex

                return (
                  <div key={step.key} className='space-y-1.5 text-center'>
                    <div
                      className={cn(
                        'h-2 w-full rounded-full transition-colors',
                        done ? 'bg-[#10B981]' : active ? 'bg-amber-400' : 'bg-zinc-200 dark:bg-zinc-800'
                      )}
                    />
                    <p className='text-[11px] font-semibold'>{step.label}</p>
                    <p className='text-[10px] text-muted-foreground'>
                      {done ? 'Selesai' : active ? 'Berjalan' : 'Berikutnya'}
                    </p>
                  </div>
                )
              })}
            </div>

            <div className='h-28 w-full'>
              {rainfallChartData.length > 0 ? (
                <ResponsiveContainer width='100%' height='100%'>
                  <AreaChart data={rainfallChartData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                    <XAxis dataKey='time' tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area
                      type='monotone'
                      dataKey='rain'
                      name='Peluang Hujan (%)'
                      stroke='#0EA5E9'
                      fill='#0EA5E9'
                      fillOpacity={0.16}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className='flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-3 text-center'>
                  <p className='text-xs text-muted-foreground'>Prakiraan hujan 48 jam belum dimuat.</p>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={syncWeatherMutation.isPending}
                    onClick={() => syncWeatherMutation.mutate()}
                    className='h-7 rounded-full px-3 text-xs'
                  >
                    <RefreshCw className={cn('mr-1.5 size-3', syncWeatherMutation.isPending && 'animate-spin')} />
                    Sinkronkan Cuaca 48 Jam
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      <ManualPhModal
        open={phModalOpen}
        onOpenChange={setPhModalOpen}
        plotPublicId={activePlot.public_id}
        plotName={activePlot.plot_name}
      />

      <RequestVisitModal
        open={visitModalOpen}
        onOpenChange={setVisitModalOpen}
        plotId={activePlot.id}
        plotName={activePlot.plot_name}
      />
    </div>
  )
}
