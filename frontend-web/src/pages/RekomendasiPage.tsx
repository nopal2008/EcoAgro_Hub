import { useMemo, useState } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clock,
  CloudRain,
  Droplets,
  FlaskConical,
  Info,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Thermometer,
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

/* -------------------------------------------------------------------------- */
/* Helpers terjemahan bahasa awam untuk petani                                */
/* -------------------------------------------------------------------------- */

function labelSoilType(soil?: string | null): string {
  switch ((soil ?? '').toLowerCase()) {
    case 'loam':
    case 'lempung':
      return 'Tanah Lempung (Subur)'
    case 'sandy':
    case 'berpasir':
      return 'Tanah Berpasir'
    case 'clay':
    case 'liat':
      return 'Tanah Liat'
    case 'peat':
    case 'gambut':
      return 'Tanah Gambut'
    default:
      return soil || 'Belum diatur'
  }
}

function labelSeason(phase?: string | null): string {
  switch ((phase ?? '').toLowerCase()) {
    case 'wet':
    case 'hujan':
      return 'Musim Hujan'
    case 'dry':
    case 'kemarau':
      return 'Musim Kemarau'
    case 'transition':
    case 'pancaroba':
      return 'Pancaroba'
    case 'semua':
    case 'all':
      return 'Semua Musim'
    default:
      return phase || '—'
  }
}

function labelDataSource(source?: string | null): string {
  switch ((source ?? '').toLowerCase()) {
    case 'iot':
      return 'Sensor IoT Lahan'
    case 'manual':
      return 'Pengukuran Manual'
    case 'api':
      return 'Data Cuaca BMKG / Satelit'
    case 'estimate':
      return 'Perkiraan Awal'
    default:
      return 'Sistem'
  }
}

function labelRiskStatus(risk?: string | null): { text: string; className: string } {
  switch ((risk ?? '').toLowerCase()) {
    case 'critical':
    case 'high':
      return {
        text: 'Perlu Tindakan Segera',
        className: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300'
      }
    case 'warning':
    case 'moderate':
    case 'medium':
      return {
        text: 'Perlu Perhatian',
        className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300'
      }
    default:
      return {
        text: 'Kondisi Aman',
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300'
      }
  }
}

function formatDateId(dateStr?: string | null): string {
  if (!dateStr) return '—'
  const d = new Date(dateStr)

  if (Number.isNaN(d.getTime())) return dateStr

  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

function formatSlotTime(startIso?: string, endIso?: string): string {
  if (!startIso) return '—'
  const s = new Date(startIso)
  const e = endIso ? new Date(endIso) : null

  if (Number.isNaN(s.getTime())) return startIso

  const day = s.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })
  const tStart = s.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  const tEnd = e && !Number.isNaN(e.getTime()) ? e.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''

  return tEnd ? `${day}, ${tStart} – ${tEnd}` : `${day}, ${tStart}`
}

/* -------------------------------------------------------------------------- */
/* Kartu Hasil Ramah Petani (Tanpa JSON mentah / istilah developer)           */
/* -------------------------------------------------------------------------- */

