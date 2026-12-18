import { useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Handshake,
  ImagePlus,
  Link2,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles
} from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RequestVisitModal } from '@/components/dashboard/RequestVisitModal'
import {
  consultationApi,
  partnershipApi,
  plotApi,
  visitApi
} from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'
import type { Consultation } from '@/types/api'

export default function KolaborasiPage() {
  const queryClient = useQueryClient()
  const { activePlotPublicId } = useAuthStore()

  const [visitModalOpen, setVisitModalOpen] = useState(false)
  const [newSubject, setNewSubject] = useState('')
  const [activeConsultation, setActiveConsultation] = useState<Consultation | null>(null)
  const [consultationsList, setConsultationsList] = useState<Consultation[]>([])
  const [messageText, setMessageText] = useState('')
  const [attachSnapshot, setAttachSnapshot] = useState(true)
  const [leafFile, setLeafFile] = useState<File | null>(null)
  const [uploadingLeaf, setUploadingLeaf] = useState(false)

  const { data: plots = [] } = useQuery({
    queryKey: ['plots'],
    queryFn: plotApi.listPlots
  })

  const activePlot = useMemo(
    () => plots.find(p => p.public_id === activePlotPublicId) ?? plots[0] ?? null,
    [plots, activePlotPublicId]
  )

  const { data: companies = [] } = useQuery({
    queryKey: ['companies', 'verified'],
    queryFn: () => partnershipApi.listCompanies(true)
  })

  const { data: partnerships = [] } = useQuery({
    queryKey: ['partnerships'],
    queryFn: partnershipApi.listPartnerships
  })

  const { data: visits = [] } = useQuery({
    queryKey: ['visits'],
    queryFn: visitApi.list
  })

  const { data: messages = [] } = useQuery({
    queryKey: ['consultation-messages', activeConsultation?.id],
    queryFn: () => consultationApi.listMessages(activeConsultation!.id),
    enabled: Boolean(activeConsultation?.id),
    refetchInterval: 8_000
  })

  const requestPartnershipMutation = useMutation({
    mutationFn: (companyPublicId: string) => partnershipApi.requestPartnership(companyPublicId),
    onSuccess: () => {
      toast.success('Pengajuan kemitraan berhasil dikirim!')
      queryClient.invalidateQueries({ queryKey: ['partnerships'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const toggleConsentMutation = useMutation({
    mutationFn: ({ publicId, granted }: { publicId: string; granted: boolean }) =>
      partnershipApi.updateConsent(publicId, granted),
    onSuccess: updated => {
      toast.success(
        updated.data_sharing_consent
          ? 'Persetujuan berbagi data (Consent) DIAKTIFKAN.'
          : 'Persetujuan berbagi data (Consent) DICABUT.'
      )
      queryClient.invalidateQueries({ queryKey: ['partnerships'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const linkPlotMutation = useMutation({
    mutationFn: ({ plotPublicId, partnershipPublicId }: { plotPublicId: string; partnershipPublicId: string }) =>
      partnershipApi.linkPlot(plotPublicId, partnershipPublicId),
    onSuccess: () => {
      toast.success('Blok lahan berhasil ditautkan ke kemitraan aktif!')
      queryClient.invalidateQueries({ queryKey: ['plots'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const createConsultationMutation = useMutation({
    mutationFn: () => consultationApi.createConsultation(activePlot!.id, newSubject),
    onSuccess: created => {
      toast.success('Ruang konsultasi baru berhasil dibuat!')
      setNewSubject('')
      setConsultationsList(prev => [created, ...prev])
      setActiveConsultation(created)
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeConsultation) return
    if (!messageText.trim() && !leafFile) return

    setUploadingLeaf(true)

    try {
      // 3-step presigned upload verification when a leaf photo is attached
      if (leafFile) {
        const allowedMime = (
          ['image/jpeg', 'image/png', 'image/webp'].includes(leafFile.type) ? leafFile.type : 'image/jpeg'
        ) as 'image/jpeg' | 'image/png' | 'image/webp'

        const presigned = await consultationApi.presignUpload({
          kind: 'leaf_photo',
          mime_type: allowedMime,
          size_bytes: leafFile.size,
          filename: leafFile.name
        })

        await consultationApi.uploadContent(presigned.attachment.public_id, leafFile)
        await consultationApi.confirmUpload(presigned.attachment.public_id)
      }

      await consultationApi.sendMessage(activeConsultation.id, {
        message: messageText.trim() || 'Mengirim foto daun untuk pra-diagnosa AI.',
        attach_sensor_snapshot: attachSnapshot,
        image: leafFile
      })

      setMessageText('')
      setLeafFile(null)
      toast.success(
        leafFile
          ? 'Pesan & foto daun terkirim! AI Pra-Diagnosa sedang memproses.'
          : 'Pesan konsultasi terkirim!'
      )
      queryClient.invalidateQueries({ queryKey: ['consultation-messages', activeConsultation.id] })
    } catch (err) {
      toast.error(parseApiError(err).detail)
    } finally {
      setUploadingLeaf(false)
    }
  }

  const cancelVisitMutation = useMutation({
    mutationFn: (visitId: number) => visitApi.update(visitId, { status: 'cancelled' }),
    onSuccess: () => {
      toast.success('Kunjungan dibatalkan.')
      queryClient.invalidateQueries({ queryKey: ['visits'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  return (
    <div className='space-y-5'>
      <Tabs defaultValue='partnerships' className='space-y-4'>
        <TabsList className='flex-wrap'>
          <TabsTrigger value='partnerships'>
            <Handshake className='mr-1.5 size-4' />
            Kemitraan &amp; Izin Data
          </TabsTrigger>
          <TabsTrigger value='chat'>
            <MessageSquare className='mr-1.5 size-4' />
            Tanya Agronomis &amp; Cek Daun
          </TabsTrigger>
          <TabsTrigger value='visits'>
            <CalendarPlus className='mr-1.5 size-4' />
            Kunjungan Lapangan ({visits.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Partnerships & Consent */}
        <TabsContent value='partnerships' className='grid gap-5 lg:grid-cols-2'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader>
              <CardTitle className='text-base'>Kemitraan Saya &amp; Izin Berbagi Data</CardTitle>
              <CardDescription className='text-sm'>
                PT Pertanian hanya bisa melihat kondisi lahan Anda jika kemitraan sudah <strong>Aktif</strong> dan
                tombol <strong>Izinkan Berbagi Data</strong> diaktifkan.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              {partnerships.length === 0 ? (
                <p className='rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground'>
                  Belum ada kemitraan. Pilih PT Pertanian terverifikasi di sebelah kanan untuk mengajukan kemitraan.
                </p>
              ) : (
                partnerships.map(p => (
                  <div key={p.public_id} className='space-y-3 rounded-xl border p-3.5 text-xs'>
                    <div className='flex items-center justify-between gap-2'>
                      <div>
                        <p className='text-sm font-bold'>{p.company?.name ?? `Mitra #${p.company_id}`}</p>
                        <p className='text-xs text-muted-foreground'>Mitra Pendamping Pertanian</p>
                      </div>
                      <Badge
                        className={
                          p.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : p.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-700'
                              : 'bg-slate-200 text-slate-700'
                        }
                      >
                        {p.status === 'active'
                          ? 'Aktif'
                          : p.status === 'pending'
                            ? 'Menunggu Persetujuan'
                            : p.status === 'rejected'
                              ? 'Ditolak'
                              : p.status}
                      </Badge>
                    </div>

                    <div className='flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2.5'>
                      <div className='flex items-center gap-2'>
                        <ShieldCheck className='size-4 text-[#10B981]' />
                        <div>
                          <p className='font-semibold'>Izinkan Mitra Melihat Data Lahan</p>
                          <p className='text-xs text-muted-foreground'>
                            {p.data_sharing_consent
                              ? 'Mitra dapat melihat kondisi cuaca, pH, & peta lahan Anda'
                              : 'Akses data sedang ditutup'}
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={p.data_sharing_consent}
                        disabled={toggleConsentMutation.isPending}
                        onCheckedChange={checked =>
                          toggleConsentMutation.mutate({ publicId: p.public_id, granted: checked })
                        }
                      />
                    </div>

                    {p.status === 'active' && activePlot && (
                      <Button
                        size='sm'
                        variant='outline'
                        className='h-8 w-full text-xs'
                        disabled={linkPlotMutation.isPending}
                        onClick={() =>
                          linkPlotMutation.mutate({
                            plotPublicId: activePlot.public_id,
                            partnershipPublicId: p.public_id
                          })
                        }
                      >
                        <Link2 className='mr-1.5 size-3.5' />
                        Tautkan Blok Aktif ({activePlot.plot_name}) ke Mitra Ini
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className='rounded-xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Building2 className='size-4 text-[#10B981]' />
                Perusahaan Mitra PT Pertanian Terverifikasi
              </CardTitle>
              <CardDescription className='text-xs'>
                Ajukan kemitraan untuk mendapatkan pendampingan agronomis dan logistik saprotan.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              {companies.length === 0 ? (
                <p className='text-xs text-muted-foreground'>Belum ada perusahaan terverifikasi.</p>
              ) : (
                companies.map(company => (
                  <div
                    key={company.public_id}
                    className='flex items-center justify-between gap-3 rounded-xl border p-3.5 text-xs'
                  >
                    <div>
                      <p className='text-sm font-bold'>{company.name}</p>
                      <p className='text-muted-foreground'>{company.address ?? company.contact_email ?? 'Mitra Resmi'}</p>
                    </div>
                    <Button
                      size='sm'
                      disabled={requestPartnershipMutation.isPending}
                      onClick={() => requestPartnershipMutation.mutate(company.public_id)}
                      className='bg-[#10B981] text-xs text-white hover:bg-[#059669]'
                    >
                      Ajukan Mitra
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: Consultation Chat + AI Leaf Pre-Diagnosis */}
        <TabsContent value='chat' className='grid gap-5 lg:grid-cols-12'>
          <Card className='rounded-xl border-border/80 lg:col-span-4'>
            <CardHeader>
              <CardTitle className='text-base'>Buat Ruang Konsultasi</CardTitle>
              <CardDescription className='text-xs'>
                Blok aktif: <strong>{activePlot?.plot_name ?? '—'}</strong>
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              <form
                onSubmit={e => {
                  e.preventDefault()
                  if (activePlot && newSubject.trim()) createConsultationMutation.mutate()
                }}
                className='space-y-2'
              >
                <Label className='text-xs'>Topik / Keluhan Tanaman</Label>
                <Input
                  placeholder='Contoh: Daun jagung menguning di Blok B'
                  value={newSubject}
                  onChange={e => setNewSubject(e.target.value)}
                />
                <Button
                  type='submit'
                  disabled={!activePlot || !newSubject.trim() || createConsultationMutation.isPending}
                  className='w-full bg-[#10B981] text-white hover:bg-[#059669]'
                >
                  {createConsultationMutation.isPending && <Loader2 className='mr-2 size-4 animate-spin' />}
                  Mulai Konsultasi Baru
                </Button>
              </form>

              <div className='space-y-2 pt-2'>
                <p className='text-xs font-semibold text-muted-foreground'>Sesi Konsultasi Aktif</p>
                {consultationsList.length === 0 ? (
                  <p className='text-xs text-muted-foreground'>Buat ruang konsultasi baru di atas untuk mulai chat.</p>
                ) : (
                  consultationsList.map(c => (
                    <button
                      key={c.id}
                      type='button'
                      onClick={() => setActiveConsultation(c)}
                      className={`w-full rounded-lg border p-2.5 text-left text-xs transition ${
                        activeConsultation?.id === c.id
                          ? 'border-[#10B981] bg-emerald-50/60 dark:bg-emerald-950/30'
                          : 'hover:bg-muted/40'
                      }`}
                    >
                      <p className='font-semibold'>{c.subject}</p>
                      <p className='text-[11px] text-muted-foreground'>
                        Status: {c.status === 'open' ? 'Sedang Berjalan' : c.status === 'resolved' ? 'Selesai' : c.status}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <Card className='flex flex-col rounded-xl border-border/80 lg:col-span-8'>
            <CardHeader className='border-b pb-3'>
              <CardTitle className='text-base'>
                {activeConsultation ? activeConsultation.subject : 'Ruang Tanya Agronomis & Cek Foto Daun'}
              </CardTitle>
              <CardDescription className='text-sm'>
                Kirim pertanyaan atau foto daun yang bermasalah untuk dicek otomatis dan ditinjau langsung oleh
                Agronomis.
              </CardDescription>
            </CardHeader>
            <CardContent className='flex flex-1 flex-col justify-between gap-4 pt-4'>
              <div className='max-h-[420px] min-h-[260px] space-y-3 overflow-y-auto pr-1'>
                {!activeConsultation ? (
                  <div className='flex h-60 items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground'>
                    Pilih atau buat sesi konsultasi terlebih dahulu.
                  </div>
                ) : messages.length === 0 ? (
                  <p className='py-12 text-center text-xs text-muted-foreground'>
                    Belum ada pesan. Kirim pertanyaan atau foto daun Anda di bawah.
                  </p>
                ) : (
                  messages.map(msg => (
                    <div key={msg.id} className='rounded-xl border border-border bg-muted/20 p-3 text-xs'>
                      <div className='flex items-center justify-between gap-2'>
                        <span className='font-bold'>{msg.sender?.name ?? 'Pengguna'}</span>
                        <span className='text-[10px] text-muted-foreground'>
                          {new Date(msg.created_at).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <p className='mt-1.5 text-sm'>{msg.message}</p>

                      {msg.attached_sensor_snapshot && (() => {
                        const snap = msg.attached_sensor_snapshot as Record<string, Record<string, unknown> | null>
                        const sr = snap.sensor_reading
                        const ws = snap.weather_snapshot
                        const items: Array<{ label: string; value: string }> = []

                        if (sr?.soil_ph !== null && sr?.soil_ph !== undefined) {
                          items.push({ label: 'pH Tanah', value: Number(sr.soil_ph).toFixed(1) })
                        }
                        if (sr?.soil_moisture_pct !== null && sr?.soil_moisture_pct !== undefined) {
                          items.push({ label: 'Kelembaban Tanah', value: `${Number(sr.soil_moisture_pct).toFixed(0)}%` })
                        }
                        const temp = sr?.air_temp_c ?? ws?.temperature_c
                        if (temp !== null && temp !== undefined) {
                          items.push({ label: 'Suhu', value: `${Number(temp).toFixed(1)}°C` })
                        }
                        const wind = sr?.wind_speed_kmh ?? ws?.wind_speed_kmh
                        if (wind !== null && wind !== undefined) {
                          items.push({ label: 'Angin', value: `${Number(wind).toFixed(1)} km/jam` })
                        }
                        if (ws?.rain_probability_pct !== null && ws?.rain_probability_pct !== undefined) {
                          items.push({ label: 'Peluang Hujan', value: `${Number(ws.rain_probability_pct).toFixed(0)}%` })
                        }

                        return (
                          <div className='mt-2 rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 text-xs text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200'>
                            <p className='font-semibold'>Data Kondisi Lahan Terlampir:</p>
                            {items.length > 0 ? (
                              <div className='mt-1.5 flex flex-wrap gap-1.5'>
                                {items.map(it => (
                                  <span
                                    key={it.label}
                                    className='rounded-full bg-background/90 px-2.5 py-0.5 text-[11px] font-medium text-foreground'
                                  >
                                    {it.label}: <strong>{it.value}</strong>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <p className='mt-0.5 text-[11px] opacity-80'>Data cuaca &amp; sensor terkini ikut dikirim ke agronomis.</p>
                            )}
                          </div>
                        )
                      })()}

                      {msg.ai_diagnosis_payload && (
                        <div className='mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30'>
                          <div className='flex flex-wrap items-center justify-between gap-2'>
                            <span className='inline-flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300'>
                              <Sparkles className='size-3.5' />
                              Pra-Diagnosa AI Daun
                            </span>
                            {msg.is_agronomist_validated ? (
                              <Badge className='bg-emerald-600 text-[10px] text-white'>
                                <CheckCircle2 className='mr-1 size-3' />
                                Tervalidasi Agronomis
                              </Badge>
                            ) : (
                              <Badge variant='outline' className='border-amber-400 text-[10px] text-amber-700'>
                                <Clock className='mr-1 size-3' />
                                Menunggu Validasi Agronomis
                              </Badge>
                            )}
                          </div>
                          <p className='mt-1.5 font-semibold'>
                            Hasil:{' '}
                            {msg.ai_diagnosis_payload.disease_name ??
                              msg.ai_diagnosis_payload.disease ??
                              msg.ai_diagnosis_payload.status ??
                              'Sedang dianalisis'}
                            {msg.ai_diagnosis_payload.confidence_pct !== undefined &&
                              ` (${msg.ai_diagnosis_payload.confidence_pct}%)`}
                          </p>
                          {(msg.ai_diagnosis_payload.recommendation || msg.ai_diagnosis_payload.treatment) && (
                            <p className='mt-1 text-muted-foreground'>
                              Saran: {msg.ai_diagnosis_payload.recommendation ?? msg.ai_diagnosis_payload.treatment}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Message Composer */}
              <form onSubmit={handleSendMessage} className='space-y-3 border-t pt-3'>
                <div className='flex flex-wrap items-center justify-between gap-3 text-xs'>
                  <label className='flex items-center gap-2'>
                    <Checkbox
                      checked={attachSnapshot}
                      onCheckedChange={v => setAttachSnapshot(Boolean(v))}
                    />
                    <span>Lampirkan Snapshot Sensor Terkini</span>
                  </label>

                  <label className='inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 hover:bg-muted'>
                    <ImagePlus className='size-3.5 text-[#10B981]' />
                    <span>{leafFile ? leafFile.name : 'Upload Foto Daun (JPEG/PNG/WEBP)'}</span>
                    <input
                      type='file'
                      accept='image/jpeg,image/png,image/webp'
                      className='hidden'
                      onChange={e => setLeafFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                <div className='flex gap-2'>
                  <Input
                    disabled={!activeConsultation || uploadingLeaf}
                    placeholder='Tulis pesan ke agronomis...'
                    value={messageText}
                    onChange={e => setMessageText(e.target.value)}
                  />
                  <Button
                    type='submit'
                    disabled={!activeConsultation || uploadingLeaf || (!messageText.trim() && !leafFile)}
                    className='bg-[#10B981] text-white hover:bg-[#059669]'
                  >
                    {uploadingLeaf ? <Loader2 className='size-4 animate-spin' /> : <Send className='size-4' />}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: Field Visits */}
        <TabsContent value='visits'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader className='flex flex-row items-center justify-between'>
              <div>
                <CardTitle className='text-base'>Jadwal Kunjungan Petugas Lapangan</CardTitle>
                <CardDescription className='text-xs'>
                  Pantau status kunjungan agronomis PT Pertanian ke blok lahan Anda.
                </CardDescription>
              </div>
              {activePlot && (
                <Button
                  size='sm'
                  onClick={() => setVisitModalOpen(true)}
                  className='bg-[#10B981] text-white hover:bg-[#059669]'
                >
                  <CalendarPlus className='mr-1.5 size-4' />
                  Ajukan Kunjungan
                </Button>
              )}
            </CardHeader>
            <CardContent className='space-y-3'>
              {visits.length === 0 ? (
                <p className='rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground'>
                  Belum ada pengajuan kunjungan lapangan.
                </p>
              ) : (
                visits.map(v => (
                  <div
                    key={v.id}
                    className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs'
                  >
                    <div className='space-y-1'>
                      <div className='flex items-center gap-2'>
                        <span className='text-sm font-bold'>{v.land_plot?.plot_name ?? `Blok #${v.land_plot_id}`}</span>
                        <Badge variant='outline' className='uppercase'>
                          {v.status}
                        </Badge>
                      </div>
                      <p className='text-muted-foreground'>{v.purpose}</p>
                      {v.scheduled_at && (
                        <p className='text-emerald-700 dark:text-emerald-400'>
                          Jadwal: {new Date(v.scheduled_at).toLocaleString('id-ID')} • Petugas:{' '}
                          {v.assigned_officer?.name ?? '—'}
                        </p>
                      )}
                      {v.officer_notes && <p className='italic text-muted-foreground'>Catatan: {v.officer_notes}</p>}
                    </div>
                    {(v.status === 'requested' || v.status === 'scheduled') && (
                      <Button
                        size='sm'
                        variant='outline'
                        className='h-8 text-xs text-red-600'
                        onClick={() => cancelVisitMutation.mutate(v.id)}
                      >
                        Batalkan
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {activePlot && (
        <RequestVisitModal
          open={visitModalOpen}
          onOpenChange={setVisitModalOpen}
          plotId={activePlot.id}
          plotName={activePlot.plot_name}
        />
      )}
    </div>
  )
}
