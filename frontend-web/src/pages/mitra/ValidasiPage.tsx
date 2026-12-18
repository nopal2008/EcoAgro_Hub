import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ClipboardCheck, FlaskConical, Loader2, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { companyApi, consultationApi, plotApi, referenceApi, taskApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'

const FORMULA_LABELS: Record<string, string> = {
  dolomite_dose: 'Rumus Dosis Kapur Dolomit',
  spray_window: 'Aturan Batas Aman Penyemprotan',
  alerts: 'Aturan Peringatan Dini Lahan'
}

function formatFormulaParams(params: Record<string, unknown> | null | undefined): Array<{ label: string; value: string }> {
  if (!params || typeof params !== 'object') return []

  const keyLabels: Record<string, string> = {
    factor: 'Faktor Pengali',
    roundTo: 'Pembulatan Dosis',
    capKgHa: 'Batas Maksimal',
    windMaxKmh: 'Batas Angin Maksimal',
    rainProbMaxPct: 'Batas Peluang Hujan',
    slotHours: 'Durasi per Slot',
    horizonHours: 'Rentang Prakiraan'
  }

  const items: Array<{ label: string; value: string }> = []

  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue

    if (typeof v === 'object') {
      const subEntries = Object.entries(v as Record<string, unknown>)
        .slice(0, 4)
        .map(([sk, sv]) => `${sk}: ${sv}`)
        .join(', ')

      items.push({ label: keyLabels[k] ?? k.replaceAll('_', ' '), value: subEntries })
    } else {
      const unit =
        k === 'windMaxKmh'
          ? ' km/jam'
          : k === 'rainProbMaxPct'
            ? '%'
            : k === 'capKgHa'
              ? ' kg/Ha'
              : k === 'slotHours' || k === 'horizonHours'
                ? ' jam'
                : ''

      items.push({ label: keyLabels[k] ?? k.replaceAll('_', ' '), value: `${String(v)}${unit}` })
    }
  }

  return items
}

