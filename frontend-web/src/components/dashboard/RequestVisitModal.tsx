import { useState } from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, Loader2 } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { visitApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'

interface RequestVisitModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plotId: number
  plotName?: string
}

export function RequestVisitModal({ open, onOpenChange, plotId, plotName }: RequestVisitModalProps) {
  const queryClient = useQueryClient()
  const [purpose, setPurpose] = useState('')

  const mutation = useMutation({
    mutationFn: () => visitApi.create({ land_plot_id: plotId, purpose }),
    onSuccess: () => {
      toast.success('Permohonan kunjungan petugas lapangan PT Pertanian berhasil diajukan!')
      setPurpose('')
      queryClient.invalidateQueries({ queryKey: ['visits'] })
      onOpenChange(false)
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
            <CalendarPlus className='size-5 text-[#10B981]' />
            Ajukan Kunjungan Lapangan PT Pertanian
          </DialogTitle>
          <DialogDescription>
            Minta pendampingan agronomis atau petugas lapangan untuk blok {plotName ?? 'lahan Anda'}.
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
            <Label htmlFor='visit-purpose'>Tujuan / Kebutuhan Kunjungan</Label>
            <Textarea
              id='visit-purpose'
              rows={3}
              required
              placeholder='Contoh: Pendampingan pengapuran dolomit untuk Blok B (pH 5.2) dan pengecekan gejala bercak daun.'
              value={purpose}
              onChange={e => setPurpose(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button
              type='submit'
              disabled={mutation.isPending || !purpose.trim()}
              className='bg-[#10B981] text-white hover:bg-[#059669]'
            >
              {mutation.isPending && <Loader2 className='mr-2 size-4 animate-spin' />}
              Kirim Pengajuan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
