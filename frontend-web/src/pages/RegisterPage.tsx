import { useState } from 'react'

import { Link, useNavigate } from 'react-router-dom'

import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Leaf, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { useAuthStore } from '@/store/auth'

const registerSchema = z
  .object({
    name: z.string().min(2, 'Nama lengkap minimal 2 karakter'),
    email: z.string().email('Masukkan alamat email yang valid'),
    phone: z.string().optional(),
    password: z.string().min(8, 'Kata sandi minimal 8 karakter'),
    password_confirmation: z.string().min(8, 'Konfirmasi kata sandi wajib diisi')
  })
  .refine(d => d.password === d.password_confirmation, {
    message: 'Konfirmasi kata sandi tidak cocok',
    path: ['password_confirmation']
  })

type RegisterFormValues = z.infer<typeof registerSchema>

export default function RegisterPage() {
  const navigate = useNavigate()
  const setSession = useAuthStore(s => s.setSession)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema)
  })

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null)

    try {
      const res = await authApi.register(values)

      setSession({
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
        user: res.user
      })
      toast.success('Pendaftaran berhasil! Selamat datang di EcoAgro Hub.')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const problem = parseApiError(err)

      if (problem.status === 422 && problem.errors) {
        Object.entries(problem.errors).forEach(([field, msgs]) => {
          if (field in values) {
            setError(field as keyof RegisterFormValues, { message: msgs[0] })
          }
        })
      }

      setServerError(problem.detail)
      toast.error(problem.detail)
    }
  }

  return (
    <div className='flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] p-4 md:p-8 dark:bg-[#09090B]'>
      <div className='w-full max-w-md'>
        <div className='mb-6 flex items-center justify-between'>
          <Link
            to='/'
            className='inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground'
          >
            <ArrowLeft className='size-4' />
            Beranda
          </Link>
          <div className='flex items-center gap-2'>
            <span className='flex size-8 items-center justify-center rounded-lg bg-zinc-950 text-[#10B981] dark:bg-[#10B981] dark:text-zinc-950'>
              <Leaf className='size-4' />
            </span>
            <span className='text-base font-bold tracking-tight'>ecoagro.</span>
          </div>
        </div>

        <Card className='rounded-2xl border-border/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          <CardHeader>
            <CardTitle className='text-2xl font-bold tracking-tight'>Daftar Akun Petani</CardTitle>
            <CardDescription>
              Mulai pantau cuaca BMKG/NASA, sensor IoT, dan rekomendasi agronomi secara terpadu.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className='space-y-4'>
              {serverError && (
                <div className='rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700'>
                  {serverError}
                </div>
              )}

              <div className='space-y-1.5'>
                <Label htmlFor='name'>Nama Lengkap</Label>
                <Input id='name' placeholder='Budi Santoso' className='h-10 rounded-xl' {...register('name')} />
                {errors.name && <p className='text-xs text-red-600'>{errors.name.message}</p>}
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='email'>Email</Label>
                <Input
                  id='email'
                  type='email'
                  placeholder='petani@contoh.id'
                  className='h-10 rounded-xl'
                  {...register('email')}
                />
                {errors.email && <p className='text-xs text-red-600'>{errors.email.message}</p>}
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='phone'>Nomor WhatsApp (Opsional)</Label>
                <Input id='phone' placeholder='081234567890' className='h-10 rounded-xl' {...register('phone')} />
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='password'>Kata Sandi</Label>
                <Input
                  id='password'
                  type='password'
                  placeholder='Minimal 8 karakter'
                  className='h-10 rounded-xl'
                  {...register('password')}
                />
                {errors.password && <p className='text-xs text-red-600'>{errors.password.message}</p>}
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='password_confirmation'>Konfirmasi Kata Sandi</Label>
                <Input
                  id='password_confirmation'
                  type='password'
                  placeholder='Ulangi kata sandi'
                  className='h-10 rounded-xl'
                  {...register('password_confirmation')}
                />
                {errors.password_confirmation && (
                  <p className='text-xs text-red-600'>{errors.password_confirmation.message}</p>
                )}
              </div>

              <Button
                type='submit'
                disabled={isSubmitting}
                className='h-10 w-full rounded-full bg-zinc-950 font-medium text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950'
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className='mr-2 size-4 animate-spin' />
                    Mendaftar...
                  </>
                ) : (
                  'Daftar Sekarang'
                )}
              </Button>
            </form>

            <p className='mt-5 text-center text-sm text-muted-foreground'>
              Sudah punya akun?{' '}
              <Link to='/login' className='font-semibold text-foreground underline underline-offset-4'>
                Masuk di sini
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
