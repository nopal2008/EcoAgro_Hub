import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Check, CheckCheck, Loader2, MapPin, Plus } from 'lucide-react'
import { toast } from 'sonner'

import InteractiveGeomanMap from '@/components/map/InteractiveGeomanMap'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { alertApi, plotApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/auth'
import type { GeoJsonPolygon } from '@/types/api'

export default function PetaPage() {
  const queryClient = useQueryClient()
  const { activePlotPublicId, setActivePlotPublicId } = useAuthStore()

  const [alertFilter, setAlertFilter] = useState<'open' | 'acknowledged' | 'resolved' | ''>('open')
  const [drawnPolygon, setDrawnPolygon] = useState<GeoJsonPolygon | null>(null)
  const [plotName, setPlotName] = useState('')
  const [soilType, setSoilType] = useState('loam')
  const [targetPh, setTargetPh] = useState('6.4')
  const [selectedFarmId, setSelectedFarmId] = useState('')
  const [newFarmName, setNewFarmName] = useState('')

  const { data: plots = [] } = useQuery({
    queryKey: ['plots'],
    queryFn: plotApi.listPlots
  })

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: plotApi.listFarms
  })

  const { data: alerts = [], isLoading: alertsLoading } = useQuery({
    queryKey: ['alerts', alertFilter],
    queryFn: () => alertApi.list(alertFilter ? { state: alertFilter } : undefined)
  })

  const createFarmMutation = useMutation({
    mutationFn: () => plotApi.createFarm({ name: newFarmName }),
    onSuccess: farm => {
      toast.success(`Kebun "${farm.name}" berhasil dibuat`)
      setNewFarmName('')
      setSelectedFarmId(farm.public_id)
      queryClient.invalidateQueries({ queryKey: ['farms'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const createPlotMutation = useMutation({
    mutationFn: () => {
      const farmPublicId = selectedFarmId || farms[0]?.public_id

      if (!farmPublicId) {
        throw new Error('Buat atau pilih kebun terlebih dahulu.')
      }

      if (!drawnPolygon) {
        throw new Error('Gambar poligon blok lahan pada peta terlebih dahulu.')
      }

      return plotApi.createFarmPlot(farmPublicId, {
        name: plotName,
        geometry: drawnPolygon,
        soil_type: soilType,
        target_ph: parseFloat(targetPh)
      })
    },
    onSuccess: created => {
      toast.success(
        `Blok "${created.plot_name}" berhasil disimpan! Luas lahan terhitung: ${Number(created.area_hectares).toFixed(2)} Ha.`
      )
      setPlotName('')
      setDrawnPolygon(null)
      setActivePlotPublicId(created.public_id)
      queryClient.invalidateQueries({ queryKey: ['plots'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const ackMutation = useMutation({
    mutationFn: (publicId: string) => alertApi.acknowledge(publicId),
    onSuccess: () => {
      toast.success('Peringatan ditandai sudah dicek')
      queryClient.invalidateQueries({ queryKey: ['alerts'] })
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const resolveMutation = useMutation({
    mutationFn: (publicId: string) => alertApi.resolve(publicId),
    onSuccess: () => {
      toast.success('Peringatan selesai ditangani & kondisi blok diperbarui!')
      queryClient.invalidateQueries({ queryKey: ['alerts'] })
      queryClient.invalidateQueries({ queryKey: ['plots'] })
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  return (
    <div className='grid gap-5 lg:grid-cols-12'>
      {/* Left 8 cols: Full Map + Polygon Save Form */}
      <div className='space-y-5 lg:col-span-8'>
        <Card className='rounded-xl border-border/80'>
          <CardHeader className='pb-3'>
            <CardTitle className='flex items-center gap-2 text-base font-bold'>
              <MapPin className='size-4 text-[#10B981]' />
              Peta Lahan &amp; Gambar Batas Blok
            </CardTitle>
            <CardDescription className='text-sm'>
              Gunakan alat gambar di sisi kiri atas peta untuk menandai batas lahan baru. Luas lahan (hektare) akan
              dihitung otomatis.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <InteractiveGeomanMap
              plots={plots}
              activePlotPublicId={activePlotPublicId}
              onSelectPlot={id => setActivePlotPublicId(id)}
              onPolygonCreated={poly => {
                setDrawnPolygon(poly)
                toast.info('Poligon berhasil digambar! Lengkapi detail blok di bawah untuk menyimpannya.')
              }}
            />

            {/* Save Drawn Plot Form */}
            <div className='rounded-xl border border-border bg-muted/20 p-4'>
              <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
                <h3 className='text-sm font-semibold'>Simpan Blok Lahan Baru</h3>
                <Badge variant={drawnPolygon ? 'default' : 'outline'} className={drawnPolygon ? 'bg-[#10B981]' : ''}>
                  {drawnPolygon
                    ? `Batas Lahan Siap (${drawnPolygon.coordinates[0]?.length ?? 0} titik)`
                    : 'Belum ada batas lahan digambar'}
                </Badge>
              </div>

              {farms.length === 0 ? (
                <div className='flex gap-2'>
                  <Input
                    placeholder='Nama Kebun Baru (cth: Kebun Sukamaju)'
                    value={newFarmName}
                    onChange={e => setNewFarmName(e.target.value)}
                  />
                  <Button
                    type='button'
                    disabled={!newFarmName.trim() || createFarmMutation.isPending}
                    onClick={() => createFarmMutation.mutate()}
                    className='bg-[#10B981] text-white hover:bg-[#059669]'
                  >
                    <Plus className='mr-1.5 size-4' />
                    Buat Kebun
                  </Button>
                </div>
              ) : (
                <form
                  onSubmit={e => {
                    e.preventDefault()
                    createPlotMutation.mutate()
                  }}
                  className='grid gap-3 sm:grid-cols-2 md:grid-cols-4'
                >
                  <div className='space-y-1'>
                    <Label className='text-xs'>Kebun</Label>
                    <select
                      value={selectedFarmId || farms[0]?.public_id || ''}
                      onChange={e => setSelectedFarmId(e.target.value)}
                      className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
                    >
                      {farms.map(f => (
                        <option key={f.public_id} value={f.public_id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className='space-y-1'>
                    <Label className='text-xs'>Nama Blok</Label>
                    <Input
                      required
                      placeholder='Blok D - Timur'
                      value={plotName}
                      onChange={e => setPlotName(e.target.value)}
                      className='h-9 text-xs'
                    />
                  </div>

                  <div className='space-y-1'>
                    <Label className='text-xs'>Jenis Tanah</Label>
                    <select
                      value={soilType}
                      onChange={e => setSoilType(e.target.value)}
                      className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
                    >
                      <option value='loam'>Lempung (Loam)</option>
                      <option value='clay'>Liat (Clay)</option>
                      <option value='sandy'>Berpasir (Sandy)</option>
                      <option value='peat'>Gambut (Peat)</option>
                    </select>
                  </div>

                  <div className='space-y-1'>
                    <Label className='text-xs'>Target pH</Label>
                    <Input
                      type='number'
                      step='0.1'
                      min='3'
                      max='9'
                      value={targetPh}
                      onChange={e => setTargetPh(e.target.value)}
                      className='h-9 text-xs'
                    />
                  </div>

                  <div className='sm:col-span-2 md:col-span-4'>
                    <Button
                      type='submit'
                      disabled={!drawnPolygon || !plotName.trim() || createPlotMutation.isPending}
                      className='w-full bg-[#10B981] text-white hover:bg-[#059669]'
                    >
                      {createPlotMutation.isPending && <Loader2 className='mr-2 size-4 animate-spin' />}
                      Simpan Blok Lahan Baru
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Right 4 cols: Alerts Panel */}
      <Card className='rounded-xl border-border/80 lg:col-span-4'>
        <CardHeader className='pb-3'>
          <CardTitle className='flex items-center gap-2 text-base font-bold'>
            <AlertTriangle className='size-4 text-amber-500' />
            Peringatan Kondisi Lahan
          </CardTitle>
          <div className='flex flex-wrap gap-1.5 pt-2'>
            {[
              { value: 'open' as const, label: 'Aktif' },
              { value: 'acknowledged' as const, label: 'Diketahui' },
              { value: 'resolved' as const, label: 'Selesai' },
              { value: '' as const, label: 'Semua' }
            ].map(tab => (
              <button
                key={tab.label}
                type='button'
                onClick={() => setAlertFilter(tab.value)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium transition',
                  alertFilter === tab.value
                    ? 'bg-[#10B981] text-white'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className='space-y-3'>
          {alertsLoading ? (
            <Skeleton className='h-40 w-full' />
          ) : alerts.length === 0 ? (
            <div className='rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground'>
              Tidak ada peringatan pada kategori ini.
            </div>
          ) : (
            alerts.map(alert => {
              const typeLabels: Record<string, string> = {
                pest_risk: 'Risiko Hama / Penyakit',
                acid_soil: 'Tanah Terlalu Asam',
                spray_drift: 'Angin Terlalu Kencang',
                wash_off: 'Peluang Hujan Tinggi',
                drought: 'Lahan Kekeringan',
                flood: 'Risiko Genangan Air',
                sensor_offline: 'Alat Sensor Mati'
              }
              const stateLabels: Record<string, string> = {
                open: 'Aktif',
                acknowledged: 'Sudah Dicek',
                resolved: 'Selesai'
              }
              const friendlyType = typeLabels[alert.alert_type] ?? alert.alert_type.replaceAll('_', ' ')
              const friendlyState = stateLabels[alert.state] ?? alert.state

              return (
                <div key={alert.public_id} className='rounded-xl border border-border p-3.5 text-sm'>
                  <div className='flex items-center justify-between gap-2'>
                    <Badge
                      variant='outline'
                      className={cn(
                        'text-[11px] font-semibold',
                        alert.severity === 'critical'
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-amber-300 bg-amber-50 text-amber-700'
                      )}
                    >
                      {friendlyType}
                    </Badge>
                    <span className='text-xs font-medium text-muted-foreground'>{friendlyState}</span>
                  </div>
                  <p className='mt-2 font-bold text-foreground'>{alert.title ?? friendlyType}</p>
                  {(alert.description || alert.message) && (
                    <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>
                      {alert.description ?? alert.message}
                    </p>
                  )}
                  {alert.land_plot && (
                    <p className='mt-1.5 text-xs text-muted-foreground'>Lahan: {alert.land_plot.plot_name}</p>
                  )}
                  {!alert.is_resolved && (
                    <div className='mt-3 flex gap-2'>
                      {alert.state === 'open' && (
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-8 flex-1 text-xs'
                          disabled={ackMutation.isPending}
                          onClick={() => ackMutation.mutate(alert.public_id)}
                        >
                          <Check className='mr-1 size-3.5' />
                          Sudah Dicek
                        </Button>
                      )}
                      <Button
                        size='sm'
                        className='h-8 flex-1 bg-[#10B981] text-xs text-white hover:bg-[#059669]'
                        disabled={resolveMutation.isPending}
                        onClick={() => resolveMutation.mutate(alert.public_id)}
                      >
                        <CheckCheck className='mr-1 size-3.5' />
                        Tandai Selesai
                      </Button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}
