import { useState } from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FlaskConical, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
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
import { Textarea } from '@/components/ui/textarea'
import { iotApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'

interface ManualPhModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plotPublicId: string
  plotName?: string
  onSuccess?: () => void
}

export function ManualPhModal({
  open,
  onOpenChange,
  plotPublicId,
  plotName,
  onSuccess
}: ManualPhModalProps) {
  const queryClient = useQueryClient()
  const [method, setMethod] = useState<'test_kit' | 'lab' | 'handheld_meter'>('handheld_meter')
  const [soilPh, setSoilPh] = useState('5.4')
  const [measuredAt, setMeasuredAt] = useState(() => new Date().toISOString().slice(0, 16))
  const [labReference, setLabReference] = useState('')
  const [note, setNote] = useState('')

  const mutation = useMutation({
    mutationFn: () =>
      iotApi.createMeasurement(plotPublicId, {
        method,
        soil_ph: parseFloat(soilPh),
        measured_at: new Date(measuredAt).toISOString(),
        lab_reference: labReference || undefined,
        note: note || undefined
      }),
    onSuccess: () => {
      toast.success('Pengukuran pH manual tersimpan! Kunci dosis dolomit dibuka hingga 14 hari.')
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['decision-summary'] })
      queryClient.invalidateQueries({ queryKey: ['measurements', plotPublicId] })
      onOpenChange(false)
      onSuccess?.()
    },
    onError: err => {
      toast.error(parseApiError(err).detail)
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <FlaskConical className='size-5 text-[#10B981]' />
            Input Pengukuran pH Manual
          </DialogTitle>
          <DialogDescription>
            Masukkan hasil ukur pH tanah fisik untuk {plotName ?? 'blok ini'}. Data manual yang tervalidasi akan
            membuka kunci kalkulasi dosis dolomit selama 14 hari.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={e => {
            e.preventDefault()
            mutation.mutate()
          }}
          className='space-y-4'
        >
          <div className='space-y-1.5'>
            <Label htmlFor='ph-method'>Metode Pengukuran</Label>
            <select
              id='ph-method'
              value={method}
              onChange={e => setMethod(e.target.value as 'test_kit' | 'lab' | 'handheld_meter')}
              className='flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm'
            >
              <option value='handheld_meter'>pH Meter Genggam (Handheld Meter)</option>
              <option value='test_kit'>Test Kit Lapangan</option>
              <option value='lab'>Uji Laboratorium Tanah</option>
            </select>
          </div>

          <div className='grid grid-cols-2 gap-3'>
            <div className='space-y-1.5'>
              <Label htmlFor='soil-ph'>Nilai pH Tanah (0 - 14)</Label>
              <Input
                id='soil-ph'
                type='number'
                step='0.1'
                min='0'
                max='14'
                required
                value={soilPh}
                onChange={e => setSoilPh(e.target.value)}
              />
            </div>

            <div className='space-y-1.5'>
              <Label htmlFor='measured-at'>Waktu Pengukuran</Label>
              <Input
                id='measured-at'
                type='datetime-local'
                required
                value={measuredAt}
                onChange={e => setMeasuredAt(e.target.value)}
              />
            </div>
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='lab-ref'>Referensi Lab / Alat (Opsional)</Label>
            <Input
              id='lab-ref'
              placeholder='Contoh: LAB-2026-041 atau Hanna HI981030'
              value={labReference}
              onChange={e => setLabReference(e.target.value)}
            />
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='ph-note'>Catatan Lapangan (Opsional)</Label>
            <Textarea
              id='ph-note'
              rows={2}
              placeholder='Sampel diambil dari 5 titik acak kedalaman 15cm.'
              value={note}
              onChange={e => setNote(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button
              type='submit'
              disabled={mutation.isPending}
              className='bg-[#10B981] text-white hover:bg-[#059669]'
            >
              {mutation.isPending && <Loader2 className='mr-2 size-4 animate-spin' />}
              Simpan Pengukuran
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