function DolomiteResultCard({ data }: { data: Record<string, unknown> }) {
  const outputs = (data.outputs ?? {}) as Record<string, unknown>
  const inputs = (data.inputs ?? {}) as Record<string, unknown>

  const needsLiming = Boolean(outputs.needs_liming)
  const doseTotalKg = Number(outputs.dose_total_kg ?? outputs.dosage_kg ?? 0)
  const dosePerHa = Number(outputs.dose_kg_per_ha ?? 0)
  const message = String(outputs.message ?? '')
  const cycleWarning = outputs.cycle_warning ? String(outputs.cycle_warning) : null
  const needsReview = Boolean(outputs.needs_review)

  const currentPh = inputs.soil_ph !== undefined ? Number(inputs.soil_ph) : null
  const targetPh = inputs.target_ph !== undefined ? Number(inputs.target_ph) : null
  const areaHa = inputs.area_hectares !== undefined ? Number(inputs.area_hectares) : null
  const confidencePct = data.confidence !== undefined ? Math.round(Number(data.confidence) * 100) : null

  return (
    <div className='space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20'>
      {/* Status & Angka Utama */}
      <div className='flex flex-wrap items-start justify-between gap-3'>
        <div>
          <span
            className={
              needsLiming
                ? 'inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200'
                : 'inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
            }
          >
            {needsLiming ? <AlertTriangle className='size-3.5' /> : <CheckCircle2 className='size-3.5' />}
            {needsLiming ? 'Perlu Pengapuran Dolomit' : 'pH Tanah Sudah Ideal'}
          </span>

          {needsLiming ? (
            <div className='mt-2.5 flex items-baseline gap-2'>
              <span className='text-3xl font-extrabold tracking-tight text-emerald-900 tabular-nums dark:text-emerald-100'>
                {doseTotalKg.toLocaleString('id-ID')} kg
              </span>
              <span className='text-sm font-medium text-muted-foreground'>
                kapur dolomit total ({dosePerHa.toLocaleString('id-ID')} kg/Ha)
              </span>
            </div>
          ) : (
            <p className='mt-2.5 text-lg font-bold text-emerald-900 dark:text-emerald-100'>
              Tidak perlu menabur kapur saat ini
            </p>
          )}
        </div>
      </div>

      {/* Saran Praktis untuk Petani */}
      {message && (
        <div className='rounded-xl border border-emerald-200/80 bg-background p-3.5 dark:border-emerald-900/50'>
          <p className='text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400'>
            Anjuran di Lapangan
          </p>
          <p className='mt-1 text-sm leading-relaxed font-medium text-foreground'>{message}</p>
        </div>
      )}

      {/* Peringatan Siklus Tanam / Dosis Tinggi */}
      {cycleWarning && (
        <div className='flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'>
          <AlertTriangle className='mt-0.5 size-4 shrink-0 text-amber-600' />
          <p className='leading-relaxed'>{cycleWarning}</p>
        </div>
      )}

      {needsReview && (
        <div className='flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'>
          <ShieldAlert className='mt-0.5 size-4 shrink-0 text-red-600' />
          <p className='leading-relaxed'>
            Kebutuhan kapur cukup tinggi. Sebaiknya konsultasikan dulu dengan agronomis PT Pertanian sebelum aplikasi.
          </p>
        </div>
      )}

      {/* Ringkasan Dasar Perhitungan */}
      <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
        <div className='rounded-xl bg-background/90 px-3 py-2'>
          <p className='text-[11px] text-muted-foreground'>pH Saat Ini → Target</p>
          <p className='text-sm font-bold text-foreground tabular-nums'>
            {currentPh !== null ? currentPh.toFixed(1) : '—'} → {targetPh !== null ? targetPh.toFixed(1) : '—'}
          </p>
        </div>
        <div className='rounded-xl bg-background/90 px-3 py-2'>
          <p className='text-[11px] text-muted-foreground'>Luas Lahan</p>
          <p className='text-sm font-bold text-foreground tabular-nums'>
            {areaHa !== null ? `${areaHa.toFixed(2)} Ha` : '—'}
          </p>
        </div>
        <div className='col-span-2 rounded-xl bg-background/90 px-3 py-2 sm:col-span-1'>
          <p className='text-[11px] text-muted-foreground'>Sumber Data</p>
          <p className='text-sm font-bold text-foreground'>
            {labelDataSource(String(data.data_source ?? ''))}
            {confidencePct !== null ? ` (${confidencePct}%)` : ''}
          </p>
        </div>
      </div>
    </div>
  )
}

