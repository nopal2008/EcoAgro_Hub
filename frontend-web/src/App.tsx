import { Suspense, lazy, type ReactNode } from 'react'

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Leaf } from 'lucide-react'

import { AppShell } from '@/components/layout/AppShell'
import Providers from '@/components/Providers'
import { getDefaultRouteForUser, hasRole, useAuthStore } from '@/store/auth'
import type { UserRole } from '@/types/api'

// Eagerly loaded entry pages
import LandingPage from '@/pages/LandingPage'
import LoginPage from '@/pages/LoginPage'
import RegisterPage from '@/pages/RegisterPage'

// Lazy-loaded workspace pages for clean code-splitting
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const PetaPage = lazy(() => import('@/pages/PetaPage'))
const RekomendasiPage = lazy(() => import('@/pages/RekomendasiPage'))
const KolaborasiPage = lazy(() => import('@/pages/KolaborasiPage'))
const KalenderPage = lazy(() => import('@/pages/KalenderPage'))
const RiwayatPage = lazy(() => import('@/pages/RiwayatPage'))
const PengaturanPage = lazy(() => import('@/pages/PengaturanPage'))

const CommandCenterPage = lazy(() => import('@/pages/mitra/CommandCenterPage'))
const ValidasiPage = lazy(() => import('@/pages/mitra/ValidasiPage'))
const KonsultasiPage = lazy(() => import('@/pages/mitra/KonsultasiPage'))
const PanenLogistikPage = lazy(() => import('@/pages/mitra/PanenLogistikPage'))
const StafPage = lazy(() => import('@/pages/mitra/StafPage'))

const AdminMitraPage = lazy(() => import('@/pages/admin/AdminMitraPage'))
const AdminAuditPage = lazy(() => import('@/pages/admin/AdminAuditPage'))

function PageFallback() {
  return (
    <div className='flex min-h-[50vh] items-center justify-center'>
      <div className='flex items-center gap-2 text-sm text-muted-foreground'>
        <Leaf className='size-4 animate-pulse text-[#10B981]' />
        Memuat halaman...
      </div>
    </div>
  )
}

function RoleGuard({ allowed, children }: { allowed: UserRole[]; children: ReactNode }) {
  const { user, accessToken, hasHydrated } = useAuthStore()

  if (!hasHydrated) return <PageFallback />
  if (!accessToken) return <Navigate to='/login' replace />
  if (!hasRole(user, allowed)) return <Navigate to={getDefaultRouteForUser(user)} replace />

  return <>{children}</>
}

export default function App() {
  return (
    <Providers>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* Public routes */}
            <Route path='/' element={<LandingPage />} />
            <Route path='/login' element={<LoginPage />} />
            <Route path='/register' element={<RegisterPage />} />

            {/* Authenticated workspace wrapped in AppShell */}
            <Route element={<AppShell />}>
              {/* Farmer + Super Admin */}
              <Route path='/dashboard' element={<DashboardPage />} />
              <Route path='/peta' element={<PetaPage />} />
              <Route path='/rekomendasi' element={<RekomendasiPage />} />
              <Route path='/kolaborasi' element={<KolaborasiPage />} />
              <Route path='/kalender' element={<KalenderPage />} />
              <Route path='/riwayat' element={<RiwayatPage />} />
              <Route path='/pengaturan' element={<PengaturanPage />} />

              {/* Partner Portal (Agronomist, Company Admin, Super Admin) */}
              <Route
                path='/mitra/command-center'
                element={
                  <RoleGuard allowed={['agronomist', 'company_admin', 'super_admin']}>
                    <CommandCenterPage />
                  </RoleGuard>
                }
              />
              <Route
                path='/mitra/validasi'
                element={
                  <RoleGuard allowed={['agronomist', 'company_admin', 'super_admin']}>
                    <ValidasiPage />
                  </RoleGuard>
                }
              />
              <Route
                path='/mitra/konsultasi'
                element={
                  <RoleGuard allowed={['agronomist', 'company_admin', 'super_admin']}>
                    <KonsultasiPage />
                  </RoleGuard>
                }
              />
              <Route
                path='/mitra/panen-logistik'
                element={
                  <RoleGuard allowed={['agronomist', 'company_admin', 'super_admin']}>
                    <PanenLogistikPage />
                  </RoleGuard>
                }
              />
              <Route
                path='/mitra/staf'
                element={
                  <RoleGuard allowed={['company_admin', 'super_admin']}>
                    <StafPage />
                  </RoleGuard>
                }
              />

              {/* Super Admin Portal */}
              <Route
                path='/admin/mitra'
                element={
                  <RoleGuard allowed={['super_admin']}>
                    <AdminMitraPage />
                  </RoleGuard>
                }
              />
              <Route
                path='/admin/audit'
                element={
                  <RoleGuard allowed={['super_admin']}>
                    <AdminAuditPage />
                  </RoleGuard>
                }
              />
            </Route>

            {/* Fallback */}
            <Route path='*' element={<Navigate to='/' replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </Providers>
  )
}
