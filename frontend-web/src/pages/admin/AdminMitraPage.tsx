import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, CheckCircle2, Loader2, Plus, Sprout } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { companyApi, partnershipApi, referenceApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'

export default function AdminMitraPage() {
  const queryClient = useQueryClient()

  const [cropName, setCropName] = useState('')
  const [minPh, setMinPh] = useState('5.5')
  const [maxPh, setMaxPh] = useState('6.8')
  const [tempMin, setTempMin] = useState('22')
  const [tempMax, setTempMax] = useState('32')
  const [season, setSeason] = useState('wet')
  const [duration, setDuration] = useState('95')

  const { data: companies = [] } = useQuery({
    queryKey: ['companies', 'all'],
    queryFn: () => partnershipApi.listCompanies(false)
  })

  const { data: crops = [] } = useQuery({
    queryKey: ['crops'],
    queryFn: referenceApi.listCrops
  })

  const verifyMutation = useMutation({
    mutationFn: ({ publicId, isVerified }: { publicId: string; isVerified: boolean }) =>
      companyApi.verifyCompany(publicId, isVerified),
    onSuccess: () => {
      toast.success('Status verifikasi perusahaan mitra diperbarui (audit-logged)!')
      queryClient.invalidateQueries({ queryKey: ['companies'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const createCropMutation = useMutation({
    mutationFn: () =>
      referenceApi.createCrop({
        name: cropName,
        min_ph: parseFloat(minPh),
        max_ph: parseFloat(maxPh),
        optimal_temp_min: parseFloat(tempMin),
        optimal_temp_max: parseFloat(tempMax),
        preferred_season: season,
        growth_duration_days: parseInt(duration, 10),
        season_fits: { dry: 70, transition: 85, wet: 90 }
      }),
    onSuccess: () => {
      toast.success('Master tanaman baru berhasil ditambahkan!')
      setCropName('')
      queryClient.invalidateQueries({ queryKey: ['crops'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  return (
    <div className='grid gap-5 lg:grid-cols-2'>
      {/* Verify Partner Companies */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Building2 className='size-4 text-[#10B981]' />
            Verifikasi Perusahaan Mitra PT Pertanian
          </CardTitle>
          <CardDescription className='text-xs'>
            Perusahaan terverifikasi akan tampil pada daftar mitra pilihan petani.
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-3'>
          {companies.map(c => (
            <div key={c.public_id} className='flex items-center justify-between gap-3 rounded-xl border p-3.5 text-xs'>
              <div>
                <p className='text-sm font-bold'>{c.name}</p>
                <p className='text-muted-foreground'>{c.contact_email ?? c.address ?? c.public_id}</p>
              </div>
              <div className='flex items-center gap-2'>
                <Badge className={c.is_verified ? 'bg-emerald-500/15 text-emerald-700' : 'bg-amber-500/15 text-amber-700'}>
                  {c.is_verified ? 'Terverifikasi' : 'Belum'}
                </Badge>
                <Button
                  size='sm'
                  variant='outline'
                  disabled={verifyMutation.isPending}
                  onClick={() => verifyMutation.mutate({ publicId: c.public_id, isVerified: !c.is_verified })}
                  className='h-8 text-xs'
                >
                  <CheckCircle2 className='mr-1 size-3.5' />
                  {c.is_verified ? 'Cabut' : 'Verifikasi'}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Add Master Crop */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Sprout className='size-4 text-[#10B981]' />
            Tambah Referensi Master Tanaman ({crops.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={e => {
              e.preventDefault()
              createCropMutation.mutate()
            }}
            className='space-y-3'
          >
            <div className='space-y-1'>
              <Label className='text-xs'>Nama Komoditas</Label>
              <Input required value={cropName} onChange={e => setCropName(e.target.value)} placeholder='Cabai Rawit' />
            </div>
            <div className='grid grid-cols-2 gap-3'>
              <div className='space-y-1'>
                <Label className='text-xs'>pH Min</Label>
                <Input type='number' step='0.1' value={minPh} onChange={e => setMinPh(e.target.value)} />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>pH Max</Label>
                <Input type='number' step='0.1' value={maxPh} onChange={e => setMaxPh(e.target.value)} />
              </div>
            </div>
            <div className='grid grid-cols-2 gap-3'>
              <div className='space-y-1'>
                <Label className='text-xs'>Suhu Min (°C)</Label>
                <Input type='number' value={tempMin} onChange={e => setTempMin(e.target.value)} />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>Suhu Max (°C)</Label>
                <Input type='number' value={tempMax} onChange={e => setTempMax(e.target.value)} />
              </div>
            </div>
            <div className='grid grid-cols-2 gap-3'>
              <div className='space-y-1'>
                <Label className='text-xs'>Musim Ideal</Label>
                <select
                  value={season}
                  onChange={e => setSeason(e.target.value)}
                  className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
                >
                  <option value='wet'>Penghujan (wet)</option>
                  <option value='dry'>Kemarau (dry)</option>
                  <option value='transition'>Pancaroba (transition)</option>
                </select>
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>Durasi Tanam (Hari)</Label>
                <Input type='number' value={duration} onChange={e => setDuration(e.target.value)} />
              </div>
            </div>
            <Button
              type='submit'
              disabled={createCropMutation.isPending}
              className='w-full bg-[#10B981] text-white hover:bg-[#059669]'
            >
              {createCropMutation.isPending ? (
                <Loader2 className='mr-2 size-4 animate-spin' />
              ) : (
                <Plus className='mr-2 size-4' />
              )}
              Simpan Master Tanaman
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
