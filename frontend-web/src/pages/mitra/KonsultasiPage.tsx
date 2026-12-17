import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Calendar, CheckCircle2, MessageSquare, Send } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { companyApi, consultationApi, visitApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'

export default function MitraKonsultasiPage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const [selectedConsultId, setSelectedConsultId] = useState<number | null>(null)
  const [replyText, setReplyText] = useState('')

  const [scheduleTime, setScheduleTime] = useState(() =>
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 16)
  )

  const [conflictAlert, setConflictAlert] = useState<string | null>(null)

  const { data: consultations = [] } = useQuery({
    queryKey: ['company-consultations'],
    queryFn: () => companyApi.consultations()
  })

  const activeConsult = consultations.find(c => c.id === selectedConsultId) ?? consultations[0] ?? null

  const { data: messages = [] } = useQuery({
    queryKey: ['consultation-messages', activeConsult?.id],
    queryFn: () => consultationApi.listMessages(activeConsult!.id),
    enabled: Boolean(activeConsult?.id)
  })

  const { data: visits = [] } = useQuery({
    queryKey: ['visits'],
    queryFn: visitApi.list
  })

  const sendReplyMutation = useMutation({
    mutationFn: () => consultationApi.sendMessage(activeConsult!.id, { message: replyText }),
    onSuccess: () => {
      setReplyText('')
      toast.success('Balasan agronomis terkirim!')
      queryClient.invalidateQueries({ queryKey: ['consultation-messages', activeConsult?.id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const resolveConsultMutation = useMutation({
    mutationFn: (id: number) => consultationApi.resolveConsultation(id),
    onSuccess: () => {
      toast.success('Konsultasi ditandai selesai.')
      queryClient.invalidateQueries({ queryKey: ['company-consultations'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const scheduleVisitMutation = useMutation({
    mutationFn: (visitId: number) =>
      visitApi.update(visitId, {
        status: 'scheduled',
        assigned_officer_id: user?.id,
        scheduled_at: new Date(scheduleTime).toISOString()
      }),
    onSuccess: () => {
      setConflictAlert(null)
      toast.success('Jadwal kunjungan petugas lapangan dikonfirmasi!')
      queryClient.invalidateQueries({ queryKey: ['visits'] })
    },
    onError: err => {
      const problem = parseApiError(err)

      if (problem.isOfficerDoubleBooked) {
        setConflictAlert(problem.detail)
        toast.error('Bentrok jadwal petugas ±2 jam! Pilih waktu lain.')
      } else {
        toast.error(problem.detail)
      }
    }
  })

  return (
    <Tabs defaultValue='consultations' className='space-y-4'>
      <TabsList>
        <TabsTrigger value='consultations'>
          <MessageSquare className='mr-1.5 size-4' />
          Konsultasi Petani ({consultations.length})
        </TabsTrigger>
        <TabsTrigger value='visits'>
          <Calendar className='mr-1.5 size-4' />
          Jadwal Kunjungan Lapangan ({visits.length})
        </TabsTrigger>
      </TabsList>

      <TabsContent value='consultations' className='grid gap-5 lg:grid-cols-12'>
        <Card className='rounded-xl border-border/80 lg:col-span-4'>
          <CardHeader>
            <CardTitle className='text-base'>Antrean Konsultasi</CardTitle>
          </CardHeader>
          <CardContent className='space-y-2'>
            {consultations.map(c => (
              <button
                key={c.id}
                type='button'
                onClick={() => setSelectedConsultId(c.id)}
                className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                  activeConsult?.id === c.id ? 'border-[#10B981] bg-emerald-50/50 dark:bg-emerald-950/30' : ''
                }`}
              >
                <div className='flex items-center justify-between'>
                  <span className='font-bold'>{c.subject}</span>
                  <Badge variant='outline' className='text-[11px]'>
                    {c.status === 'open' ? 'Aktif' : c.status === 'resolved' ? 'Selesai' : c.status}
                  </Badge>
                </div>
                <p className='mt-1 text-muted-foreground'>
                  {c.client?.name} • {c.land_plot?.plot_name}
                </p>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className='rounded-xl border-border/80 lg:col-span-8'>
          <CardHeader className='flex flex-row items-center justify-between border-b pb-3'>
            <div>
              <CardTitle className='text-base'>{activeConsult?.subject ?? 'Pilih Konsultasi'}</CardTitle>
              <CardDescription className='text-xs'>
                {activeConsult?.client?.name} — {activeConsult?.land_plot?.plot_name}
              </CardDescription>
            </div>
            {activeConsult && activeConsult.status === 'open' && (
              <Button
                size='sm'
                variant='outline'
                onClick={() => resolveConsultMutation.mutate(activeConsult.id)}
              >
                <CheckCircle2 className='mr-1.5 size-3.5 text-[#10B981]' />
                Tutup Sesi
              </Button>
            )}
          </CardHeader>
          <CardContent className='space-y-4 pt-4'>
            <div className='max-h-96 space-y-2.5 overflow-y-auto'>
              {messages.map(m => (
                <div key={m.id} className='rounded-xl border p-3 text-xs'>
                  <p className='font-bold'>{m.sender?.name ?? 'User'}</p>
                  <p className='mt-1 text-sm'>{m.message}</p>
                </div>
              ))}
            </div>
            {activeConsult && (
              <form
                onSubmit={e => {
                  e.preventDefault()
                  if (replyText.trim()) sendReplyMutation.mutate()
                }}
                className='flex gap-2 border-t pt-3'
              >
                <Input
                  placeholder='Tulis rekomendasi agronomis...'
                  value={replyText}
                  onChange={e => setReplyText(e.target.value)}
                />
                <Button
                  type='submit'
                  disabled={!replyText.trim() || sendReplyMutation.isPending}
                  className='bg-[#10B981] text-white hover:bg-[#059669]'
                >
                  <Send className='size-4' />
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value='visits' className='space-y-4'>
        {conflictAlert && (
          <div className='flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-800'>
            <AlertTriangle className='mt-0.5 size-4 shrink-0 text-red-600' />
            <div>
              <p className='font-bold'>Jadwal Petugas Bentrok</p>
              <p>{conflictAlert}</p>
            </div>
          </div>
        )}

        <Card className='rounded-xl border-border/80'>
          <CardHeader className='flex flex-wrap flex-row items-center justify-between gap-2'>
            <div>
              <CardTitle className='text-base'>Penjadwalan Petugas Lapangan</CardTitle>
              <CardDescription className='text-xs'>
                Sistem otomatis mencegah bentrok jadwal petugas dalam rentang ±2 jam.
              </CardDescription>
            </div>
            <Input
              type='datetime-local'
              value={scheduleTime}
              onChange={e => setScheduleTime(e.target.value)}
              className='h-8 w-56 text-xs'
            />
          </CardHeader>
          <CardContent className='space-y-3'>
            {visits.map(v => (
              <div key={v.id} className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs'>
                <div>
                  <div className='flex items-center gap-2'>
                    <span className='font-bold'>{v.land_plot?.plot_name ?? `Blok #${v.land_plot_id}`}</span>
                    <Badge variant='outline'>
                      {v.status === 'requested'
                        ? 'Menunggu Jadwal'
                        : v.status === 'scheduled'
                          ? 'Terjadwal'
                          : v.status === 'completed'
                            ? 'Selesai'
                            : v.status === 'cancelled'
                              ? 'Dibatalkan'
                              : v.status}
                    </Badge>
                  </div>
                  <p className='mt-1 text-muted-foreground'>{v.purpose}</p>
                  {v.scheduled_at && (
                    <p className='mt-0.5 text-emerald-700'>
                      Terjadwal: {new Date(v.scheduled_at).toLocaleString('id-ID')}
                    </p>
                  )}
                </div>
                {v.status === 'requested' && (
                  <Button
                    size='sm'
                    disabled={scheduleVisitMutation.isPending}
                    onClick={() => scheduleVisitMutation.mutate(v.id)}
                    className='bg-[#10B981] text-white hover:bg-[#059669]'
                  >
                    Jadwalkan Saya
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}
