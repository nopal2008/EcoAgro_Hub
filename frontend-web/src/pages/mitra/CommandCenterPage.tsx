import { Link } from 'react-router-dom'

import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  MessageSquare,
  ShieldAlert,
  Truck
} from 'lucide-react'

import DashboardMiniMap from '@/components/map/DashboardMiniMap'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { companyApi } from '@/lib/api/endpoints'

const ALERT_TYPE_LABELS: Record<string, string> = {
  pest_risk: 'Risiko Hama / Penyakit',
  acid_soil: 'Tanah Terlalu Asam',
  spray_drift: 'Angin Terlalu Kencang',
  wash_off: 'Peluang Hujan Tinggi',
  drought: 'Lahan Kekeringan',
  flood: 'Risiko Genangan Air',
  sensor_offline: 'Alat Sensor Mati'
}

export default function MitraCommandCenterPage() {
  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['company-dashboard'],
    queryFn: companyApi.dashboard
  })

  const { data: plotsGeoJson } = useQuery({
    queryKey: ['company-plots'],
    queryFn: companyApi.plots
  })

  const { data: incidents = [] } = useQuery({
    queryKey: ['company-incidents'],
    queryFn: companyApi.incidents
  })

  const kpis = dashboard?.kpis

  return (
    <div className='space-y-5'>
      {/* Header Ringkas + Pintasan Aksi Harian Agronomis */}
      <div className='flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-5 py-4'>
        <div>
          <p className='text-xs font-medium text-muted-foreground'>Ringkasan Pendampingan Lapangan</p>
          <h2 className='text-lg font-bold text-foreground'>Pusat Pantauan Lahan Mitra Binaan</h2>
          <p className='mt-0.5 text-sm text-muted-foreground'>
            Pantau kondisi lahan petani, tangani peringatan lapangan, dan balas konsultasi dari satu tempat.
          </p>
        </div>
        <div className='flex flex-wrap gap-2'>
          <Link
            to='/mitra/validasi'
            className='inline-flex items-center rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-muted'
          >
            <ClipboardCheck className='mr-1.5 size-4 text-[#10B981]' />
            Persetujuan Agronomi
          </Link>
          <Link
            to='/mitra/konsultasi'
            className='inline-flex items-center rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-muted'
          >
            <MessageSquare className='mr-1.5 size-4 text-sky-500' />
            Balas Konsultasi
          </Link>
          <Link
            to='/mitra/panen'
            className='inline-flex items-center rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-muted'
          >
            <Truck className='mr-1.5 size-4 text-amber-500' />
            Panen &amp; Logistik
          </Link>
        </div>
      </div>

      {/* Baris KPI Utama */}
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        <Card className='rounded-2xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Lahan Mitra Binaan</CardTitle>
            <MapPin className='size-4 text-[#10B981]' />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className='h-10 w-24' />
            ) : (
              <>
                <p className='text-2xl font-bold tabular-nums'>{kpis?.total_consented_plots ?? 0} Blok</p>
                <p className='mt-0.5 text-xs text-muted-foreground'>
                  Total luas: {Number(kpis?.total_area_hectares ?? 0).toFixed(2)} Ha
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className='rounded-2xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Lahan Perlu Perhatian</CardTitle>
            <ShieldAlert className='size-4 text-red-500' />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className='h-10 w-24' />
            ) : (
              <>
                <p className='text-2xl font-bold tabular-nums text-red-600'>
                  {kpis?.critical_plots ?? 0} Kritis{' '}
                  <span className='text-sm font-semibold text-amber-600'>· {kpis?.warning_plots ?? 0} Waspada</span>
                </p>
                <p className='mt-0.5 text-xs text-muted-foreground'>Kondisi aman: {kpis?.optimal_plots ?? 0} blok</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className='rounded-2xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Peringatan Aktif</CardTitle>
            <AlertTriangle className='size-4 text-amber-500' />
          </CardHeader>
          <CardContent>
            <p className='text-2xl font-bold tabular-nums'>{kpis?.open_alerts ?? 0}</p>
            <p className='mt-0.5 text-xs text-muted-foreground'>Membutuhkan pantauan agronomis</p>
          </CardContent>
        </Card>

        <Card className='rounded-2xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Pertanyaan Petani</CardTitle>
            <MessageSquare className='size-4 text-sky-500' />
          </CardHeader>
          <CardContent>
            <div className='flex items-baseline justify-between'>
              <p className='text-2xl font-bold tabular-nums'>{kpis?.open_consultations ?? 0}</p>
              <Link
                to='/mitra/konsultasi'
                className='inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] hover:underline'
              >
                Buka <ArrowRight className='size-3' />
              </Link>
            </div>
            <p className='mt-0.5 text-xs text-muted-foreground'>Sesi konsultasi yang masih aktif</p>
          </CardContent>
        </Card>
      </div>

      {/* Peta Sebaran + Laporan Kendala Lapangan */}
      <div className='grid gap-5 lg:grid-cols-12'>
        <Card className='rounded-2xl border-border/80 lg:col-span-7'>
          <CardHeader>
            <CardTitle className='text-base'>Peta Sebaran Lahan Binaan</CardTitle>
            <CardDescription className='text-sm'>
              Menampilkan blok lahan milik petani yang sudah aktif bermitra dan mengizinkan berbagi data.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DashboardMiniMap
              plots={[]}
              activePlot={null}
              bboxCollection={plotsGeoJson ?? null}
              alerts={incidents}
              heightClass='h-[400px]'
            />
          </CardContent>
        </Card>

        <Card className='rounded-2xl border-border/80 lg:col-span-5'>
          <CardHeader>
            <CardTitle className='text-base'>Laporan Kendala Lapangan</CardTitle>
            <CardDescription className='text-sm'>
              Peringatan terbaru dari lahan petani binaan yang perlu segera diperhatikan.
            </CardDescription>
          </CardHeader>
          <CardContent className='max-h-[450px] space-y-3 overflow-y-auto'>
            {incidents.length === 0 ? (
              <div className='flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground'>
                <CheckCircle2 className='size-7 text-emerald-500' />
                <p className='font-semibold text-foreground'>Semua Lahan Binaan Aman</p>
                <p className='text-xs'>Tidak ada peringatan atau kendala lapangan yang perlu ditangani saat ini.</p>
              </div>
            ) : (
              incidents.map(inc => {
                const friendlyType = ALERT_TYPE_LABELS[inc.alert_type] ?? inc.alert_type.replaceAll('_', ' ')

                return (
                  <div key={inc.public_id} className='rounded-xl border p-3.5 text-sm'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <Badge
                        variant='outline'
                        className={
                          inc.severity === 'critical'
                            ? 'border-red-300 bg-red-50 text-red-700'
                            : 'border-amber-300 bg-amber-50 text-amber-700'
                        }
                      >
                        {friendlyType}
                      </Badge>
                      <span className='text-xs font-medium text-muted-foreground'>{inc.land_plot?.plot_name}</span>
                    </div>
                    <p className='mt-2 font-bold text-foreground'>{inc.title ?? friendlyType}</p>
                    {(inc.description || inc.message) && (
                      <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>
                        {inc.description ?? inc.message}
                      </p>
                    )}
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
