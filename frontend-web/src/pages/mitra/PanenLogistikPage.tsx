import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, TrendingUp, Truck } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { companyApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'

export default function MitraPanenLogistikPage() {
  const queryClient = useQueryClient()
  const [selectedCycleId, setSelectedCycleId] = useState('')
  const [jobType, setJobType] = useState<'lime_delivery' | 'fertilizer_delivery' | 'harvest_pickup'>('lime_delivery')

  const [scheduledAt, setScheduledAt] = useState(() =>
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 16)
  )

  const [quantity, setQuantity] = useState('500')
  const [unit, setUnit] = useState('kg')
  const [note, setNote] = useState('')

  const { data: forecast = [] } = useQuery({
    queryKey: ['harvest-forecast'],
    queryFn: companyApi.harvestForecast
  })

  const createLogisticsMutation = useMutation({
    mutationFn: () =>
      companyApi.createLogisticsJob({
        crop_cycle_id: selectedCycleId || forecast[0]?.cycle_public_id,
        job_type: jobType,
        scheduled_at: new Date(scheduledAt).toISOString(),
        quantity: quantity ? parseFloat(quantity) : undefined,
        unit: unit || undefined,
        note: note || undefined
      }),
    onSuccess: () => {
      toast.success('Jadwal logistik PT Pertanian berhasil dibuat!')
      setNote('')
      queryClient.invalidateQueries({ queryKey: ['harvest-forecast'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  return (
    <div className='space-y-5'>
      {/* Harvest Forecast Table */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <TrendingUp className='size-4 text-[#10B981]' />
            Perkiraan Panen Lahan Binaan
          </CardTitle>
          <CardDescription className='text-sm'>
            Pantau jadwal perkiraan panen, hasil panen, dan tingkat kehijauan tanaman (NDVI) pada lahan petani binaan.
          </CardDescription>
        </CardHeader>
        <CardContent className='overflow-x-auto'>
          <table className='w-full text-left text-xs'>
            <thead className='border-b text-muted-foreground'>
              <tr>
                <th className='pb-2.5 pr-4'>Petani &amp; Lahan</th>
                <th className='pb-2.5 pr-4'>Tanaman</th>
                <th className='pb-2.5 pr-4'>Tahap Saat Ini</th>
                <th className='pb-2.5 pr-4'>Perkiraan Panen</th>
                <th className='pb-2.5 pr-4'>Perkiraan Hasil</th>
                <th className='pb-2.5 pr-4'>Kehijauan (NDVI)</th>
                <th className='pb-2.5'>Jadwal Logistik</th>
              </tr>
            </thead>
            <tbody className='divide-y'>
              {forecast.length === 0 ? (
                <tr>
                  <td colSpan={7} className='py-8 text-center text-muted-foreground'>
                    Belum ada siklus tanam aktif pada blok mitra.
                  </td>
                </tr>
              ) : (
                forecast.map(row => (
                  <tr key={row.cycle_public_id}>
                    <td className='py-3 pr-4'>
                      <p className='font-semibold'>{row.farmer_name ?? '—'}</p>
                      <p className='text-muted-foreground'>{row.plot_name ?? '—'}</p>
                    </td>
                    <td className='py-3 pr-4 font-medium'>{row.crop_name ?? '—'}</td>
                    <td className='py-3 pr-4'>
                      <Badge variant='outline'>
                        {row.current_phase === 'tillage'
                          ? 'Olah Tanah'
                          : row.current_phase === 'planting'
                            ? 'Penanaman'
                            : row.current_phase === 'maintenance'
                              ? 'Perawatan'
                              : row.current_phase === 'harvest'
                                ? 'Panen'
                                : row.current_phase}
                      </Badge>
                    </td>
                    <td className='py-3 pr-4'>
                      {row.estimated_harvest_date
                        ? new Date(row.estimated_harvest_date).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })
                        : '—'}
                    </td>
                    <td className='py-3 pr-4'>
                      {row.estimated_yield_tons !== null ? (
                        <span className='font-semibold'>{row.estimated_yield_tons} ton</span>
                      ) : (
                        <span className='text-muted-foreground'>Belum tersedia</span>
                      )}
                    </td>
                    <td className='py-3 pr-4'>
                      {row.ndvi_index !== null ? (
                        <span>{row.ndvi_index}</span>
                      ) : (
                        <span className='text-muted-foreground'>Belum tersedia</span>
                      )}
                    </td>
                    <td className='py-3'>{row.logistics_jobs_count} jadwal</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Create Logistics Job */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Truck className='size-4 text-[#10B981]' />
            Buat Jadwal Pengiriman / Penjemputan Logistik
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={e => {
              e.preventDefault()
              createLogisticsMutation.mutate()
            }}
            className='grid gap-3 sm:grid-cols-2 lg:grid-cols-5'
          >
            <div className='space-y-1'>
              <Label className='text-xs'>Siklus Blok</Label>
              <select
                value={selectedCycleId || forecast[0]?.cycle_public_id || ''}
                onChange={e => setSelectedCycleId(e.target.value)}
                className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
              >
                {forecast.map(r => (
                  <option key={r.cycle_public_id} value={r.cycle_public_id}>
                    {r.plot_name} ({r.crop_name})
                  </option>
                ))}
              </select>
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>Jenis Logistik</Label>
              <select
                value={jobType}
                onChange={e => setJobType(e.target.value as 'lime_delivery' | 'fertilizer_delivery' | 'harvest_pickup')}
                className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
              >
                <option value='lime_delivery'>Pengiriman Dolomit</option>
                <option value='fertilizer_delivery'>Pengiriman Pupuk</option>
                <option value='harvest_pickup'>Penjemputan Panen</option>
              </select>
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>Jadwal</Label>
              <Input
                type='datetime-local'
                value={scheduledAt}
                onChange={e => setScheduledAt(e.target.value)}
                className='h-9 text-xs'
              />
            </div>
            <div className='grid grid-cols-2 gap-2'>
              <div className='space-y-1'>
                <Label className='text-xs'>Jumlah</Label>
                <Input value={quantity} onChange={e => setQuantity(e.target.value)} className='h-9 text-xs' />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>Satuan</Label>
                <Input value={unit} onChange={e => setUnit(e.target.value)} className='h-9 text-xs' />
              </div>
            </div>
            <div className='flex items-end'>
              <Button
                type='submit'
                disabled={forecast.length === 0 || createLogisticsMutation.isPending}
                className='h-9 w-full bg-[#10B981] text-xs text-white hover:bg-[#059669]'
              >
                {createLogisticsMutation.isPending ? (
                  <Loader2 className='mr-1.5 size-3.5 animate-spin' />
                ) : (
                  <Plus className='mr-1.5 size-3.5' />
                )}
                Buat Jadwal
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
