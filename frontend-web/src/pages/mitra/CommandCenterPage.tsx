import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, MapPin, MessageSquare, ShieldAlert } from 'lucide-react'

import DashboardMiniMap from '@/components/map/DashboardMiniMap'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { companyApi } from '@/lib/api/endpoints'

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
      {/* KPI Row */}
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        <Card className='rounded-xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Blok Mitra (Consent Aktif)</CardTitle>
            <MapPin className='size-4 text-[#10B981]' />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className='h-10 w-24' />
            ) : (
              <>
                <p className='text-2xl font-bold'>{kpis?.total_consented_plots ?? 0} Blok</p>
                <p className='text-xs text-muted-foreground'>
                  Total Luas: {Number(kpis?.total_area_hectares ?? 0).toFixed(2)} Ha
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className='rounded-xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Blok Kritis / Peringatan</CardTitle>
            <ShieldAlert className='size-4 text-red-500' />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className='h-10 w-24' />
            ) : (
              <>
                <p className='text-2xl font-bold text-red-600'>
                  {kpis?.critical_plots ?? 0}{' '}
                  <span className='text-base font-medium text-amber-600'>/ {kpis?.warning_plots ?? 0}</span>
                </p>
                <p className='text-xs text-muted-foreground'>Optimal: {kpis?.optimal_plots ?? 0} blok</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className='rounded-xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Alerts Terbuka</CardTitle>
            <AlertTriangle className='size-4 text-amber-500' />
          </CardHeader>
          <CardContent>
            <p className='text-2xl font-bold'>{kpis?.open_alerts ?? 0}</p>
            <p className='text-xs text-muted-foreground'>Membutuhkan pantauan agronomis</p>
          </CardContent>
        </Card>

        <Card className='rounded-xl border-border/80'>
          <CardHeader className='flex flex-row items-center justify-between pb-2'>
            <CardTitle className='text-xs font-semibold text-muted-foreground'>Konsultasi Aktif</CardTitle>
            <MessageSquare className='size-4 text-sky-500' />
          </CardHeader>
          <CardContent>
            <p className='text-2xl font-bold'>{kpis?.open_consultations ?? 0}</p>
            <p className='text-xs text-muted-foreground'>Sesi tanya jawab petani terbuka</p>
          </CardContent>
        </Card>
      </div>

      {/* Map + Live Incident Feed */}
      <div className='grid gap-5 lg:grid-cols-12'>
        <Card className='rounded-xl border-border/80 lg:col-span-7'>
          <CardHeader>
            <CardTitle className='text-base'>Peta Multi-Lahan Mitra (Strict Consent Filter)</CardTitle>
            <CardDescription className='text-xs'>
              Hanya menampilkan blok lahan petani dengan status kemitraan <strong>Active</strong> dan{' '}
              <strong>data_sharing_consent = true</strong>.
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

        <Card className='rounded-xl border-border/80 lg:col-span-5'>
          <CardHeader>
            <CardTitle className='text-base'>Live Incident Feed</CardTitle>
            <CardDescription className='text-xs'>Peringatan real-time pada blok lahan mitra binaan.</CardDescription>
          </CardHeader>
          <CardContent className='max-h-[450px] space-y-3 overflow-y-auto'>
            {incidents.length === 0 ? (
              <div className='flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-xs text-muted-foreground'>
                <CheckCircle2 className='size-6 text-emerald-500' />
                Tidak ada insiden terbuka pada seluruh lahan mitra.
              </div>
            ) : (
              incidents.map(inc => (
                <div key={inc.public_id} className='rounded-xl border p-3 text-xs'>
                  <div className='flex items-center justify-between'>
                    <Badge
                      variant='outline'
                      className={
                        inc.severity === 'critical'
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-amber-300 bg-amber-50 text-amber-700'
                      }
                    >
                      {inc.alert_type}
                    </Badge>
                    <span className='text-[10px] text-muted-foreground'>{inc.land_plot?.plot_name}</span>
                  </div>
                  <p className='mt-1.5 font-semibold'>{inc.title ?? inc.alert_type}</p>
                  {(inc.description || inc.message) && (
                    <p className='mt-0.5 text-muted-foreground'>{inc.description ?? inc.message}</p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