function SprayWindowResultCard({ data }: { data: Record<string, unknown> }) {
  const outputs = (data.outputs ?? {}) as Record<string, unknown>
  const current = (outputs.current ?? {}) as Record<string, unknown>
  const bestWindow = outputs.best_window as Record<string, unknown> | null | undefined
  const slots = Array.isArray(outputs.slots) ? (outputs.slots as Array<Record<string, unknown>>) : []

  const isSafeNow = Boolean(current.is_safe)

  return (
    <div className='space-y-3 rounded-2xl border border-sky-200 bg-sky-50/40 p-4 dark:border-sky-900/60 dark:bg-sky-950/20'>
      {/* Status Penyemprotan Saat Ini */}
      <div
        className={
          isSafeNow
            ? 'rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/40'
            : 'rounded-xl border border-red-200 bg-red-50 p-3.5 dark:border-red-900/60 dark:bg-red-950/40'
        }
      >
        <div className='flex items-center gap-2'>
          {isSafeNow ? (
            <ShieldCheck className='size-5 text-emerald-600' />
          ) : (
            <ShieldAlert className='size-5 text-red-600' />
          )}
          <p
            className={
              isSafeNow
                ? 'text-base font-bold text-emerald-900 dark:text-emerald-200'
                : 'text-base font-bold text-red-900 dark:text-red-200'
            }
          >
            {isSafeNow ? 'Aman untuk Menyemprot Sekarang' : 'Sebaiknya Tunda Penyemprotan'}
          </p>
        </div>
        {Boolean(current.reason) && (
          <p className='mt-1.5 text-sm text-foreground'>{String(current.reason)}</p>
        )}
        {Boolean(current.recommendation) && (
          <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>{String(current.recommendation)}</p>
        )}
      </div>

      {/* Waktu Terbaik Berikutnya */}
      {bestWindow && (
        <div className='rounded-xl border border-sky-200/80 bg-background p-3 dark:border-sky-900/50'>
          <p className='text-xs font-semibold text-sky-700 dark:text-sky-400'>Waktu Penyemprotan Terbaik</p>
          <p className='mt-0.5 text-sm font-bold text-foreground'>
            {formatSlotTime(String(bestWindow.start_at ?? ''), String(bestWindow.end_at ?? ''))}
          </p>
          <p className='mt-0.5 text-xs text-muted-foreground'>
            Angin {Number(bestWindow.wind_speed_kmh ?? 0).toFixed(1)} km/jam · Peluang hujan{' '}
            {Number(bestWindow.rain_probability_pct ?? 0).toFixed(0)}%
          </p>
        </div>
      )}

      {/* Prakiraan Slot 24 Jam ke Depan (8 slot x 3 jam) */}
      {slots.length > 0 && (
        <div className='space-y-1.5'>
          <p className='text-xs font-semibold text-muted-foreground'>Prakiraan Kondisi per 3 Jam</p>
          <div className='grid max-h-52 gap-1.5 overflow-y-auto pr-1'>
            {slots.slice(0, 8).map((slot, idx) => {
              const safe = Boolean(slot.is_safe)

              return (
                <div
                  key={idx}
                  className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-background px-3 py-2 text-xs'
                >
                  <div className='flex items-center gap-2'>
                    <Clock className='size-3.5 text-muted-foreground' />
                    <span className='font-medium text-foreground'>
                      {formatSlotTime(String(slot.start_at ?? ''), String(slot.end_at ?? ''))}
                    </span>
                  </div>
                  <div className='flex items-center gap-2'>
                    <span className='text-[11px] text-muted-foreground tabular-nums'>
                      Angin {Number(slot.wind_speed_kmh ?? 0).toFixed(0)} km/j · Hujan{' '}
                      {Number(slot.rain_probability_pct ?? 0).toFixed(0)}%
                    </span>
                    <Badge
                      className={
                        safe
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : 'bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-950/70 dark:text-red-300'
                      }
                    >
                      {safe ? 'Aman' : 'Tunda'}
                    </Badge>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function CropMatchResultCard({ data }: { data: Record<string, unknown> }) {
  const outputs = (data.outputs ?? {}) as Record<string, unknown>
  const inputs = (data.inputs ?? {}) as Record<string, unknown>
  const phEstimated = Boolean(outputs.ph_estimated)
  const recommendations = Array.isArray(outputs.recommendations)
    ? (outputs.recommendations as Array<Record<string, unknown>>)
    : []

  return (
    <div className='space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20'>
      {/* Ringkasan Kondisi Dasar */}
      <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
        <span className='rounded-full bg-background px-2.5 py-1 font-medium text-foreground'>
          pH Tanah: {inputs.soil_ph !== undefined ? Number(inputs.soil_ph).toFixed(1) : '—'}
        </span>
        <span className='rounded-full bg-background px-2.5 py-1 font-medium text-foreground'>
          Suhu: {inputs.temperature_c !== undefined ? `${Number(inputs.temperature_c).toFixed(1)}°C` : '—'}
        </span>
        <span className='rounded-full bg-background px-2.5 py-1 font-medium text-foreground'>
          {labelSeason(String(inputs.season_phase ?? ''))}
        </span>
      </div>

      {phEstimated && (
        <div className='flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'>
          <Info className='mt-0.5 size-4 shrink-0 text-amber-600' />
          <p>Nilai pH masih berupa perkiraan. Masukkan pH manual agar kecocokan tanaman makin akurat.</p>
        </div>
      )}

      {recommendations.length === 0 ? (
        <p className='text-sm text-muted-foreground'>Belum ada data tanaman untuk dicocokkan.</p>
      ) : (
        <div className='space-y-2.5'>
          {recommendations.map((item, idx) => {
            const score = Number(item.match_score_pct ?? 0)
            const name = String(item.crop ?? 'Tanaman')
            const rawReason = String(item.reasoning_summary ?? item.reasoning ?? '')
            const reason = rawReason
              .replaceAll('(wet)', '(Musim Hujan)')
              .replaceAll('(dry)', '(Musim Kemarau)')
              .replaceAll('(transition)', '(Pancaroba)')
            const barColor = score >= 80 ? 'bg-emerald-500' : score >= 60 ? 'bg-amber-500' : 'bg-red-500'
            const badgeColor =
              score >= 80
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                : score >= 60
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                  : 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300'

            return (
              <div key={idx} className='rounded-xl border border-border/70 bg-background p-3.5'>
                <div className='flex items-center justify-between gap-2'>
                  <div className='flex items-center gap-2'>
                    <span className='flex size-6 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'>
                      {idx + 1}
                    </span>
                    <span className='text-sm font-bold text-foreground'>{name}</span>
                    {idx === 0 && score >= 70 && (
                      <Badge className='bg-emerald-600 text-[10px] text-white'>Paling Cocok</Badge>
                    )}
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${badgeColor}`}>
                    {score.toFixed(0)}% Cocok
                  </span>
                </div>

                {/* Progress Bar Kecocokan */}
                <div className='mt-2 h-2 w-full overflow-hidden rounded-full bg-muted'>
                  <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${score}%` }} />
                </div>

                {reason && <p className='mt-2 text-xs leading-relaxed text-muted-foreground'>{reason}</p>}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function WaterBalanceResultCard({ data }: { data: Record<string, unknown> }) {
  const outputs = (data.outputs ?? {}) as Record<string, unknown>
  const inputs = (data.inputs ?? {}) as Record<string, unknown>
  const advice = String(outputs.advice ?? 'not_available')
  const balance = outputs.water_balance_mm !== null && outputs.water_balance_mm !== undefined ? Number(outputs.water_balance_mm) : null

  const adviceInfo = {
    irrigate: {
      title: 'Lahan Perlu Disiram',
      desc: 'Penguapan air lebih besar dari curah hujan atau tanah mulai kering. Jadwalkan penyiraman secukupnya.',
      style: 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
    },
    drain: {
      title: 'Air Berlebih — Cek Saluran Pembuangan',
      desc: 'Curah hujan atau kelembaban tanah tinggi. Pastikan parit/drainase lancar agar akar tidak tergenang.',
      style: 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200'
    },
    balanced: {
      title: 'Ketersediaan Air Seimbang',
      desc: 'Kondisi air dan kelembaban tanah terpantau cukup baik. Lanjutkan perawatan rutin.',
      style: 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
    },
    not_available: {
      title: 'Data Cuaca Belum Tersedia',
      desc: 'Silakan tekan tombol "Sinkronkan Cuaca" di halaman Dashboard terlebih dahulu agar kebutuhan air bisa dihitung.',
      style: 'border-border bg-muted/40 text-foreground'
    }
  }[advice] ?? {
    title: 'Data Air Belum Tersedia',
    desc: 'Sinkronkan cuaca terlebih dahulu untuk melihat saran pengairan.',
    style: 'border-border bg-muted/40 text-foreground'
  }

  return (
    <div className={`space-y-3 rounded-2xl border p-4 ${adviceInfo.style}`}>
      <div>
        <p className='text-xs font-semibold uppercase tracking-wide opacity-75'>Hasil Cek Kebutuhan Air</p>
        <p className='mt-1 text-base font-bold'>{adviceInfo.title}</p>
        <p className='mt-1 text-xs leading-relaxed opacity-90'>{adviceInfo.desc}</p>
      </div>

      <div className='grid grid-cols-3 gap-2'>
        <div className='rounded-xl bg-background/90 px-3 py-2 text-foreground'>
          <p className='text-[11px] text-muted-foreground'>Curah Hujan</p>
          <p className='text-sm font-bold tabular-nums'>
            {inputs.rainfall_mm !== null && inputs.rainfall_mm !== undefined ? `${Number(inputs.rainfall_mm).toFixed(1)} mm` : '—'}
          </p>
        </div>
        <div className='rounded-xl bg-background/90 px-3 py-2 text-foreground'>
          <p className='text-[11px] text-muted-foreground'>Penguapan</p>
          <p className='text-sm font-bold tabular-nums'>
            {inputs.et0_mm !== null && inputs.et0_mm !== undefined ? `${Number(inputs.et0_mm).toFixed(1)} mm` : '—'}
          </p>
        </div>
        <div className='rounded-xl bg-background/90 px-3 py-2 text-foreground'>
          <p className='text-[11px] text-muted-foreground'>Selisih Air</p>
          <p className='text-sm font-bold tabular-nums'>
            {balance !== null ? `${balance > 0 ? '+' : ''}${balance} mm` : '—'}
          </p>
        </div>
      </div>
    </div>
  )
}

function HarvestProjectionResultCard({ data }: { data: Record<string, unknown> }) {
  const outputs = (data.outputs ?? {}) as Record<string, unknown>
  const noActiveCycle = outputs.status === 'no_active_cycle'

  if (noActiveCycle) {
    return (
      <div className='flex items-start gap-3 rounded-2xl border border-dashed border-border bg-muted/30 p-4'>
        <CalendarDays className='mt-0.5 size-5 shrink-0 text-muted-foreground' />
        <div>
          <p className='text-sm font-bold text-foreground'>Belum Ada Tanaman Aktif di Lahan Ini</p>
          <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>
            Catat jadwal mulai tanam di menu <strong>Kalender Musim</strong> agar perkiraan tanggal panen muncul di sini.
          </p>
        </div>
      </div>
    )
  }

  const cropName = String(outputs.crop_name ?? 'Tanaman Aktif')
  const plantingDate = outputs.planting_date ? String(outputs.planting_date) : null
  const harvestDate = outputs.estimated_harvest_date ? String(outputs.estimated_harvest_date) : null
  const yieldTons = outputs.estimated_yield_tons !== null && outputs.estimated_yield_tons !== undefined
    ? Number(outputs.estimated_yield_tons)
    : null

  return (
    <div className='space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20'>
      <div className='flex items-center justify-between gap-2'>
        <div>
          <p className='text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400'>
            Perkiraan Panen
          </p>
          <p className='mt-0.5 text-base font-bold text-foreground'>{cropName}</p>
        </div>
        {yieldTons !== null && (
          <Badge className='bg-emerald-600 px-3 py-1 text-sm font-bold text-white'>
            ± {yieldTons.toLocaleString('id-ID')} Ton
          </Badge>
        )}
      </div>

      <div className='grid grid-cols-2 gap-2'>
        <div className='rounded-xl bg-background/90 px-3 py-2'>
          <p className='text-[11px] text-muted-foreground'>Mulai Tanam</p>
          <p className='text-sm font-bold text-foreground'>{formatDateId(plantingDate)}</p>
        </div>
        <div className='rounded-xl bg-background/90 px-3 py-2'>
          <p className='text-[11px] text-muted-foreground'>Perkiraan Panen</p>
          <p className='text-sm font-bold text-emerald-700 dark:text-emerald-400'>{formatDateId(harvestDate)}</p>
        </div>
      </div>

      {yieldTons === null && (
        <p className='text-xs text-muted-foreground'>
          Perkiraan bobot panen (ton) akan tampil otomatis setelah data potensi hasil divalidasi agronomis mitra.
        </p>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Halaman Utama Rekomendasi                                                  */
/* -------------------------------------------------------------------------- */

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
      const labelMap: Record<string, string> = {
        dolomite: 'Kebutuhan kapur dolomit berhasil dihitung!',
        spray_window: 'Jadwal aman penyemprotan berhasil dicek!',
        crop_match: 'Rekomendasi tanaman cocok sudah siap!',
        water_balance: 'Kebutuhan air lahan berhasil dicek!',
        harvest_projection: 'Perkiraan panen berhasil dimuat!'
      }
      toast.success(labelMap[kind] ?? 'Perhitungan selesai!')
    },
    onError: err => {
      const problem: ApiProblemError = parseApiError(err)

      if (problem.isDoseLocked) {
        setDoseLockedMessage(problem.detail)
        toast.warning('Masukkan hasil cek pH tanah dulu agar dosis kapur akurat dan aman.')
      } else {
        toast.error(problem.detail)
      }
    }
  })

  if (!activePlot) {
    return (
      <Card className='rounded-2xl'>
        <CardContent className='p-8 text-center text-sm text-muted-foreground'>
          Pilih atau buat blok lahan terlebih dahulu untuk melihat saran perawatan lahan.
        </CardContent>
      </Card>
    )
  }

  const runningKind = runCalcMutation.isPending ? runCalcMutation.variables : null

  const summaryObj = (summary ?? {}) as Record<string, unknown>
  const summaryAgronomy = (summaryObj.agronomy ?? {}) as Record<string, unknown>
  const summaryDolomite = summaryAgronomy.dolomite as Record<string, unknown> | null | undefined
  const summarySpray = summaryAgronomy.spray_window as Record<string, unknown> | null | undefined
  const summaryDoseLocked = Boolean(summaryObj.dose_locked)
  const summaryAlerts = Array.isArray(summaryObj.alerts) ? (summaryObj.alerts as Array<Record<string, unknown>>) : []
  const summaryTasks = Array.isArray(summaryObj.pending_tasks)
    ? (summaryObj.pending_tasks as Array<Record<string, unknown>>)
    : []
  const summaryCrops = Array.isArray(summaryObj.crop_recommendations)
    ? (summaryObj.crop_recommendations as Array<Record<string, unknown>>)
    : []
  const riskBadge = labelRiskStatus(activePlot.risk_status)

  return (
    <div className='space-y-5'>
      {/* Strip Info Lahan Aktif — Jelas & Ringkas */}
      <div className='flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-5 py-4'>
        <div>
          <p className='text-xs font-medium text-muted-foreground'>Lahan yang Sedang Dicek</p>
          <h2 className='text-lg font-bold text-foreground'>{activePlot.plot_name}</h2>
          <p className='mt-0.5 text-sm text-muted-foreground'>
            Luas <strong>{Number(activePlot.area_hectares).toFixed(2)} Ha</strong> ·{' '}
            <strong>{labelSoilType(activePlot.soil_type)}</strong> · Target pH{' '}
            <strong>{activePlot.target_ph ?? 6.4}</strong>
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant='outline' className={`px-3 py-1 text-xs font-semibold ${riskBadge.className}`}>
            {riskBadge.text}
          </Badge>
          <Button size='sm' variant='outline' className='rounded-full' onClick={() => setPhModalOpen(true)}>
            <FlaskConical className='mr-1.5 size-4 text-[#10B981]' />
            Catat pH Tanah
          </Button>
        </div>
      </div>

      {/* 409 dose_locked Banner (Bahasa sederhana untuk petani) */}
      {doseLockedMessage && (
        <div className='flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'>
          <div className='flex items-start gap-3'>
            <Lock className='mt-0.5 size-5 shrink-0 text-amber-600' />
            <div>
              <p className='font-bold'>Perlu Data pH Tanah Dulu Sebelum Menghitung Kapur</p>
              <p className='mt-0.5 text-xs leading-relaxed opacity-90'>
                Agar takaran kapur tidak salah dan tidak merusak tanaman, silakan masukkan hasil cek pH tanah terbaru
                Anda (dari alat cek pH / test kit).
              </p>
            </div>
          </div>
          <Button
            size='sm'
            onClick={() => setPhModalOpen(true)}
            className='rounded-full bg-amber-600 text-white hover:bg-amber-700'
          >
            <FlaskConical className='mr-1.5 size-4' />
            Masukkan Nilai pH Sekarang
          </Button>
        </div>
      )}

      <Tabs defaultValue='calculators' className='space-y-4'>
        <TabsList className='h-auto flex-wrap'>
          <TabsTrigger value='calculators' className='px-4 py-2 text-sm'>
            Kalkulator &amp; Saran Lahan
          </TabsTrigger>
          <TabsTrigger value='crops' className='px-4 py-2 text-sm'>
            Daftar Tanaman ({crops.length})
          </TabsTrigger>
          <TabsTrigger value='summary' className='px-4 py-2 text-sm'>
            Ringkasan Kondisi Lahan
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: KALKULATOR RAMAH PETANI */}
        <TabsContent value='calculators' className='grid gap-5 md:grid-cols-2'>
          {/* 1. Kebutuhan Kapur Dolomit */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Calculator className='size-5 text-[#10B981]' />
                Hitung Kebutuhan Kapur Dolomit
              </CardTitle>
              <CardDescription className='text-sm leading-relaxed'>
                Cari tahu berapa kilogram kapur dolomit yang perlu ditabur agar tanah tidak terlalu asam (target pH{' '}
                {activePlot.target_ph ?? 6.4}).
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='default'
                  disabled={runCalcMutation.isPending}
                  onClick={() => runCalcMutation.mutate('dolomite')}
                  className='rounded-full bg-[#10B981] px-5 text-white hover:bg-[#059669]'
                >
                  {runningKind === 'dolomite' && <Loader2 className='mr-2 size-4 animate-spin' />}
                  Hitung Dosis Kapur
                </Button>
                <Button
                  size='default'
                  variant='outline'
                  className='rounded-full'
                  onClick={() => setPhModalOpen(true)}
                >
                  <FlaskConical className='mr-1.5 size-4' />
                  Input pH Manual
                </Button>
              </div>
              {calcResults.dolomite && <DolomiteResultCard data={calcResults.dolomite} />}
            </CardContent>
          </Card>

          {/* 2. Jadwal Aman Penyemprotan */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Wind className='size-5 text-sky-500' />
                Jadwal Aman Penyemprotan (48 Jam)
              </CardTitle>
              <CardDescription className='text-sm leading-relaxed'>
                Cek apakah sekarang aman menyemprot pupuk daun atau pestisida, atau sebaiknya ditunda karena angin
                kencang dan hujan.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              <Button
                size='default'
                disabled={runCalcMutation.isPending}
                onClick={() => runCalcMutation.mutate('spray_window')}
                className='rounded-full bg-sky-600 px-5 text-white hover:bg-sky-700'
              >
                {runningKind === 'spray_window' && <Loader2 className='mr-2 size-4 animate-spin' />}
                Cek Waktu Aman Semprot
              </Button>
              {calcResults.spray_window && <SprayWindowResultCard data={calcResults.spray_window} />}
            </CardContent>
          </Card>

          {/* 3. Rekomendasi Tanaman Cocok */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Sprout className='size-5 text-emerald-500' />
                Rekomendasi Tanaman Cocok
              </CardTitle>
              <CardDescription className='text-sm leading-relaxed'>
                Lihat daftar tanaman yang paling cocok ditanam di lahan ini berdasarkan pH tanah, suhu udara, dan musim
                saat ini.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              <Button
                size='default'
                disabled={runCalcMutation.isPending}
                onClick={() => runCalcMutation.mutate('crop_match')}
                className='rounded-full bg-[#10B981] px-5 text-white hover:bg-[#059669]'
              >
                {runningKind === 'crop_match' && <Loader2 className='mr-2 size-4 animate-spin' />}
                Cari Tanaman Cocok
              </Button>
              {calcResults.crop_match && <CropMatchResultCard data={calcResults.crop_match} />}
            </CardContent>
          </Card>

          {/* 4. Kebutuhan Air & Perkiraan Panen */}
          <Card className='rounded-2xl border-border/80'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Droplets className='size-5 text-blue-500' />
                Kebutuhan Air &amp; Perkiraan Panen
              </CardTitle>
              <CardDescription className='text-sm leading-relaxed'>
                Cek apakah lahan perlu disiram atau dibuang airnya, serta lihat perkiraan tanggal panen untuk tanaman
                yang sedang berjalan.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='default'
                  variant='outline'
                  className='rounded-full'
                  disabled={runCalcMutation.isPending}
                  onClick={() => runCalcMutation.mutate('water_balance')}
                >
                  {runningKind === 'water_balance' ? (
                    <Loader2 className='mr-1.5 size-4 animate-spin' />
                  ) : (
                    <Droplets className='mr-1.5 size-4 text-blue-500' />
                  )}
                  Cek Kebutuhan Air
                </Button>
                <Button
                  size='default'
                  variant='outline'
                  className='rounded-full'
                  disabled={runCalcMutation.isPending}
                  onClick={() => runCalcMutation.mutate('harvest_projection')}
                >
                  {runningKind === 'harvest_projection' ? (
                    <Loader2 className='mr-1.5 size-4 animate-spin' />
                  ) : (
                    <TrendingUp className='mr-1.5 size-4 text-emerald-500' />
                  )}
                  Lihat Perkiraan Panen
                </Button>
              </div>
              {calcResults.water_balance && <WaterBalanceResultCard data={calcResults.water_balance} />}
              {calcResults.harvest_projection && <HarvestProjectionResultCard data={calcResults.harvest_projection} />}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: DAFTAR TANAMAN */}
        <TabsContent value='crops'>
          <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
            {crops.map(crop => (
              <Card key={crop.id} className='rounded-2xl border-border/80'>
                <CardHeader className='pb-3'>
                  <div className='flex items-center justify-between gap-2'>
                    <CardTitle className='text-base font-bold'>{crop.name}</CardTitle>
                    <Badge variant='secondary' className='text-xs'>
                      ± {crop.growth_duration_days} hari panen
                    </Badge>
                  </div>
                  <CardDescription className='text-sm'>
                    Cocok di: <strong className='text-foreground'>{labelSeason(crop.preferred_season)}</strong>
                  </CardDescription>
                </CardHeader>
                <CardContent className='space-y-2.5 text-sm'>
                  <div className='flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2'>
                    <span className='text-xs text-muted-foreground'>pH Tanah Ideal</span>
                    <span className='font-bold tabular-nums'>
                      {crop.min_ph} – {crop.max_ph}
                    </span>
                  </div>
                  <div className='flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2'>
                    <span className='flex items-center gap-1 text-xs text-muted-foreground'>
                      <Thermometer className='size-3.5' />
                      Suhu Ideal
                    </span>
                    <span className='font-bold tabular-nums'>
                      {crop.optimal_temp_min}°C – {crop.optimal_temp_max}°C
                    </span>
                  </div>
                  {crop.season_fits && crop.season_fits.length > 0 && (
                    <div className='flex flex-wrap gap-1.5 pt-1'>
                      {crop.season_fits.map(sf => (
                        <Badge key={sf.season_phase} variant='outline' className='text-xs font-medium'>
                          {labelSeason(sf.season_phase)}: {sf.fit_pct}%
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* TAB 3: RINGKASAN KONDISI LAHAN (Visual Ramah Petani, Tanpa JSON) */}
        <TabsContent value='summary' className='space-y-4'>
          <div className='grid gap-4 md:grid-cols-2'>
            {/* Ringkasan Pengapuran */}
            <Card className='rounded-2xl border-border/80'>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <Calculator className='size-4 text-[#10B981]' />
                  Status Pengapuran Dolomit
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3 text-sm'>
                {summaryDoseLocked ? (
                  <div className='space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30'>
                    <p className='font-semibold text-amber-900 dark:text-amber-200'>
                      Belum bisa dihitung (data pH belum terukur)
                    </p>
                    <p className='text-xs text-amber-900/80 dark:text-amber-200/80'>
                      Masukkan nilai pH tanah secara manual agar sistem dapat memberikan takaran kapur yang tepat.
                    </p>
                    <Button size='sm' variant='outline' className='rounded-full' onClick={() => setPhModalOpen(true)}>
                      <FlaskConical className='mr-1.5 size-3.5' />
                      Input pH Manual
                    </Button>
                  </div>
                ) : summaryDolomite ? (
                  <div className='space-y-2'>
                    <p className='text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400'>
                      {Boolean(summaryDolomite.needs_liming)
                        ? `${Number(summaryDolomite.dose_total_kg ?? 0).toLocaleString('id-ID')} kg kapur dolomit`
                        : 'pH sudah optimal'}
                    </p>
                    <p className='text-sm leading-relaxed text-muted-foreground'>
                      {String(summaryDolomite.message ?? '')}
                    </p>
                  </div>
                ) : (
                  <p className='text-muted-foreground'>Data pengapuran belum tersedia.</p>
                )}
              </CardContent>
            </Card>

            {/* Ringkasan Penyemprotan */}
            <Card className='rounded-2xl border-border/80'>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <CloudRain className='size-4 text-sky-500' />
                  Status Penyemprotan Hari Ini
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-2 text-sm'>
                {summarySpray ? (
                  <>
                    <div className='flex items-center gap-2'>
                      {Boolean(summarySpray.is_safe) ? (
                        <Badge className='bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'>
                          Aman Disemprot
                        </Badge>
                      ) : (
                        <Badge className='bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300'>
                          Tunda Penyemprotan
                        </Badge>
                      )}
                    </div>
                    <p className='font-medium text-foreground'>{String(summarySpray.reason ?? '')}</p>
                    <p className='text-xs leading-relaxed text-muted-foreground'>
                      {String(summarySpray.recommendation ?? '')}
                    </p>
                  </>
                ) : (
                  <p className='text-muted-foreground'>
                    Sinkronkan data cuaca di Dashboard untuk melihat apakah kondisi hari ini aman untuk menyemprot.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Peringatan & Tugas Aktif */}
            <Card className='rounded-2xl border-border/80'>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <AlertTriangle className='size-4 text-amber-500' />
                  Peringatan &amp; Tugas Aktif ({summaryAlerts.length + summaryTasks.length})
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-2.5 text-sm'>
                {summaryAlerts.length === 0 && summaryTasks.length === 0 ? (
                  <p className='text-muted-foreground'>Tidak ada peringatan atau tugas mendesak saat ini.</p>
                ) : (
                  <>
                    {summaryAlerts.slice(0, 3).map((a, idx) => (
                      <div
                        key={`alert-${idx}`}
                        className='rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30'
                      >
                        <p className='font-bold text-amber-900 dark:text-amber-200'>
                          {String(a.title ?? a.message ?? 'Peringatan Lahan')}
                        </p>
                        {Boolean(a.message) && Boolean(a.title) && (
                          <p className='mt-0.5 text-amber-900/80 dark:text-amber-200/80'>{String(a.message)}</p>
                        )}
                      </div>
                    ))}
                    {summaryTasks.slice(0, 3).map((t, idx) => (
                      <div key={`task-${idx}`} className='rounded-xl border border-border bg-muted/30 p-3 text-xs'>
                        <p className='font-bold text-foreground'>{String(t.title ?? 'Tugas Lahan')}</p>
                        {Boolean(t.exact_action) && (
                          <p className='mt-0.5 text-muted-foreground'>{String(t.exact_action)}</p>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </CardContent>
            </Card>

            {/* Tanaman Paling Cocok */}
            <Card className='rounded-2xl border-border/80'>
              <CardHeader className='pb-2'>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <Sprout className='size-4 text-emerald-500' />
                  Tanaman Paling Disarankan
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-2.5 text-sm'>
                {summaryCrops.length === 0 ? (
                  <p className='text-muted-foreground'>
                    Belum ada rekomendasi tersimpan. Klik <strong>Cari Tanaman Cocok</strong> di tab pertama untuk
                    menghitungnya.
                  </p>
                ) : (
                  summaryCrops.map((rec, idx) => {
                    const cropObj = (rec.crop ?? {}) as Record<string, unknown>
                    const score = Number(rec.match_score_pct ?? 0)

                    return (
                      <div
                        key={idx}
                        className='flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3 py-2.5'
                      >
                        <div>
                          <p className='font-bold text-foreground'>{String(cropObj.name ?? 'Tanaman')}</p>
                          {Boolean(rec.reasoning_summary) && (
                            <p className='text-xs text-muted-foreground'>{String(rec.reasoning_summary)}</p>
                          )}
                        </div>
                        <Badge className='shrink-0 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'>
                          {score.toFixed(0)}%
                        </Badge>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>
          </div>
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