export default function MitraValidasiPage() {
  const queryClient = useQueryClient()
  const [selectedConsultationId, setSelectedConsultationId] = useState<number | null>(null)
  const [selectedPlotId, setSelectedPlotId] = useState<number | null>(null)
  const [formulaCode, setFormulaCode] = useState('dolomite_dose')
  const [formulaSourceRef, setFormulaSourceRef] = useState('Balittanah 2026')
  const [formulaFactor, setFormulaFactor] = useState('1.5')

  const { data: consultations = [] } = useQuery({
    queryKey: ['company-consultations'],
    queryFn: () => companyApi.consultations()
  })

  const activeConsultId = selectedConsultationId ?? consultations[0]?.id ?? null

  const { data: messages = [] } = useQuery({
    queryKey: ['consultation-messages', activeConsultId],
    queryFn: () => consultationApi.listMessages(activeConsultId!),
    enabled: Boolean(activeConsultId)
  })

  const { data: plots = [] } = useQuery({
    queryKey: ['plots'],
    queryFn: plotApi.listPlots
  })

  const activePlotId = selectedPlotId ?? plots[0]?.id ?? null

  const { data: tasks = [] } = useQuery({
    queryKey: ['plot-tasks', activePlotId],
    queryFn: () => taskApi.list(activePlotId!),
    enabled: Boolean(activePlotId)
  })

  const { data: formulas = [] } = useQuery({
    queryKey: ['formulas'],
    queryFn: () => referenceApi.listFormulas()
  })

  const validateDiagnosisMutation = useMutation({
    mutationFn: (messageId: number) => consultationApi.validateDiagnosis(messageId, true),
    onSuccess: () => {
      toast.success('Hasil pemeriksaan foto daun berhasil disetujui!')
      queryClient.invalidateQueries({ queryKey: ['consultation-messages', activeConsultId] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const validateTaskMutation = useMutation({
    mutationFn: (taskIdentifier: string | number) => taskApi.validateTask(taskIdentifier),
    onSuccess: () => {
      toast.success('Saran dosis dan tindakan lapangan berhasil disetujui!')
      queryClient.invalidateQueries({ queryKey: ['plot-tasks', activePlotId] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const createFormulaMutation = useMutation({
    mutationFn: () =>
      referenceApi.createFormula({
        code: formulaCode,
        params: { factor: parseFloat(formulaFactor) },
        source_ref: formulaSourceRef
      }),
    onSuccess: () => {
      toast.success('Usulan rumus baru berhasil disimpan sebagai draf!')
      queryClient.invalidateQueries({ queryKey: ['formulas'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const validateFormulaMutation = useMutation({
    mutationFn: (publicId: string) => referenceApi.validateFormula(publicId),
    onSuccess: () => {
      toast.success('Rumus berhasil disetujui dan langsung digunakan!')
      queryClient.invalidateQueries({ queryKey: ['formulas'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const aiMessages = messages.filter(m => m.ai_diagnosis_payload)

  return (
    <div className='space-y-5'>
      <div className='rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'>
        <p className='flex items-center gap-2 text-base font-bold'>
          <ClipboardCheck className='size-5 text-[#10B981]' />
          Pusat Persetujuan Agronomis
        </p>
        <p className='mt-1 text-xs leading-relaxed sm:text-sm'>
          Periksa dan setujui hasil deteksi foto daun, takaran kapur/pupuk, serta perubahan rumus agronomi sebelum
          diterapkan oleh petani. Semua persetujuan tercatat otomatis sebagai riwayat resmi.
        </p>
      </div>

      <Tabs defaultValue='ai-leaf' className='space-y-4'>
        <TabsList className='h-auto flex-wrap'>
          <TabsTrigger value='ai-leaf' className='px-4 py-2 text-sm'>
            <Sparkles className='mr-1.5 size-4' />
            Cek Foto Daun ({aiMessages.length})
          </TabsTrigger>
          <TabsTrigger value='tasks' className='px-4 py-2 text-sm'>
            <CheckCircle2 className='mr-1.5 size-4' />
            Persetujuan Tugas &amp; Dosis ({tasks.length})
          </TabsTrigger>
          <TabsTrigger value='formulas' className='px-4 py-2 text-sm'>
            <FlaskConical className='mr-1.5 size-4' />
            Standar Rumus Agronomi ({formulas.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Cek Hasil Foto Daun */}
        <TabsContent value='ai-leaf'>
          <Card className='rounded-2xl border-border/80'>
            <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2'>
              <div>
                <CardTitle className='text-base'>Tinjauan Pemeriksaan Foto Daun</CardTitle>
                <CardDescription className='text-sm'>
                  Pilih sesi konsultasi petani untuk meninjau dan menyetujui hasil deteksi penyakit daun.
                </CardDescription>
              </div>
              <select
                value={activeConsultId ?? ''}
                onChange={e => setSelectedConsultationId(Number(e.target.value))}
                className='h-9 rounded-md border border-input bg-background px-3 text-sm'
              >
                {consultations.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.subject} ({c.land_plot?.plot_name})
                  </option>
                ))}
              </select>
            </CardHeader>
            <CardContent className='space-y-3'>
              {aiMessages.length === 0 ? (
                <p className='rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground'>
                  Belum ada foto daun yang perlu diperiksa pada sesi konsultasi ini.
                </p>
              ) : (
                aiMessages.map(msg => (
                  <div
                    key={msg.id}
                    className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm'
                  >
                    <div className='space-y-1'>
                      <p className='font-bold'>
                        {msg.ai_diagnosis_payload?.disease_name ??
                          msg.ai_diagnosis_payload?.disease ??
                          (msg.ai_diagnosis_payload?.status === 'pending'
                            ? 'Sedang Dianalisis Sistem'
                            : 'Hasil Cek Foto Daun')}
                      </p>
                      <p className='text-xs text-muted-foreground'>{msg.message}</p>
                    </div>
                    {msg.is_agronomist_validated ? (
                      <Badge className='bg-emerald-600 text-white'>Sudah Disetujui</Badge>
                    ) : (
                      <Button
                        size='sm'
                        disabled={validateDiagnosisMutation.isPending}
                        onClick={() => validateDiagnosisMutation.mutate(msg.id)}
                        className='rounded-full bg-[#10B981] text-white hover:bg-[#059669]'
                      >
                        Setujui Diagnosa
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Persetujuan Tugas & Dosis */}
        <TabsContent value='tasks'>
          <Card className='rounded-2xl border-border/80'>
            <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2'>
              <div>
                <CardTitle className='text-base'>Persetujuan Tugas &amp; Takaran Lapangan</CardTitle>
                <CardDescription className='text-sm'>
                  Pilih blok lahan mitra untuk menyetujui anjuran pengapuran atau tindakan lapangan.
                </CardDescription>
              </div>
              <select
                value={activePlotId ?? ''}
                onChange={e => setSelectedPlotId(Number(e.target.value))}
                className='h-9 rounded-md border border-input bg-background px-3 text-sm'
              >
                {plots.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.plot_name}
                  </option>
                ))}
              </select>
            </CardHeader>
            <CardContent className='space-y-3'>
              {tasks.length === 0 ? (
                <p className='rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground'>
                  Belum ada tugas lapangan pada blok ini.
                </p>
              ) : (
                tasks.map(t => (
                  <div
                    key={t.id}
                    className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm'
                  >
                    <div className='space-y-1'>
                      <p className='font-bold'>{t.title}</p>
                      <p className='text-xs leading-relaxed text-muted-foreground'>
                        {t.exact_action ?? t.condition_detected}
                      </p>
                    </div>
                    {t.validated_at ? (
                      <Badge className='bg-emerald-600 text-white'>Sudah Disetujui</Badge>
                    ) : (
                      <Button
                        size='sm'
                        disabled={validateTaskMutation.isPending}
                        onClick={() => validateTaskMutation.mutate(t.public_id ?? t.id)}
                        className='rounded-full bg-[#10B981] text-white hover:bg-[#059669]'
                      >
                        Setujui Dosis
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Standar Rumus Agronomi */}
        <TabsContent value='formulas' className='space-y-4'>
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='text-base'>Ajukan Pembaruan Rumus Agronomi</CardTitle>
              <CardDescription className='text-sm'>
                Rumus baru akan disimpan sebagai draf terlebih dahulu hingga disetujui agar perhitungan petani tetap aman.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={e => {
                  e.preventDefault()
                  createFormulaMutation.mutate()
                }}
                className='grid gap-3 sm:grid-cols-4'
              >
                <div className='space-y-1'>
                  <Label className='text-xs'>Jenis Rumus</Label>
                  <select
                    value={formulaCode}
                    onChange={e => setFormulaCode(e.target.value)}
                    className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm'
                  >
                    <option value='dolomite_dose'>Rumus Dosis Kapur Dolomit</option>
                    <option value='spray_window'>Aturan Batas Aman Semprot</option>
                    <option value='alerts'>Aturan Peringatan Dini</option>
                  </select>
                </div>
                <div className='space-y-1'>
                  <Label className='text-xs'>Nilai Faktor</Label>
                  <Input
                    type='number'
                    step='0.1'
                    value={formulaFactor}
                    onChange={e => setFormulaFactor(e.target.value)}
                    className='h-9 text-sm'
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-xs'>Sumber / Referensi</Label>
                  <Input
                    value={formulaSourceRef}
                    onChange={e => setFormulaSourceRef(e.target.value)}
                    className='h-9 text-sm'
                  />
                </div>
                <div className='flex items-end'>
                  <Button
                    type='submit'
                    disabled={createFormulaMutation.isPending}
                    className='h-9 w-full rounded-full bg-[#10B981] text-sm text-white hover:bg-[#059669]'
                  >
                    {createFormulaMutation.isPending ? (
                      <Loader2 className='mr-1.5 size-4 animate-spin' />
                    ) : (
                      <Plus className='mr-1.5 size-4' />
                    )}
                    Simpan Draf
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className='space-y-3'>
            {formulas.map(f => {
              const paramChips = formatFormulaParams(f.params as Record<string, unknown>)

              return (
                <Card key={f.public_id} className='rounded-2xl border-border/80'>
                  <CardContent className='flex flex-wrap items-center justify-between gap-3 p-4 text-sm'>
                    <div className='space-y-2'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className='font-bold'>
                          {FORMULA_LABELS[f.code] ?? f.code} (Versi {f.version})
                        </span>
                        <Badge
                          className={
                            f.status === 'validated'
                              ? 'bg-emerald-500/15 text-emerald-700'
                              : 'bg-amber-500/15 text-amber-700'
                          }
                        >
                          {f.status === 'validated' ? 'Aktif & Disetujui' : 'Menunggu Persetujuan'}
                        </Badge>
                      </div>
                      {paramChips.length > 0 && (
                        <div className='flex flex-wrap gap-1.5'>
                          {paramChips.map(chip => (
                            <span
                              key={chip.label}
                              className='rounded-full bg-muted px-2.5 py-0.5 text-xs text-foreground'
                            >
                              {chip.label}: <strong>{chip.value}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                      {f.source_ref && <p className='text-xs text-muted-foreground'>Referensi: {f.source_ref}</p>}
                    </div>
                    {f.status === 'draft' && (
                      <Button
                        size='sm'
                        disabled={validateFormulaMutation.isPending}
                        onClick={() => validateFormulaMutation.mutate(f.public_id)}
                        className='rounded-full bg-[#10B981] text-white hover:bg-[#059669]'
                      >
                        Setujui &amp; Aktifkan
                      </Button>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
