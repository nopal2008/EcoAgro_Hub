import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Handshake, Loader2, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authApi, partnershipApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'

export default function MitraStafPage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<'agronomist' | 'company_admin'>('agronomist')
  const [password, setPassword] = useState('password123')

  const { data: partnerships = [] } = useQuery({
    queryKey: ['partnerships'],
    queryFn: partnershipApi.listPartnerships
  })

  const inviteMutation = useMutation({
    mutationFn: () => {
      if (!user?.company_id) throw new Error('Akun ini tidak terikat dengan perusahaan mitra.')

      return authApi.inviteStaff(user.company_id, { name, email, phone: phone || undefined, role, password })
    },
    onSuccess: created => {
      toast.success(`Staf ${created.name} (${role}) berhasil diundang!`)
      setName('')
      setEmail('')
      setPhone('')
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const partnershipStatusMutation = useMutation({
    mutationFn: ({ publicId, status }: { publicId: string; status: 'active' | 'rejected' | 'ended' }) =>
      partnershipApi.updatePartnershipStatus(publicId, status),
    onSuccess: () => {
      toast.success('Status pengajuan kemitraan diperbarui!')
      queryClient.invalidateQueries({ queryKey: ['partnerships'] })
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  return (
    <div className='grid gap-5 lg:grid-cols-2'>
      {/* Invite Staff */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <UserPlus className='size-4 text-[#10B981]' />
            Undang Agronomis / Admin Mitra Baru
          </CardTitle>
          <CardDescription className='text-sm'>
            Tambahkan anggota tim PT Pertanian untuk membantu menjawab konsultasi petani dan menyetujui rekomendasi
            agronomi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={e => {
              e.preventDefault()
              inviteMutation.mutate()
            }}
            className='space-y-3'
          >
            <div className='space-y-1'>
              <Label className='text-xs'>Nama Lengkap</Label>
              <Input required value={name} onChange={e => setName(e.target.value)} placeholder='Ir. Siti Rahma' />
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>Email</Label>
              <Input
                type='email'
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder='siti@ptpertanian.test'
              />
            </div>
            <div className='grid grid-cols-2 gap-3'>
              <div className='space-y-1'>
                <Label className='text-xs'>Peran</Label>
                <select
                  value={role}
                  onChange={e => setRole(e.target.value as 'agronomist' | 'company_admin')}
                  className='flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs'
                >
                  <option value='agronomist'>Agronomis</option>
                  <option value='company_admin'>Admin Mitra</option>
                </select>
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>Kata Sandi Awal</Label>
                <Input type='password' required value={password} onChange={e => setPassword(e.target.value)} />
              </div>
            </div>
            <Button
              type='submit'
              disabled={inviteMutation.isPending}
              className='w-full bg-[#10B981] text-white hover:bg-[#059669]'
            >
              {inviteMutation.isPending && <Loader2 className='mr-2 size-4 animate-spin' />}
              Undang Staf Sekarang
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Partnership Requests */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Handshake className='size-4 text-[#10B981]' />
            Pengajuan & Daftar Kemitraan Petani
          </CardTitle>
          <CardDescription className='text-xs'>
            Setujui atau tolak permintaan kemitraan dari petani.
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-3'>
          {partnerships.length === 0 ? (
            <p className='text-xs text-muted-foreground'>Belum ada pengajuan kemitraan.</p>
          ) : (
            partnerships.map(p => (
              <div key={p.public_id} className='flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs'>
                <div>
                  <p className='font-bold'>{p.farmer?.name ?? `Petani #${p.farmer_id}`}</p>
                  <p className='text-muted-foreground'>{p.farmer?.email}</p>
                  <p className='mt-0.5 text-xs'>
                    Izin Berbagi Data: <strong>{p.data_sharing_consent ? 'Diizinkan' : 'Belum diizinkan'}</strong>
                  </p>
                </div>
                <div className='flex items-center gap-1.5'>
                  <Badge variant='outline'>
                    {p.status === 'active'
                      ? 'Aktif'
                      : p.status === 'pending'
                        ? 'Menunggu'
                        : p.status === 'rejected'
                          ? 'Ditolak'
                          : 'Berakhir'}
                  </Badge>
                  {p.status === 'pending' && (
                    <>
                      <Button
                        size='sm'
                        className='h-8 bg-[#10B981] px-2.5 text-xs text-white hover:bg-[#059669]'
                        onClick={() => partnershipStatusMutation.mutate({ publicId: p.public_id, status: 'active' })}
                      >
                        <Check className='mr-1 size-3.5' />
                        Setujui
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        className='h-8 px-2.5 text-xs text-red-600'
                        onClick={() => partnershipStatusMutation.mutate({ publicId: p.public_id, status: 'rejected' })}
                      >
                        <X className='mr-1 size-3.5' />
                        Tolak
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
