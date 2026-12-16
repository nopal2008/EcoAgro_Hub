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
      toast.success('Pra-diagnosa AI daun berhasil DIVALIDASI oleh Agronomis (HITL)!')
      queryClient.invalidateQueries({ queryKey: ['consultation-messages', activeConsultId] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const validateTaskMutation = useMutation({
    mutationFn: (taskIdentifier: string | number) => taskApi.validateTask(taskIdentifier),
    onSuccess: () => {
      toast.success('Tugas dosis agronomi berhasil divalidasi (audit-logged)!')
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
      toast.success('Draft versi formula baru berhasil dibuat!')
      queryClient.invalidateQueries({ queryKey: ['formulas'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const validateFormulaMutation = useMutation({
    mutationFn: (publicId: string) => referenceApi.validateFormula(publicId),
    onSuccess: () => {
      toast.success('Versi formula berhasil divalidasi & diaktifkan!')
      queryClient.invalidateQueries({ queryKey: ['formulas'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const aiMessages = messages.filter(m => m.ai_diagnosis_payload)

  return (
    <div className='space-y-5'>
      <div className='rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'>
        <p className='flex items-center gap-2 text-sm font-bold'>
          <ClipboardCheck className='size-4 text-[#10B981]' />
          Human-in-the-Loop (HITL) Approval Center — Khusus Agronomis
        </p>
        <p className='mt-1'>
          Setiap pra-diagnosa penyakit daun AI, dosis agronomi, dan perubahan rumus kalkulasi wajib divalidasi oleh
          Agronomis bersertifikat sebelum dianggap final. Semua validasi tercatat permanen di Audit Log.
        </p>
      </div>

      <Tabs defaultValue='ai-leaf' className='space-y-4'>
        <TabsList>
          <TabsTrigger value='ai-leaf'>
            <Sparkles className='mr-1.5 size-4' />
            Validasi AI Daun ({aiMessages.length})
          </TabsTrigger>
          <TabsTrigger value='tasks'>
            <CheckCircle2 className='mr-1.5 size-4' />
            Validasi Tugas Dosis ({tasks.length})
          </TabsTrigger>
          <TabsTrigger value='formulas'>
            <FlaskConical className='mr-1.5 size-4' />
            Versi Formula Agronomi ({formulas.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: AI Leaf Diagnosis HITL */}
        <TabsContent value='ai-leaf'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader className='flex flex-wrap flex-row items-center justify-between gap-2'>
              <div>
                <CardTitle className='text-base'>Tinjauan Pra-Diagnosa Penyakit Daun AI</CardTitle>
                <CardDescription className='text-xs'>Pilih konsultasi untuk meninjau hasil AI daun.</CardDescription>
              </div>
              <select
                value={activeConsultId ?? ''}
                onChange={e => setSelectedConsultationId(Number(e.target.value))}
                className='h-8 rounded-md border border-input bg-background px-2.5 text-xs'
              >
                {consultations.map(c => (
                  <option key={c.id} value={c.id}>
                    #{c.id} — {c.subject} ({c.land_plot?.plot_name})
                  </option>
                ))}
              </select>
            </CardHeader>
            <CardContent className='space-y-3'>
              {aiMessages.length === 0 ? (
                <p className='rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground'>
                  Belum ada pesan dengan pra-diagnosa AI pada konsultasi ini.
                </p>
              ) : (
                aiMessages.map(msg => (
                  <div key={msg.id} className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs'>
                    <div className='space-y-1'>
                      <p className='font-bold'>
                        {msg.ai_diagnosis_payload?.disease_name ??
                          msg.ai_diagnosis_payload?.disease ??
                          msg.ai_diagnosis_payload?.status ??
                          'Pra-Diagnosa AI'}
                      </p>
                      <p className='text-muted-foreground'>{msg.message}</p>
                    </div>
                    {msg.is_agronomist_validated ? (
                      <Badge className='bg-emerald-600 text-white'>Tervalidasi Agronomis</Badge>
                    ) : (
                      <Button
                        size='sm'
                        disabled={validateDiagnosisMutation.isPending}
                        onClick={() => validateDiagnosisMutation.mutate(msg.id)}
                        className='bg-[#10B981] text-white hover:bg-[#059669]'
                      >
                        Validasi Diagnosa
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Action Task Validation */}
        <TabsContent value='tasks'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader className='flex flex-wrap flex-row items-center justify-between gap-2'>
              <div>
                <CardTitle className='text-base'>Validasi Tugas Dosis & Tindakan Agronomi</CardTitle>
                <CardDescription className='text-xs'>Pilih blok lahan mitra untuk memvalidasi tugas.</CardDescription>
              </div>
              <select
                value={activePlotId ?? ''}
                onChange={e => setSelectedPlotId(Number(e.target.value))}
                className='h-8 rounded-md border border-input bg-background px-2.5 text-xs'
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
                <p className='rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground'>
                  Belum ada tugas pada blok ini.
                </p>
              ) : (
                tasks.map(t => (
                  <div key={t.id} className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs'>
                    <div className='space-y-1'>
                      <p className='font-bold'>{t.title}</p>
                      <p className='text-muted-foreground'>{t.exact_action ?? t.condition_detected}</p>
                    </div>
                    {t.validated_at ? (
                      <Badge className='bg-emerald-600 text-white'>Tervalidasi</Badge>
                    ) : (
                      <Button
                        size='sm'
                        disabled={validateTaskMutation.isPending}
                        onClick={() => validateTaskMutation.mutate(t.public_id ?? t.id)}
                        className='bg-[#10B981] text-white hover:bg-[#059669]'
                      >
                        Validasi Dosis
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Formula Versioning */}
        <TabsContent value='formulas' className='space-y-4'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader>
              <CardTitle className='text-base'>Buat Draft Versi Formula Baru</CardTitle>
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
                  <Label className='text-xs'>Kode Formula</Label>
                  <select
                    value={formulaCode}
                    onChange={e => setFormulaCode(e.target.value)}
                    className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
                  >
                    <option value='dolomite_dose'>dolomite_dose</option>
                    <option value='spray_window'>spray_window</option>
                    <option value='alerts'>alerts</option>
                  </select>
                </div>
                <div className='space-y-1'>
                  <Label className='text-xs'>Faktor Parameter</Label>
                  <Input
                    type='number'
                    step='0.1'
                    value={formulaFactor}
                    onChange={e => setFormulaFactor(e.target.value)}
                    className='h-9 text-xs'
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-xs'>Referensi Ilmiah</Label>
                  <Input
                    value={formulaSourceRef}
                    onChange={e => setFormulaSourceRef(e.target.value)}
                    className='h-9 text-xs'
                  />
                </div>
                <div className='flex items-end'>
                  <Button
                    type='submit'
                    disabled={createFormulaMutation.isPending}
                    className='h-9 w-full bg-[#10B981] text-xs text-white hover:bg-[#059669]'
                  >
                    {createFormulaMutation.isPending ? (
                      <Loader2 className='mr-1.5 size-3.5 animate-spin' />
                    ) : (
                      <Plus className='mr-1.5 size-3.5' />
                    )}
                    Simpan Draft
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className='space-y-2.5'>
            {formulas.map(f => (
              <Card key={f.public_id} className='rounded-xl border-border/80'>
                <CardContent className='flex flex-wrap items-center justify-between gap-3 p-4 text-xs'>
                  <div className='space-y-1'>
                    <div className='flex items-center gap-2'>
                      <span className='text-sm font-bold'>
                        {f.code} v{f.version}
                      </span>
                      <Badge
                        className={
                          f.status === 'validated'
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : 'bg-amber-500/15 text-amber-700'
                        }
                      >
                        {f.status}
                      </Badge>
                    </div>
                    <p className='font-mono text-[11px] text-muted-foreground'>{JSON.stringify(f.params)}</p>
                    {f.source_ref && <p className='text-muted-foreground'>Ref: {f.source_ref}</p>}
                  </div>
                  {f.status === 'draft' && (
                    <Button
                      size='sm'
                      disabled={validateFormulaMutation.isPending}
                      onClick={() => validateFormulaMutation.mutate(f.public_id)}
                      className='bg-[#10B981] text-white hover:bg-[#059669]'
                    >
                      Validasi Formula
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
