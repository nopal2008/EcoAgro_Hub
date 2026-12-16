import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Bell,
  Building2,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CloudSun,
  FileSearch,
  Handshake,
  LayoutDashboard,
  Leaf,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Moon,
  PanelLeft,
  Radio,
  Settings,
  ShieldCheck,
  Sprout,
  Sun,
  Truck,
  Users,
  X
} from 'lucide-react'
import { toast } from 'sonner'

import { useTheme } from '@/components/ThemeProvider'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { authApi, notificationApi, partnershipApi, plotApi } from '@/lib/api/endpoints'
import { parseApiError } from '@/lib/api/problem'
import { startSseStream } from '@/lib/realtime/sse'
import { cn } from '@/lib/utils'
import { hasRole, useAuthStore } from '@/store/auth'

interface NavItem {
  label: string
  href: string
  icon: typeof LayoutDashboard
  roles?: Array<'client' | 'agronomist' | 'company_admin' | 'super_admin'>
}

const FARMER_MAIN_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Peta & Alerts', href: '/peta', icon: MapIcon },
  { label: 'Rekomendasi', href: '/rekomendasi', icon: Sprout },
  { label: 'Kalender Musim', href: '/kalender', icon: CalendarDays },
  { label: 'Riwayat Sensor', href: '/riwayat', icon: Activity }
]

const FARMER_COLLAB_NAV: NavItem[] = [
  { label: 'Kolaborasi Mitra', href: '/kolaborasi', icon: Handshake },
  { label: 'Pengaturan', href: '/pengaturan', icon: Settings }
]

const PARTNER_NAV: NavItem[] = [
  { label: 'Command Center', href: '/mitra/command-center', icon: LayoutDashboard },
  { label: 'Validasi HITL', href: '/mitra/validasi', icon: ClipboardCheck },
  { label: 'Konsultasi & Kunjungan', href: '/mitra/konsultasi', icon: MessageSquare },
  { label: 'Panen & Logistik', href: '/mitra/panen-logistik', icon: Truck },
  { label: 'Staf & Kemitraan', href: '/mitra/staf', icon: Users, roles: ['company_admin', 'super_admin'] }
]

const ADMIN_NAV: NavItem[] = [
  { label: 'Mitra & Tanaman', href: '/admin/mitra', icon: Building2 },
  { label: 'Integrasi & Audit', href: '/admin/audit', icon: FileSearch }
]

const BREADCRUMB_MAP: Record<string, string> = {
  '/dashboard': 'Dashboard Utama',
  '/peta': 'Peta Interaktif & Alerts',
  '/rekomendasi': 'Rekomendasi & Kalkulator',
  '/kolaborasi': 'Kolaborasi PT Pertanian',
  '/kalender': 'Kalender Aksi & Musim',
  '/riwayat': 'Riwayat Data Sensor',
  '/pengaturan': 'Pengaturan Akun',
  '/mitra/command-center': 'Command Center',
  '/mitra/validasi': 'Pusat Validasi HITL',
  '/mitra/konsultasi': 'Konsultasi & Kunjungan',
  '/mitra/panen-logistik': 'Panen & Logistik',
  '/mitra/staf': 'Staf & Kemitraan',
  '/admin/mitra': 'Verifikasi Mitra & Tanaman',
  '/admin/audit': 'Integrasi & Audit Logs'
}

