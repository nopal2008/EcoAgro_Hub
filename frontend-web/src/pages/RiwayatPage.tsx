import { useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Copy,
  Download,
  FlaskConical,
  KeyRound,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Wrench
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ManualPhModal } from '@/components/dashboard/ManualPhModal'
import { decisionApi, iotApi, plotApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'

export default function RiwayatPage() {
  const queryClient = useQueryClient()
  const { activePlotPublicId } = useAuthStore()

  const [metric, setMetric] = useState<'temp' | 'wind' | 'ph'>('temp')
  const [compareApi, setCompareApi] = useState(true)
  const [phModalOpen, setPhModalOpen] = useState(false)

  // New IoT device form
  const [deviceCode, setDeviceCode] = useState('')
  const [connectivity, setConnectivity] = useState<'wifi' | 'lora' | 'gsm'>('wifi')
  const [oneTimeToken, setOneTimeToken] = useState<{ token: string; notice: string } | null>(null)

  // Calibration modal
  const [calDeviceId, setCalDeviceId] = useState<string | null>(null)
  const [calSensor, setCalSensor] = useState('soil_ph')
  const [calOffset, setCalOffset] = useState('0.0')

  const { data: plots = [] } = useQuery({ queryKey: ['plots'], queryFn: plotApi.listPlots })

  const activePlot = useMemo(
    () => plots.find(p => p.public_id === activePlotPublicId) ?? plots[0] ?? null,
    [plots, activePlotPublicId]
  )

  const { data: history } = useQuery({
    queryKey: ['history', activePlot?.public_id, metric, compareApi],
    queryFn: () =>
      decisionApi.getHistory(activePlot!.public_id, {
        metric,
        compare: compareApi && metric !== 'ph' ? 'api' : undefined
      }),
    enabled: Boolean(activePlot?.public_id)
  })

  const { data: devices = [] } = useQuery({
    queryKey: ['devices', activePlot?.public_id],
    queryFn: () => iotApi.listDevices(activePlot!.public_id),
    enabled: Boolean(activePlot?.public_id)
  })

  const { data: measurements = [] } = useQuery({
    queryKey: ['measurements', activePlot?.public_id],
    queryFn: () => iotApi.listMeasurements(activePlot!.public_id),
    enabled: Boolean(activePlot?.public_id)
  })

  const chartData = useMemo(() => {
    const map = new Map<string, { time: string; iot?: number; api?: number }>()

    for (const pt of history?.iot_series ?? []) {
      const label = pt.timestamp ? new Date(pt.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'

      map.set(label, { ...(map.get(label) ?? { time: label }), iot: pt.value })
    }

    for (const pt of history?.api_series ?? []) {
      const label = pt.timestamp ? new Date(pt.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'

      map.set(label, { ...(map.get(label) ?? { time: label }), api: pt.value })
    }

    return Array.from(map.values())
  }, [history])

  const handleDownloadCsv = async () => {
    if (!activePlot) return

    try {
      const blob = await decisionApi.downloadExportCsv(activePlot.public_id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')

      a.href = url
      a.download = `plot-${activePlot.public_id}-readings.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('File CSV riwayat sensor berhasil diunduh!')
    } catch (err) {
      toast.error(parseApiError(err).detail)
    }
  }

  const registerDeviceMutation = useMutation({
    mutationFn: () =>
      iotApi.registerDevice(activePlot!.public_id, {
        device_code: deviceCode.trim(),
        connectivity
      }),
    onSuccess: res => {
      setDeviceCode('')
      setOneTimeToken({ token: res.device_token, notice: res.notice })
      queryClient.invalidateQueries({ queryKey: ['devices', activePlot?.public_id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const rotateTokenMutation = useMutation({
    mutationFn: (publicId: string) => iotApi.rotateToken(publicId),
    onSuccess: res => {
      setOneTimeToken({ token: res.device_token, notice: res.notice })
      queryClient.invalidateQueries({ queryKey: ['devices', activePlot?.public_id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const revokeDeviceMutation = useMutation({
    mutationFn: (publicId: string) => iotApi.revokeDevice(publicId),
    onSuccess: () => {
      toast.success('Perangkat IoT dicabut aksesnya.')
      queryClient.invalidateQueries({ queryKey: ['devices', activePlot?.public_id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const calibrateMutation = useMutation({
    mutationFn: () =>
      iotApi.createCalibration(calDeviceId!, {
        sensor: calSensor,
        offset_value: parseFloat(calOffset),
        calibrated_at: new Date().toISOString()
      }),
    onSuccess: () => {
      toast.success('Catatan kalibrasi sensor tersimpan!')
      setCalDeviceId(null)
      queryClient.invalidateQueries({ queryKey: ['devices', activePlot?.public_id] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  if (!activePlot) {
    return (
      <Card>
        <CardContent className='p-8 text-center text-sm text-muted-foreground'>
          Pilih blok lahan terlebih dahulu.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className='space-y-5'>
      <Tabs defaultValue='charts' className='space-y-4'>
        <TabsList>
          <TabsTrigger value='charts'>
            <Activity className='mr-1.5 size-4' />
            Grafik Kondisi &amp; Unduh Data
          </TabsTrigger>
          <TabsTrigger value='devices'>
            <Radio className='mr-1.5 size-4' />
            Alat Sensor Lahan ({devices.length})
          </TabsTrigger>
          <TabsTrigger value='manual-ph'>
            <FlaskConical className='mr-1.5 size-4' />
            Catatan Cek pH ({measurements.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Charts + CSV */}
        <TabsContent value='charts'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader className='flex flex-wrap flex-row items-center justify-between gap-3'>
              <div>
                <CardTitle className='text-base'>Riwayat Kondisi Lahan — {activePlot.plot_name}</CardTitle>
                <CardDescription className='text-sm'>
                  {history?.api_comparison_available === false
                    ? 'Nilai pH tanah hanya berasal dari alat sensor lahan atau hasil cek manual.'
                    : 'Bandingkan catatan alat sensor di lahan dengan data cuaca BMKG.'}
                </CardDescription>
              </div>
              <div className='flex flex-wrap items-center gap-2'>
                <select
                  value={metric}
                  onChange={e => setMetric(e.target.value as 'temp' | 'wind' | 'ph')}
                  className='h-8 rounded-md border border-input bg-background px-2.5 text-xs'
                >
                  <option value='temp'>Suhu Udara (°C)</option>
                  <option value='wind'>Kecepatan Angin (km/jam)</option>
                  <option value='ph'>pH Tanah (Sensor IoT)</option>
                </select>
                {metric !== 'ph' && (
                  <Button
                    size='sm'
                    variant={compareApi ? 'default' : 'outline'}
                    onClick={() => setCompareApi(v => !v)}
                    className={compareApi ? 'h-8 bg-[#0EA5E9] text-xs text-white hover:bg-sky-600' : 'h-8 text-xs'}
                  >
                    Bandingkan Cuaca BMKG
                  </Button>
                )}
                <Button size='sm' variant='outline' onClick={handleDownloadCsv} className='h-8 text-xs'>
                  <Download className='mr-1.5 size-3.5' />
                  Unduh Data (CSV)
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className='h-80 w-full'>
                {chartData.length === 0 ? (
                  <div className='flex h-full items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground'>
                    Belum ada data pembacaan untuk metrik ini.
                  </div>
                ) : (
                  <ResponsiveContainer width='100%' height='100%'>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray='3 3' strokeOpacity={0.2} />
                      <XAxis dataKey='time' tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Line type='monotone' dataKey='iot' name='Sensor IoT' stroke='#10B981' strokeWidth={2} />
                      {history?.api_comparison_available !== false && compareApi && (
                        <Line type='monotone' dataKey='api' name='API BMKG/NASA' stroke='#0EA5E9' strokeWidth={2} />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: IoT Devices */}
        <TabsContent value='devices' className='space-y-4'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader>
              <CardTitle className='text-base'>Tambah Alat Sensor Baru</CardTitle>
              <CardDescription className='text-sm'>
                Kode koneksi alat hanya ditampilkan sekali setelah didaftarkan. Harap langsung dicatat atau disalin.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={e => {
                  e.preventDefault()
                  if (deviceCode.trim()) registerDeviceMutation.mutate()
                }}
                className='flex flex-wrap items-end gap-3'
              >
                <div className='min-w-[220px] flex-1 space-y-1'>
                  <Label className='text-xs'>Kode Perangkat</Label>
                  <Input
                    required
                    placeholder='ECO-NODE-BLOK-B-03'
                    value={deviceCode}
                    onChange={e => setDeviceCode(e.target.value)}
                    className='h-9 text-xs'
                  />
                </div>
                <div className='w-36 space-y-1'>
                  <Label className='text-xs'>Konektivitas</Label>
                  <select
                    value={connectivity}
                    onChange={e => setConnectivity(e.target.value as 'wifi' | 'lora' | 'gsm')}
                    className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
                  >
                    <option value='wifi'>Wi-Fi</option>
                    <option value='lora'>LoRaWAN</option>
                    <option value='gsm'>GSM / 4G</option>
                  </select>
                </div>
                <Button
                  type='submit'
                  disabled={registerDeviceMutation.isPending}
                  className='h-9 bg-[#10B981] text-xs text-white hover:bg-[#059669]'
                >
                  {registerDeviceMutation.isPending ? (
                    <Loader2 className='mr-1.5 size-3.5 animate-spin' />
                  ) : (
                    <Plus className='mr-1.5 size-3.5' />
                  )}
                  Tambah Alat Sensor
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className='grid gap-4 md:grid-cols-2'>
            {devices.map(d => (
              <Card key={d.public_id} className='rounded-xl border-border/80'>
                <CardContent className='space-y-3 p-4 text-xs'>
                  <div className='flex items-center justify-between'>
                    <div>
                      <p className='text-sm font-bold'>{d.device_code}</p>
                      <p className='text-muted-foreground'>
                        Prefix: {d.token_prefix ?? '—'} • {d.connectivity?.toUpperCase()}
                      </p>
                    </div>
                    <Badge
                      className={
                        d.status === 'online'
                          ? 'bg-emerald-500/15 text-emerald-700'
                          : 'bg-slate-200 text-slate-700'
                      }
                    >
                      {d.status === 'online' ? 'Aktif' : 'Tidak Aktif'}
                    </Badge>
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    <Button
                      size='sm'
                      variant='outline'
                      className='h-8 text-xs'
                      onClick={() => rotateTokenMutation.mutate(d.public_id)}
                    >
                      <RefreshCw className='mr-1 size-3' />
                      Buat Kode Baru
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      className='h-8 text-xs'
                      onClick={() => setCalDeviceId(d.public_id)}
                    >
                      <Wrench className='mr-1 size-3' />
                      Kalibrasi
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      className='h-8 text-xs text-red-600'
                      onClick={() => revokeDeviceMutation.mutate(d.public_id)}
                    >
                      <Trash2 className='mr-1 size-3' />
                      Putuskan Alat
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* TAB 3: Manual pH History */}
        <TabsContent value='manual-ph'>
          <Card className='rounded-xl border-border/80'>
            <CardHeader className='flex flex-row items-center justify-between'>
              <div>
                <CardTitle className='text-base'>Riwayat Pengukuran pH Manual</CardTitle>
                <CardDescription className='text-xs'>
                  Pengukuran fisik membuka kunci perhitungan dosis dolomit selama 14 hari.
                </CardDescription>
              </div>
              <Button
                size='sm'
                onClick={() => setPhModalOpen(true)}
                className='bg-[#10B981] text-white hover:bg-[#059669]'
              >
                <FlaskConical className='mr-1.5 size-4' />
                Tambah Pengukuran
              </Button>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              {measurements.length === 0 ? (
                <p className='rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground'>
                  Belum ada catatan pengukuran pH manual.
                </p>
              ) : (
                measurements.map(m => (
                  <div key={m.id} className='flex items-center justify-between rounded-xl border p-3 text-xs'>
                    <div>
                      <p className='text-sm font-bold'>pH {Number(m.soil_ph).toFixed(2)}</p>
                      <p className='text-muted-foreground'>
                        Cara cek:{' '}
                        {m.method === 'test_kit'
                          ? 'Alat Tes pH'
                          : m.method === 'lab'
                            ? 'Uji Laboratorium'
                            : m.method === 'handheld_meter'
                              ? 'Alat pH Meter'
                              : m.method}{' '}
                        • {new Date(m.measured_at).toLocaleString('id-ID')}
                      </p>
                      {m.note && <p className='mt-0.5 text-muted-foreground'>{m.note}</p>}
                    </div>
                    {m.lab_reference && <Badge variant='outline'>{m.lab_reference}</Badge>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* One-Time Copy Device Token Modal */}
      <Dialog open={Boolean(oneTimeToken)} onOpenChange={() => setOneTimeToken(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <KeyRound className='size-5 text-amber-500' />
              Token Perangkat IoT (Tampil Sekali!)
            </DialogTitle>
            <DialogDescription>{oneTimeToken?.notice}</DialogDescription>
          </DialogHeader>
          <div className='rounded-lg border bg-muted p-3 font-mono text-xs break-all'>
            {oneTimeToken?.token}
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                if (oneTimeToken) {
                  navigator.clipboard.writeText(oneTimeToken.token)
                  toast.success('Token disalin ke clipboard!')
                }
              }}
              className='bg-[#10B981] text-white hover:bg-[#059669]'
            >
              <Copy className='mr-1.5 size-4' />
              Salin Token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Calibration Modal */}
      <Dialog open={Boolean(calDeviceId)} onOpenChange={() => setCalDeviceId(null)}>
        <DialogContent className='sm:max-w-sm'>
          <DialogHeader>
            <DialogTitle>Catat Kalibrasi Sensor</DialogTitle>
          </DialogHeader>
          <div className='space-y-3'>
            <div className='space-y-1'>
              <Label className='text-xs'>Sensor</Label>
              <select
                value={calSensor}
                onChange={e => setCalSensor(e.target.value)}
                className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
              >
                <option value='soil_ph'>soil_ph</option>
                <option value='soil_moisture'>soil_moisture</option>
                <option value='air_temp'>air_temp</option>
                <option value='humidity'>humidity</option>
                <option value='wind'>wind</option>
              </select>
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>Offset Value</Label>
              <Input
                type='number'
                step='0.01'
                value={calOffset}
                onChange={e => setCalOffset(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setCalDeviceId(null)}>
              Batal
            </Button>
            <Button
              onClick={() => calibrateMutation.mutate()}
              className='bg-[#10B981] text-white hover:bg-[#059669]'
            >
              Simpan Kalibrasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ManualPhModal
        open={phModalOpen}
        onOpenChange={setPhModalOpen}
        plotPublicId={activePlot.public_id}
        plotName={activePlot.plot_name}
      />
    </div>
  )
}
