import { useState } from 'react'

import { Link, useNavigate } from 'react-router-dom'

import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Building2, Leaf, Loader2, ShieldCheck, Sprout, UserCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { getDefaultRouteForUser, useAuthStore } from '@/store/auth'

const loginSchema = z.object({
  email: z.string().email('Masukkan alamat email yang valid'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter')
})

type LoginFormValues = z.infer<typeof loginSchema>

const DEMO_ACCOUNTS = [
  {
    label: 'Petani (Client)',
    email: 'budi@ecoagro.test',
    password: 'password',
    icon: Sprout,
    badge: 'Dashboard Petani'
  },
  {
    label: 'Agronomis',
    email: 'ahmad@ptpertanian.test',
    password: 'password',
    icon: UserCheck,
    badge: 'Validasi HITL'
  },
  {
    label: 'Admin Mitra',
    email: 'admin@ptpertanian.test',
    password: 'password',
    icon: Building2,
    badge: 'Portal Mitra'
  },
  {
    label: 'Super Admin',
    email: 'superadmin@ecoagro.test',
    password: 'password',
    icon: ShieldCheck,
    badge: 'Audit & Sistem'
  }
] as const

export default function LoginPage() {
  const navigate = useNavigate()
  const setSession = useAuthStore(s => s.setSession)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' }
  })

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null)

    try {
      const res = await authApi.login({ ...values, device_name: 'ecoagro-web' })

      setSession({
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
        user: res.user
      })

      try {
        const me = await authApi.me()

        setSession({
          accessToken: res.access_token,
          refreshToken: res.refresh_token,
          user: me
        })
        toast.success(`Selamat datang, ${me.name}!`)
        navigate(getDefaultRouteForUser(me), { replace: true })
      } catch {
        toast.success(`Selamat datang, ${res.user.name}!`)
        navigate(getDefaultRouteForUser(res.user), { replace: true })
      }
    } catch (err) {
      const problem = parseApiError(err)

      setServerError(problem.detail)
      toast.error(problem.detail)
    }
  }

  const handleQuickFill = (email: string, password: string) => {
    setValue('email', email, { shouldValidate: true })
    setValue('password', password, { shouldValidate: true })
    setServerError(null)
  }

  return (
    <div className='flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] p-4 md:p-8 dark:bg-[#09090B]'>
      <div className='w-full max-w-4xl'>
        <div className='mb-6 flex items-center justify-between'>
          <Link
            to='/'
            className='inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground'
          >
            <ArrowLeft className='size-4' />
            Kembali ke Beranda
          </Link>
          <div className='flex items-center gap-2'>
            <span className='flex size-8 items-center justify-center rounded-lg bg-zinc-950 text-[#10B981] dark:bg-[#10B981] dark:text-zinc-950'>
              <Leaf className='size-4' />
            </span>
            <span className='text-base font-bold tracking-tight'>ecoagro.</span>
          </div>
        </div>

        <div className='grid gap-6 md:grid-cols-12'>
          {/* Clean White Login Form */}
          <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)] md:col-span-7'>
            <CardHeader>
              <CardTitle className='text-2xl font-bold tracking-tight'>Masuk ke Workspace</CardTitle>
              <CardDescription>
                Pantau blok lahan dual-mode (BMKG/NASA & IoT) serta kolaborasi langsung dengan PT Pertanian.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className='space-y-4'>
                {serverError && (
                  <div className='rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'>
                    {serverError}
                  </div>
                )}

                <div className='space-y-1.5'>
                  <Label htmlFor='email'>Email</Label>
                  <Input
                    id='email'
                    type='email'
                    placeholder='nama@ecoagro.test'
                    autoComplete='email'
                    className='h-10 rounded-xl'
                    {...register('email')}
                  />
                  {errors.email && <p className='text-xs text-red-600'>{errors.email.message}</p>}
                </div>

                <div className='space-y-1.5'>
                  <Label htmlFor='password'>Kata Sandi</Label>
                  <Input
                    id='password'
                    type='password'
                    placeholder='••••••••'
                    autoComplete='current-password'
                    className='h-10 rounded-xl'
                    {...register('password')}
                  />
                  {errors.password && <p className='text-xs text-red-600'>{errors.password.message}</p>}
                </div>

                <Button
                  type='submit'
                  disabled={isSubmitting}
                  className='h-10 w-full rounded-full bg-zinc-950 font-medium text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950'
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className='mr-2 size-4 animate-spin' />
                      Memproses...
                    </>
                  ) : (
                    'Masuk Sekarang'
                  )}
                </Button>
              </form>

              <p className='mt-5 text-center text-sm text-muted-foreground'>
                Belum memiliki akun petani?{' '}
                <Link to='/register' className='font-semibold text-foreground underline underline-offset-4'>
                  Daftar Akun Baru
                </Link>
              </p>
            </CardContent>
          </Card>

          {/* MAC-inspired Dark Quick Login Demo Panel */}
          <Card className='rounded-2xl border-zinc-800 bg-zinc-950 text-zinc-100 shadow-sm md:col-span-5'>
            <CardHeader>
              <CardTitle className='text-base font-semibold text-white'>Quick Login Akun Demo</CardTitle>
              <CardDescription className='text-zinc-400'>
                1 klik untuk mengisi kredensial akun seeder sesuai peran.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              {DEMO_ACCOUNTS.map(account => {
                const Icon = account.icon

                return (
                  <button
                    key={account.email}
                    type='button'
                    onClick={() => handleQuickFill(account.email, account.password)}
                    className='flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 text-left transition hover:border-[#10B981]/60 hover:bg-zinc-900'
                  >
                    <div className='flex items-center gap-3'>
                      <div className='flex size-8 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#34D399]'>
                        <Icon className='size-4' />
                      </div>
                      <div>
                        <p className='text-xs font-semibold text-white'>{account.label}</p>
                        <p className='text-[11px] text-zinc-400'>{account.email}</p>
                      </div>
                    </div>
                    <span className='rounded-full bg-zinc-800 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300'>
                      {account.badge}
                    </span>
                  </button>
                )
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
