import { useMemo, useState } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Calculator,
  Droplets,
  FlaskConical,
  Loader2,
  Lock,
  Sprout,
  TrendingUp,
  Wind
} from 'lucide-react'
import { toast } from 'sonner'

import { ManualPhModal } from '@/components/dashboard/ManualPhModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { decisionApi, plotApi, referenceApi } from '@/lib/api/endpoints'
import { ApiProblemError, parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'

function ResultSummary({ data }: { data: Record<string, unknown> }) {
  const output = (data.output ?? data.result ?? data) as Record<string, unknown>
  const entries = Object.entries(output).filter(
    ([, val]) => val !== null && val !== undefined && typeof val !== 'object'
  )

  return (
    <div className='space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20'>
      {entries.length > 0 && (
        <div className='grid grid-cols-2 gap-2 text-xs'>
          {entries.slice(0, 6).map(([k, v]) => (
            <div key={k} className='rounded-lg bg-background/80 px-2.5 py-1.5'>
              <p className='text-[10px] capitalize text-muted-foreground'>{k.replaceAll('_', ' ')}</p>
              <p className='font-semibold text-foreground tabular-nums'>{String(v)}</p>
            </div>
          ))}
        </div>
      )}
      <details className='text-[11px]'>
        <summary className='cursor-pointer font-medium text-muted-foreground hover:text-foreground'>
          Lihat detail teknis (JSON)
        </summary>
        <pre className='mt-2 max-h-48 overflow-auto rounded-lg bg-muted p-2.5 text-[11px]'>
          {JSON.stringify(data, null, 2)}
        </pre>
      </details>
    </div>
  )
}

export default function RekomendasiPage() {
  const { activePlotPublicId } = useAuthStore()
  const [phModalOpen, setPhModalOpen] = useState(false)
  const [doseLockedMessage, setDoseLockedMessage] = useState<string | null>(null)
  const [calcResults, setCalcResults] = useState<Record<string, Record<string, unknown>>>({})

  const { data: plots = [] } = useQuery({
    queryKey: ['plots'],
    queryFn: plotApi.listPlots
  })

  const activePlot = useMemo(
    () => plots.find(p => p.public_id === activePlotPublicId) ?? plots[0] ?? null,
    [plots, activePlotPublicId]
  )

  const { data: crops = [] } = useQuery({
    queryKey: ['crops'],
    queryFn: referenceApi.listCrops
  })

  const { data: summary } = useQuery({
    queryKey: ['decision-summary', activePlot?.public_id, activePlot?.active_mode],
    queryFn: () => decisionApi.getDecisionSummary(activePlot!.public_id, activePlot!.active_mode),
    enabled: Boolean(activePlot?.public_id)
  })

  const runCalcMutation = useMutation({
    mutationFn: (kind: 'dolomite' | 'spray_window' | 'crop_match' | 'water_balance' | 'harvest_projection') =>
      decisionApi.runCalculation(activePlot!.public_id, kind).then(res => ({ kind, res })),
    onSuccess: ({ kind, res }) => {
      if (kind === 'dolomite') setDoseLockedMessage(null)

      setCalcResults(prev => ({ ...prev, [kind]: res }))
      toast.success(`Kalkulasi ${kind.replace('_', ' ')} selesai!`)
    },
    onError: err => {
      const problem: ApiProblemError = parseApiError(err)

      if (problem.isDoseLocked) {
        setDoseLockedMessage(problem.detail)
        toast.warning('Dosis dolomit terkunci — silakan input pengukuran pH manual terlebih dahulu.')
      } else {
        toast.error(problem.detail)
      }
    }
  })

  if (!activePlot) {
    return (
      <Card>
        <CardContent className='p-8 text-center text-sm text-muted-foreground'>
          Pilih atau buat blok lahan terlebih dahulu untuk menjalankan mesin keputusan agronomi.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className='space-y-5'>
      {/* 409 dose_locked Banner */}
      {doseLockedMessage && (
        <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'>
          <div className='flex items-start gap-3'>
            <Lock className='mt-0.5 size-5 shrink-0 text-red-600' />
            <div>
              <p className='font-bold'>Proteksi Agronomi Aktif: Perhitungan Dosis Dolomit Terkunci</p>
              <p className='text-xs opacity-90'>{doseLockedMessage}</p>
            </div>
          </div>
          <Button size='sm' onClick={() => setPhModalOpen(true)} className='bg-red-600 text-white hover:bg-red-700'>
            <FlaskConical className='mr-1.5 size-4' />
            Input Pengukuran pH Manual
          </Button>
        </div>
      )}

      <Tabs defaultValue='calculators' className='space-y-4'>
        <TabsList>
          <TabsTrigger value='calculators'>Mesin Kalkulator Agronomi</TabsTrigger>
          <TabsTrigger value='crops'>Katalog Master Tanaman ({crops.length})</TabsTrigger>
          <TabsTrigger value='summary'>Ringkasan Keputusan (JSON)</TabsTrigger>
        </TabsList>

        <TabsContent value='calculators' className='grid gap-4 md:grid-cols-2'>
          {/* Dolomite Calculator */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Calculator className='size-4 text-[#10B981]' />
                Kalkulator Dosis Dolomit (Pengapuran)
              </CardTitle>
              <CardDescription className='text-xs'>
                Menghitung kebutuhan kapur dolomit berdasarkan pH terukur, target pH ({activePlot.target_ph ?? 6.4}),
                luas ({Number(activePlot.area_hectares).toFixed(2)} Ha), dan jenis tanah ({activePlot.soil_type}).
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='sm'
                  disabled={runCalcMutation.isPending}
                  onClick={() => runCalcMutation.mutate('dolomite')}
                  className='rounded-full bg-[#10B981] text-white hover:bg-[#059669]'
                >
                  {runCalcMutation.isPending && <Loader2 className='mr-1.5 size-3.5 animate-spin' />}
                  Hitung Dosis Dolomit
                </Button>
                <Button size='sm' variant='outline' className='rounded-full' onClick={() => setPhModalOpen(true)}>
                  <FlaskConical className='mr-1.5 size-3.5' />
                  Input pH Manual
                </Button>
              </div>
              {calcResults.dolomite && <ResultSummary data={calcResults.dolomite} />}
            </CardContent>
          </Card>

          {/* Spray Window 48h */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Wind className='size-4 text-sky-500' />
                Jadwal Spray Window 48 Jam
              </CardTitle>
              <CardDescription className='text-xs'>
                Evaluasi slot penyemprotan per 3 jam (Aman vs Tidak Aman akibat kecepatan angin &amp; peluang hujan).
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              <Button
                size='sm'
                disabled={runCalcMutation.isPending}
                onClick={() => runCalcMutation.mutate('spray_window')}
                className='rounded-full bg-sky-600 text-white hover:bg-sky-700'
              >
                Evaluasi Spray Window 48 Jam
              </Button>
              {calcResults.spray_window && <ResultSummary data={calcResults.spray_window} />}
            </CardContent>
          </Card>

          {/* Crop Match */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Sprout className='size-4 text-emerald-500' />
                Crop Match Engine (pH &amp; Musim)
              </CardTitle>
              <CardDescription className='text-xs'>
                Mencocokkan kondisi blok terkini dengan katalog tanaman dan fase musim.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              <Button
                size='sm'
                disabled={runCalcMutation.isPending}
                onClick={() => runCalcMutation.mutate('crop_match')}
                className='rounded-full bg-[#10B981] text-white hover:bg-[#059669]'
              >
                Jalankan Crop Match
              </Button>
              {calcResults.crop_match && <ResultSummary data={calcResults.crop_match} />}
            </CardContent>
          </Card>

          {/* Water Balance & Harvest Projection */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Droplets className='size-4 text-blue-500' />
                Neraca Air &amp; Proyeksi Panen
              </CardTitle>
              <CardDescription className='text-xs'>
                Hitung defisit/surplus irigasi (ET₀ vs curah hujan) dan proyeksi hasil panen blok.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='sm'
                  variant='outline'
                  className='rounded-full'
                  disabled={runCalcMutation.isPending}
                  onClick={() => runCalcMutation.mutate('water_balance')}
                >
                  <Droplets className='mr-1.5 size-3.5 text-blue-500' />
                  Hitung Neraca Air
                </Button>
                <Button
                  size='sm'
                  variant='outline'
                  className='rounded-full'
                  disabled={runCalcMutation.isPending}
                  onClick={() => runCalcMutation.mutate('harvest_projection')}
                >
                  <TrendingUp className='mr-1.5 size-3.5 text-emerald-500' />
                  Proyeksi Panen
                </Button>
              </div>
              {calcResults.water_balance && <ResultSummary data={calcResults.water_balance} />}
              {calcResults.harvest_projection && <ResultSummary data={calcResults.harvest_projection} />}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value='crops'>
          <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
            {crops.map(crop => (
              <Card key={crop.id} className='rounded-2xl border-border/80'>
                <CardHeader className='pb-2'>
                  <div className='flex items-center justify-between'>
                    <CardTitle className='text-base'>{crop.name}</CardTitle>
                    <Badge variant='secondary'>{crop.growth_duration_days} hari</Badge>
                  </div>
                  <CardDescription className='text-xs'>
                    Musim ideal: <span className='capitalize'>{crop.preferred_season}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className='space-y-2 text-xs'>
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>Rentang pH</span>
                    <span className='font-semibold'>
                      {crop.min_ph} – {crop.max_ph}
                    </span>
                  </div>
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>Suhu Optimal</span>
                    <span className='font-semibold'>
                      {crop.optimal_temp_min}°C – {crop.optimal_temp_max}°C
                    </span>
                  </div>
                  {crop.season_fits && crop.season_fits.length > 0 && (
                    <div className='flex flex-wrap gap-1 pt-1'>
                      {crop.season_fits.map(sf => (
                        <Badge key={sf.season_phase} variant='outline' className='text-[10px]'>
                          {sf.season_phase}: {sf.fit_pct}%
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value='summary'>
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-sm'>
                <AlertTriangle className='size-4 text-[#10B981]' />
                Decision Summary Langsung dari Backend
              </CardTitle>
            </CardHeader>
            <CardContent>
              <pre className='max-h-[480px] overflow-auto rounded-lg bg-muted p-4 text-xs'>
                {JSON.stringify(summary ?? {}, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ManualPhModal
        open={phModalOpen}
        onOpenChange={setPhModalOpen}
        plotPublicId={activePlot.public_id}
        plotName={activePlot.plot_name}
        onSuccess={() => setDoseLockedMessage(null)}
      />
    </div>
  )
}