export function AppShell({ children }: { children?: ReactNode }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { resolvedTheme, setTheme } = useTheme()

  const {
    accessToken,
    refreshToken,
    user,
    activePlotPublicId,
    hasHydrated,
    setActivePlotPublicId,
    clearSession
  } = useAuthStore()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  useEffect(() => {
    if (hasHydrated && !accessToken) {
      navigate('/login', { replace: true })
    }
  }, [hasHydrated, accessToken, navigate])

  useEffect(() => {
    if (!accessToken) return

    const stop = startSseStream(accessToken, () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['alerts'] })
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
    })

    return stop
  }, [accessToken, queryClient])

  const isFarmer = hasRole(user, ['client'])
  const isPartner = hasRole(user, ['agronomist', 'company_admin'])
  const isSuperAdmin = hasRole(user, ['super_admin'])

  const { data: plots = [] } = useQuery({
    queryKey: ['plots'],
    queryFn: plotApi.listPlots,
    enabled: Boolean(accessToken)
  })

  useEffect(() => {
    if (plots.length > 0 && !activePlotPublicId) {
      setActivePlotPublicId(plots[0].public_id)
    }
  }, [plots, activePlotPublicId, setActivePlotPublicId])

  const activePlot = useMemo(
    () => plots.find(p => p.public_id === activePlotPublicId) ?? plots[0] ?? null,
    [plots, activePlotPublicId]
  )

  const { data: partnerships = [] } = useQuery({
    queryKey: ['partnerships'],
    queryFn: partnershipApi.listPartnerships,
    enabled: Boolean(accessToken && isFarmer)
  })

  const activePartnership = useMemo(() => partnerships.find(p => p.status === 'active'), [partnerships])

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationApi.list(),
    enabled: Boolean(accessToken),
    refetchInterval: 45_000
  })

  const unreadCount = useMemo(() => notifications.filter(n => n.status !== 'read').length, [notifications])

  const markReadMutation = useMutation({
    mutationFn: (publicId: string) => notificationApi.markRead(publicId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  })

  const switchModeMutation = useMutation({
    mutationFn: ({ publicId, mode }: { publicId: string; mode: 'api' | 'iot' }) =>
      plotApi.switchMode(publicId, mode),
    onSuccess: updated => {
      toast.success(
        updated.active_mode === 'iot'
          ? 'Berpindah ke Mode IoT (Sensor Fisik Lapangan)'
          : 'Berpindah ke Mode API (BMKG & NASA)'
      )
      queryClient.invalidateQueries({ queryKey: ['plots'] })
      queryClient.invalidateQueries({ queryKey: ['plot-dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['decision-summary'] })
    },
    onError: err => {
      toast.error(parseApiError(err).detail)
    }
  })

  const handleLogout = async () => {
    try {
      await authApi.logout(refreshToken)
    } catch {
      // ignore logout failure
    } finally {
      clearSession()
      queryClient.clear()
      navigate('/login', { replace: true })
    }
  }

  if (!hasHydrated || !accessToken) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-background'>
        <div className='flex items-center gap-2.5 text-sm text-muted-foreground'>
          <Leaf className='size-4 animate-pulse text-[#10B981]' />
          Memuat sesi EcoAgro Hub...
        </div>
      </div>
    )
  }

  const navSections: Array<{ title: string; items: NavItem[] }> = []

  if (isFarmer || isSuperAdmin) {
    navSections.push({ title: 'Monitoring Lahan', items: FARMER_MAIN_NAV })
    navSections.push({ title: 'Kolaborasi & Akun', items: FARMER_COLLAB_NAV })
  }

  if (isPartner || isSuperAdmin) {
    navSections.push({
      title: 'Portal PT Pertanian',
      items: PARTNER_NAV.filter(item => !item.roles || hasRole(user, item.roles))
    })
  }

  if (isSuperAdmin) {
    navSections.push({ title: 'Super Admin', items: ADMIN_NAV })
  }

  const pageTitle = BREADCRUMB_MAP[pathname] ?? 'EcoAgro Hub'

  const roleLabel = user?.roles?.includes('super_admin')
    ? 'Super Admin'
    : user?.roles?.includes('company_admin')
      ? 'Admin Mitra'
      : user?.roles?.includes('agronomist')
        ? 'Agronomis'
        : 'Petani'

  const renderSidebarContent = (collapsed = false) => (
    <div className='flex h-full flex-col bg-sidebar text-sidebar-foreground'>
      {/* Brand (AdminCN crisp minimal header) */}
      <div className='flex h-14 items-center gap-2.5 border-b border-sidebar-border px-4'>
        <div className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-[#10B981] dark:bg-[#10B981] dark:text-zinc-950'>
          <Leaf className='size-4' />
        </div>
        {!collapsed && (
          <div className='min-w-0'>
            <p className='truncate text-sm font-semibold tracking-tight text-foreground'>EcoAgro Hub</p>
            <p className='truncate text-[11px] text-muted-foreground'>Agro-IoT Workspace</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className='flex-1 space-y-5 overflow-y-auto px-3 py-4'>
        {navSections.map(section => (
          <div key={section.title} className='space-y-1'>
            {!collapsed && (
              <p className='px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/80'>
                {section.title}
              </p>
            )}
            {section.items.map(item => {
              const Icon = item.icon
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)

              return (
                <Link
                  key={item.href}
                  to={item.href}
                  title={collapsed ? item.label : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors',
                    collapsed && 'justify-center px-2',
                    isActive
                      ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground'
                  )}
                >
                  <Icon className={cn('size-4 shrink-0', isActive && 'text-[#10B981]')} />
                  {!collapsed && <span className='truncate'>{item.label}</span>}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Partner Card (extra bottom margin so Next.js dev badge never overlaps) */}
      {!collapsed && (
        <div className='border-t border-sidebar-border p-3 pb-5'>
          {isFarmer ? (
            <div className='rounded-xl border border-border bg-muted/40 p-3'>
              <div className='flex items-center justify-between gap-2'>
                <p className='truncate text-xs font-semibold text-foreground'>
                  {activePartnership?.company?.name ?? 'PT Pertanian Mitra'}
                </p>
                <span
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    activePartnership ? 'bg-[#10B981]' : 'bg-amber-400'
                  )}
                />
              </div>
              <p className='mt-0.5 text-[11px] text-muted-foreground'>
                {activePartnership
                  ? activePartnership.data_sharing_consent
                    ? 'Mitra aktif • Consent aktif'
                    : 'Mitra aktif • Consent nonaktif'
                  : 'Belum terhubung mitra'}
              </p>
            </div>
          ) : (
            <div className='rounded-xl border border-border bg-muted/40 p-3'>
              <div className='flex items-center gap-1.5 text-xs font-semibold text-foreground'>
                <ShieldCheck className='size-3.5 text-[#10B981]' />
                <span>{roleLabel}</span>
              </div>
              <p className='mt-0.5 text-[11px] text-muted-foreground'>Terkoneksi real-time</p>
            </div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className='flex min-h-screen w-full bg-background'>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-sidebar-border transition-all duration-200 lg:block',
          sidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        <div className='sticky top-0 h-screen'>{renderSidebarContent(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className='fixed inset-0 z-50 flex lg:hidden'>
          <div
            className='fixed inset-0 bg-black/40 backdrop-blur-xs'
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className='relative z-10 flex w-64 max-w-[85vw] flex-col shadow-xl'>
            <button
              type='button'
              aria-label='Tutup menu'
              onClick={() => setMobileMenuOpen(false)}
              className='absolute top-3.5 right-3 z-20 rounded-md p-1 text-muted-foreground hover:bg-muted'
            >
              <X className='size-4' />
            </button>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className='flex min-w-0 flex-1 flex-col'>
        {/* Clean AdminCN-style White Top Header */}
        <header className='sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-2 backdrop-blur-md lg:px-6'>
          {/* Left: Sidebar Toggle + Clean Breadcrumb */}
          <div className='flex items-center gap-2.5'>
            <Button
              variant='ghost'
              size='icon'
              onClick={() => setMobileMenuOpen(true)}
              className='size-8 text-muted-foreground lg:hidden'
              aria-label='Buka navigasi'
            >
              <Menu className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              onClick={() => setSidebarCollapsed(c => !c)}
              className='hidden size-8 text-muted-foreground lg:inline-flex'
              aria-label='Toggle sidebar'
            >
              <PanelLeft className='size-4' />
            </Button>
            <div className='h-4 w-px bg-border' />
            <div className='flex items-center gap-1.5 text-sm'>
              <span className='hidden text-muted-foreground sm:inline'>EcoAgro</span>
              <ChevronRight className='hidden size-3.5 text-muted-foreground/60 sm:inline' />
              <span className='font-medium text-foreground'>{pageTitle}</span>
            </div>
          </div>

          {/* Center: Clean Segmented Dual-Mode Switcher Pill */}
          {activePlot && (isFarmer || isSuperAdmin) && (
            <div className='order-3 flex w-full items-center justify-center sm:order-none sm:w-auto'>
              <div className='inline-flex items-center rounded-full border border-border bg-muted/70 p-0.5 text-xs'>
                <button
                  type='button'
                  disabled={switchModeMutation.isPending}
                  onClick={() =>
                    activePlot.active_mode !== 'api' &&
                    switchModeMutation.mutate({ publicId: activePlot.public_id, mode: 'api' })
                  }
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-all',
                    activePlot.active_mode === 'api'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <CloudSun className={cn('size-3.5', activePlot.active_mode === 'api' && 'text-sky-500')} />
                  <span>API (BMKG & NASA)</span>
                </button>
                <button
                  type='button'
                  disabled={switchModeMutation.isPending}
                  onClick={() =>
                    activePlot.active_mode !== 'iot' &&
                    switchModeMutation.mutate({ publicId: activePlot.public_id, mode: 'iot' })
                  }
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-all',
                    activePlot.active_mode === 'iot'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Radio className={cn('size-3.5', activePlot.active_mode === 'iot' && 'text-[#10B981]')} />
                  <span>IoT Sensor</span>
                  {activePlot.active_mode === 'iot' && (
                    <span className='size-1.5 rounded-full bg-[#10B981]' />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Right: Plot Selector + Theme + Notifications + Profile */}
          <div className='flex items-center gap-1.5'>
            {plots.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant='outline' size='sm' className='hidden h-8 gap-1.5 rounded-lg text-xs md:inline-flex'>
                      <Sprout className='size-3.5 text-[#10B981]' />
                      <span className='max-w-[135px] truncate font-medium'>
                        {activePlot?.plot_name ?? 'Pilih Blok'}
                      </span>
                      <ChevronDown className='size-3 text-muted-foreground' />
                    </Button>
                  }
                />
                <DropdownMenuContent align='end' className='w-60'>
                  {plots.map(plot => (
                    <DropdownMenuItem
                      key={plot.public_id}
                      onClick={() => setActivePlotPublicId(plot.public_id)}
                      className='flex items-center justify-between'
                    >
                      <span className='truncate font-medium'>{plot.plot_name}</span>
                      <Badge
                        variant='outline'
                        className={cn(
                          'text-[10px] capitalize',
                          plot.risk_status === 'critical'
                            ? 'border-red-200 text-red-600'
                            : plot.risk_status === 'warning'
                              ? 'border-amber-200 text-amber-600'
                              : 'border-emerald-200 text-emerald-600'
                        )}
                      >
                        {plot.risk_status}
                      </Badge>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <Button
              variant='ghost'
              size='icon'
              aria-label='Ganti tema'
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className='size-8 text-muted-foreground hover:text-foreground'
            >
              {resolvedTheme === 'dark' ? <Sun className='size-4' /> : <Moon className='size-4' />}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon'
                    aria-label='Notifikasi'
                    className='relative size-8 text-muted-foreground hover:text-foreground'
                  >
                    <Bell className='size-4' />
                    {unreadCount > 0 && (
                      <span className='absolute top-1 right-1 flex size-3.5 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white'>
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </Button>
                }
              />
              <DropdownMenuContent align='end' className='w-80'>
                <div className='flex items-center justify-between border-b px-3 py-2'>
                  <span className='text-sm font-semibold'>Notifikasi</span>
                  <Badge variant='secondary' className='text-xs'>
                    {unreadCount} baru
                  </Badge>
                </div>
                <div className='max-h-72 overflow-y-auto'>
                  {notifications.length === 0 ? (
                    <p className='p-4 text-center text-xs text-muted-foreground'>Belum ada notifikasi.</p>
                  ) : (
                    notifications.slice(0, 8).map(notif => (
                      <div
                        key={notif.public_id}
                        className={cn(
                          'flex items-start justify-between gap-2 border-b px-3 py-2.5 text-xs last:border-0',
                          notif.status !== 'read' && 'bg-emerald-50/40 dark:bg-emerald-950/20'
                        )}
                      >
                        <div className='min-w-0 flex-1'>
                          <p className='font-medium text-foreground'>
                            {notif.title ?? notif.channel.toUpperCase()}
                          </p>
                          <p className='mt-0.5 line-clamp-2 text-muted-foreground'>
                            {notif.body ?? notif.message ?? 'Pembaruan sistem EcoAgro Hub'}
                          </p>
                        </div>
                        {notif.status !== 'read' && (
                          <button
                            type='button'
                            onClick={() => markReadMutation.mutate(notif.public_id)}
                            className='shrink-0 rounded p-1 text-emerald-600 hover:bg-emerald-100'
                            title='Tandai dibaca'
                          >
                            <CheckCheck className='size-3.5' />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* User Avatar (AdminCN style) */}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type='button'
                    className='relative flex items-center gap-2 rounded-full border border-border bg-background py-1 pr-2.5 pl-1 transition hover:bg-muted/60'
                  >
                    <div className='relative flex size-7 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900'>
                      {user?.name?.slice(0, 2).toUpperCase() ?? 'EA'}
                      <span className='absolute right-0 bottom-0 size-2 rounded-full border border-white bg-[#10B981]' />
                    </div>
                    <span className='hidden max-w-[100px] truncate text-xs font-medium text-foreground sm:inline'>
                      {user?.name?.split(' ')[0]}
                    </span>
                  </button>
                }
              />
              <DropdownMenuContent align='end' className='w-56'>
                <div className='px-3 py-2'>
                  <p className='text-sm font-semibold'>{user?.name}</p>
                  <p className='text-xs text-muted-foreground'>{roleLabel} • {user?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/pengaturan')}>
                  <Settings className='mr-2 size-4' />
                  Pengaturan Akun
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className='text-red-600'>
                  <LogOut className='mr-2 size-4' />
                  Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className='mx-auto w-full max-w-[1400px] flex-1 p-4 lg:p-6'>{children ?? <Outlet />}</main>
      </div>
    </div>
  )
}
