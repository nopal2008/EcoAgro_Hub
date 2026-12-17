import { useMemo, useState } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'
import { Bell, Loader2, Save, User as UserIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { authApi, notificationApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'
import type { NotificationPreference } from '@/types/api'

const CHANNELS: Array<{ key: NotificationPreference['channel']; label: string }> = [
  { key: 'in_app', label: 'Pemberitahuan di Aplikasi' },
  { key: 'push', label: 'Notifikasi di HP / Browser' },
  { key: 'whatsapp', label: 'Pesan WhatsApp' },
  { key: 'sms', label: 'SMS Darurat' }
]

export default function PengaturanPage() {
  const { user, setUser } = useAuthStore()
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')

  const { data: prefsData = [] } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: notificationApi.getPreferences
  })

  const [draftPrefs, setDraftPrefs] = useState<NotificationPreference[] | null>(null)

  const prefs = useMemo<NotificationPreference[]>(() => {
    if (draftPrefs) return draftPrefs

    return CHANNELS.map(c => {
      const found = prefsData.find(p => p.channel === c.key)

      return (
        found ?? {
          channel: c.key,
          enabled: c.key === 'in_app',
          quiet_from: '22:00',
          quiet_to: '05:00'
        }
      )
    })
  }, [draftPrefs, prefsData])

  const updatePrefAt = (idx: number, patch: Partial<NotificationPreference>) => {
    setDraftPrefs(prefs.map((p, i) => (i === idx ? { ...p, ...patch } : p)))
  }

  const profileMutation = useMutation({
    mutationFn: () => authApi.updateMe({ name, phone: phone || null }),
    onSuccess: updated => {
      setUser(updated)
      toast.success('Profil akun berhasil diperbarui!')
    },
    onError: err => toast.error(parseApiError(err).detail)
  })

  const prefsMutation = useMutation({
    mutationFn: () => notificationApi.updatePreferences(prefs),
    onSuccess: () => toast.success('Pengaturan pemberitahuan & jam istirahat tersimpan!'),
    onError: err => toast.error(parseApiError(err).detail)
  })

  return (
    <div className='grid gap-5 lg:grid-cols-2'>
      {/* Profile */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <UserIcon className='size-4 text-[#10B981]' />
            Profil Pengguna
          </CardTitle>
          <CardDescription className='text-xs'>Perbarui nama dan nomor telepon Anda.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={e => {
              e.preventDefault()
              profileMutation.mutate()
            }}
            className='space-y-4'
          >
            <div className='space-y-1.5'>
              <Label>Email</Label>
              <Input value={user?.email ?? ''} disabled />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='profile-name'>Nama Lengkap</Label>
              <Input id='profile-name' value={name} onChange={e => setName(e.target.value)} required />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='profile-phone'>Nomor WhatsApp / Telepon</Label>
              <Input id='profile-phone' value={phone} onChange={e => setPhone(e.target.value)} />
            </div>
            <Button
              type='submit'
              disabled={profileMutation.isPending}
              className='bg-[#10B981] text-white hover:bg-[#059669]'
            >
              {profileMutation.isPending ? (
                <Loader2 className='mr-2 size-4 animate-spin' />
              ) : (
                <Save className='mr-2 size-4' />
              )}
              Simpan Profil
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Notification Preferences */}
      <Card className='rounded-xl border-border/80'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Bell className='size-4 text-[#10B981]' />
            Pengaturan Pemberitahuan &amp; Jam Istirahat
          </CardTitle>
          <CardDescription className='text-sm'>
            Pilih cara menerima peringatan kondisi lahan dan atur jam istirahat agar tidak terganggu di malam hari.
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          {prefs.map((pref, idx) => (
            <div key={pref.channel} className='space-y-2 rounded-xl border p-3 text-xs'>
              <div className='flex items-center justify-between'>
                <span className='font-semibold'>
                  {CHANNELS.find(c => c.key === pref.channel)?.label ?? pref.channel}
                </span>
                <Switch
                  checked={pref.enabled}
                  onCheckedChange={checked => updatePrefAt(idx, { enabled: checked })}
                />
              </div>
              <div className='grid grid-cols-2 gap-2'>
                <div>
                  <Label className='text-xs text-muted-foreground'>Jangan Ganggu Mulai</Label>
                  <Input
                    type='time'
                    value={pref.quiet_from ?? '22:00'}
                    onChange={e => updatePrefAt(idx, { quiet_from: e.target.value })}
                    className='h-9 text-sm'
                  />
                </div>
                <div>
                  <Label className='text-xs text-muted-foreground'>Sampai Jam</Label>
                  <Input
                    type='time'
                    value={pref.quiet_to ?? '05:00'}
                    onChange={e => updatePrefAt(idx, { quiet_to: e.target.value })}
                    className='h-9 text-sm'
                  />
                </div>
              </div>
            </div>
          ))}

          <Button
            onClick={() => prefsMutation.mutate()}
            disabled={prefsMutation.isPending}
            className='w-full bg-[#10B981] text-white hover:bg-[#059669]'
          >
            {prefsMutation.isPending && <Loader2 className='mr-2 size-4 animate-spin' />}
            Simpan Pengaturan Pemberitahuan
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
