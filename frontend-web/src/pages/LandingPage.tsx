import { useState } from 'react'

import { Link } from 'react-router-dom'

import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CloudSun,
  FlaskConical,
  Handshake,
  Leaf,
  MapPin,
  Radio,
  ShieldCheck,
  Sparkles,
  Sprout
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const FAQS = [
  {
    q: 'Apakah EcoAgro Hub bisa digunakan tanpa memasang sensor IoT fisik?',
    a: 'Ya. Dengan arsitektur Dual-Mode, petani dapat langsung memantau suhu, angin, dan prakiraan hujan 48 jam menggunakan API BMKG & NASA POWER. Jika sensor IoT dipasang kemudian, sistem otomatis berpindah dan tetap memiliki fallback API bila sensor offline > 15 menit.'
  },
  {
    q: 'Mengapa kalkulator dosis dolomit terkunci jika pH masih berupa estimasi?',
    a: 'Untuk menjaga keamanan agronomi (proteksi 409 dose_locked), rekomendasi dosis pengapuran hanya dibuka setelah tersedia pengukuran pH fisik dari sensor IoT aktif atau input ukur manual (test kit / handheld meter / lab) dalam 14 hari terakhir.'
  },
  {
    q: 'Bagaimana privasi data lahan petani dijaga terhadap perusahaan mitra?',
    a: 'Petani memegang kendali penuh atas persetujuan berbagi data (data_sharing_consent). PT Pertanian mitra hanya dapat melihat poligon GIS dan data sensor blok yang status kemitraannya aktif dan consent-nya dinyalakan.'
  },
  {
    q: 'Apa peran Human-in-the-Loop (HITL) Agronomis pada fitur AI Daun?',
    a: 'Foto daun yang diunggah petani dianalisis terlebih dahulu oleh model AI sebagai pra-diagnosa. Agronomis bersertifikat PT Pertanian meninjau dan memvalidasi hasil tersebut sebelum tindakan pengendalian dianggap final.'
  }
]

const CAPABILITIES = [
  {
    tag: 'Dual-Mode',
    title: 'API BMKG/NASA ⇄ Sensor IoT',
    desc: 'Tanpa blank spot — beralih mulus antara prakiraan cuaca resmi dan telemetri lapangan dengan fallback otomatis.',
    meta: 'Fallback < 15 menit',
    icon: CloudSun
  },
  {
    tag: 'Decision Engine',
    title: 'Dolomit, Spray Window & Crop Match',
    desc: 'Kalkulasi dosis pengapuran berbasis jenis tanah, jadwal semprot 48 jam per 3 jam, dan pencocokan komoditas.',
    meta: 'Proteksi 409 dose_locked',
    icon: FlaskConical
  },
  {
    tag: 'Kolaborasi HITL',
    title: 'AI Pra-Diagnosa + Validasi Agronomis',
    desc: 'Unggah foto daun 3 langkah presigned + lampirkan snapshot sensor langsung ke ruang konsultasi agronomis.',
    meta: 'Audit Log append-only',
    icon: Sparkles
  }
]

export default function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  return (
    <div className='min-h-screen bg-[#FAFAFA] text-[#09090B] dark:bg-[#09090B] dark:text-zinc-100'>
      {/* Minimalist Top Navigation (Nookwell + MAC inspired) */}
      <header className='sticky top-0 z-30 border-b border-zinc-200/70 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85'>
        <div className='mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6'>
          <Link to='/' className='flex items-center gap-2'>
            <span className='flex size-8 items-center justify-center rounded-lg bg-zinc-950 text-[#10B981] dark:bg-[#10B981] dark:text-zinc-950'>
              <Leaf className='size-4' />
            </span>
            <span className='text-base font-bold tracking-tight'>ecoagro.</span>
          </Link>

          <nav className='hidden items-center gap-7 text-sm text-zinc-600 md:flex dark:text-zinc-400'>
            <a href='#solusi' className='transition hover:text-zinc-950 dark:hover:text-white'>
              Solusi
            </a>
            <a href='#alur' className='transition hover:text-zinc-950 dark:hover:text-white'>
              Alur Kerja
            </a>
            <a href='#peran' className='transition hover:text-zinc-950 dark:hover:text-white'>
              Multi-Role
            </a>
            <a href='#faq' className='transition hover:text-zinc-950 dark:hover:text-white'>
              FAQ
            </a>
          </nav>

          <div className='flex items-center gap-2'>
            <Link to='/login'>
              <Button variant='ghost' size='sm' className='rounded-full px-4 text-sm font-medium'>
                Masuk
              </Button>
            </Link>
            <Link to='/register'>
              <Button
                size='sm'
                className='rounded-full bg-zinc-950 px-4 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950 dark:hover:bg-emerald-400'
              >
                Mulai Gratis
                <ArrowUpRight className='ml-1 size-4' />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Editorial Hero (Nookwell asymmetric layout) */}
      <section className='mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 lg:pt-20'>
        <div className='mb-4 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'>
          <Radio className='size-3.5 text-[#10B981]' />
          Platform Eco-IoT & Kolaborasi Agronomi
        </div>

        <div className='grid items-end gap-8 lg:grid-cols-12'>
          <div className='lg:col-span-8'>
            <h1 className='text-4xl font-bold tracking-tight text-zinc-950 sm:text-5xl lg:text-[62px] lg:leading-[1.06] dark:text-white'>
              Lahan presisi.
              <br />
              Panen lebih pasti.
            </h1>
          </div>
          <div className='space-y-4 lg:col-span-4 lg:pb-2'>
            <p className='text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400'>
              Satukan data cuaca BMKG/NASA, sensor IoT tanah, peta GIS blok, dan validasi agronomis PT Pertanian dalam
              satu ruang kerja yang tenang dan akurat.
            </p>
            <div className='flex flex-wrap items-center gap-3'>
              <Link to='/login'>
                <Button className='h-11 rounded-full bg-zinc-950 px-6 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950'>
                  Coba Dashboard Demo
                  <ArrowRight className='ml-2 size-4' />
                </Button>
              </Link>
              <Link
                to='/register'
                className='inline-flex items-center gap-1 text-sm font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-200'
              >
                Daftar akun petani
                <ArrowUpRight className='size-3.5' />
              </Link>
            </div>
          </div>
        </div>

        {/* Hero Visual Showcase Card (Nookwell rounded-3xl + floating white card + MAC metrics) */}
        <div className='relative mt-10 overflow-hidden rounded-3xl border border-zinc-200/80 bg-gradient-to-br from-[#0F241D] via-[#132E25] to-[#0A1412] p-6 text-white shadow-sm sm:p-10'>
          <div className='grid gap-6 lg:grid-cols-12'>
            {/* Left Live Telemetry Preview */}
            <div className='flex flex-col justify-between gap-6 lg:col-span-7'>
              <div className='flex flex-wrap items-center gap-2'>
                <span className='rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-emerald-300 backdrop-blur-xs'>
                  ● Dual-Mode Aktif
                </span>
                <span className='rounded-full bg-white/10 px-3 py-1 text-xs text-zinc-300'>
                  GIS Geodesic Validation
                </span>
                <span className='rounded-full bg-white/10 px-3 py-1 text-xs text-zinc-300'>
                  HITL Agronomist Verified
                </span>
              </div>

              <div className='grid gap-3 sm:grid-cols-3'>
                <div className='rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs'>
                  <p className='text-[11px] text-zinc-400'>pH Tanah Terukur</p>
                  <p className='mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums'>5.60</p>
                  <p className='mt-1 text-[11px] text-zinc-300'>Target 6.4 • Dolomit 100 kg/Ha</p>
                </div>
                <div className='rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs'>
                  <p className='text-[11px] text-zinc-400'>Spray Window 48j</p>
                  <p className='mt-1 font-mono text-2xl font-bold text-sky-400 tabular-nums'>Aman</p>
                  <p className='mt-1 text-[11px] text-zinc-300'>Angin 8.4 km/j • Hujan 15%</p>
                </div>
                <div className='rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs'>
                  <p className='text-[11px] text-zinc-400'>Crop Match #1</p>
                  <p className='mt-1 text-2xl font-bold text-white'>Jagung</p>
                  <p className='mt-1 text-[11px] text-emerald-300'>92% cocok dengan musim</p>
                </div>
              </div>

              {/* Nookwell-style floating white info card */}
              <div className='inline-flex max-w-md items-center justify-between gap-4 rounded-2xl bg-white p-4 text-zinc-950 shadow-lg'>
                <div>
                  <p className='text-[11px] font-medium text-zinc-500'>Blok Lahan Terhubung</p>
                  <p className='text-sm font-bold'>Blok C — Lahan Timur Laut (0.85 Ha)</p>
                  <p className='mt-0.5 text-xs text-zinc-500'>PT Pertanian Nusantara • Consent Aktif</p>
                </div>
                <Link
                  to='/login'
                  className='flex size-10 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-white transition hover:bg-emerald-600'
                  aria-label='Masuk dashboard'
                >
                  <ArrowUpRight className='size-4' />
                </Link>
              </div>
            </div>

            {/* Right MAC-style Bar Metric Card */}
            <div className='flex flex-col justify-between rounded-2xl border border-white/10 bg-zinc-950/75 p-6 lg:col-span-5'>
              <div>
                <p className='text-xs font-medium text-zinc-400'>Cakupan Sistem Terverifikasi</p>
                <p className='mt-2 text-4xl font-bold tracking-tight tabular-nums text-white'>
                  81<span className='text-[#10B981]'>+</span>
                </p>
                <p className='mt-1 text-xs text-zinc-400'>
                  Endpoint REST API & microservice AI-GIS siap pakai untuk petani, agronomis, admin mitra, dan super
                  admin.
                </p>
              </div>

              <div className='mt-8 flex items-end gap-3'>
                <div className='flex-1 space-y-2'>
                  <div className='h-14 rounded-t-xl bg-[#10B981]/50' />
                  <p className='text-center text-[10px] text-zinc-400'>GIS</p>
                </div>
                <div className='flex-1 space-y-2'>
                  <div className='h-24 rounded-t-xl bg-[#10B981]/75' />
                  <p className='text-center text-[10px] text-zinc-400'>IoT</p>
                </div>
                <div className='flex-1 space-y-2'>
                  <div className='h-32 rounded-t-xl bg-[#10B981]' />
                  <p className='text-center text-[10px] text-zinc-300 font-medium'>HITL AI</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Column Solution Cards (Nookwell clean grid) */}
      <section id='solusi' className='mx-auto max-w-6xl px-4 py-14 sm:px-6'>
        <div className='flex flex-col justify-between gap-4 sm:flex-row sm:items-end'>
          <div>
            <p className='text-xs font-medium uppercase tracking-wider text-zinc-500'>Kapabilitas Inti</p>
            <h2 className='mt-2 text-3xl font-bold tracking-tight sm:text-4xl'>
              Dirancang untuk keputusan lapangan nyata.
            </h2>
          </div>
          <p className='max-w-sm text-sm text-zinc-600 dark:text-zinc-400'>
            Setiap modul terhubung langsung ke mesin keputusan agronomi tanpa data buatan.
          </p>
        </div>

        <div className='mt-10 grid gap-5 md:grid-cols-3'>
          {CAPABILITIES.map(item => {
            const Icon = item.icon

            return (
              <div
                key={item.title}
                className='group flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-6 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900'
              >
                <div>
                  <div className='flex items-center justify-between'>
                    <span className='rounded-full bg-zinc-100 px-3 py-1 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'>
                      {item.tag}
                    </span>
                    <Icon className='size-5 text-[#10B981]' />
                  </div>
                  <h3 className='mt-5 text-lg font-bold tracking-tight'>{item.title}</h3>
                  <p className='mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400'>{item.desc}</p>
                </div>

                <div className='mt-6 flex items-center justify-between border-t border-zinc-100 pt-4 text-xs font-medium dark:border-zinc-800'>
                  <span className='text-zinc-500'>{item.meta}</span>
                  <Link
                    to='/login'
                    className='inline-flex items-center gap-1 text-zinc-950 transition group-hover:text-[#10B981] dark:text-zinc-200'
                  >
                    Buka
                    <ArrowUpRight className='size-3.5' />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Numbered 3-Step Workflow (Nookwell soft tinted band) */}
      <section id='alur' className='border-y border-zinc-200/70 bg-emerald-50/40 py-16 dark:border-zinc-800 dark:bg-zinc-900/40'>
        <div className='mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12'>
          <div className='lg:col-span-5'>
            <p className='text-xs font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400'>
              Alur Kerja Terpadu
            </p>
            <h2 className='mt-2 text-3xl font-bold tracking-tight sm:text-4xl'>
              Satu alur jelas dari poligon hingga panen.
            </h2>
            <p className='mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400'>
              Tidak perlu berpindah aplikasi. Mulai dari pemetaan lahan, kalkulasi dosis aman, hingga validasi
              agronomis mitra.
            </p>
            <Link to='/login' className='mt-6 inline-block'>
              <Button className='rounded-full bg-zinc-950 px-6 text-white hover:bg-zinc-800 dark:bg-[#10B981] dark:text-zinc-950'>
                Masuk ke Workspace
                <ArrowRight className='ml-2 size-4' />
              </Button>
            </Link>
          </div>

          <div className='space-y-6 lg:col-span-7'>
            {[
              {
                num: '01',
                title: 'Petakan blok lahan & pilih sumber data',
                desc: 'Gambar poligon blok dengan Leaflet-Geoman, hitung luas geodesik otomatis di server, lalu pilih mode API BMKG/NASA atau hubungkan sensor IoT.'
              },
              {
                num: '02',
                title: 'Jalankan mesin keputusan agronomi',
                desc: 'Hitung dosis kapur dolomit yang terlindungi proteksi pH fisik, pantau Spray Window 48 jam, dan pilih komoditas terbaik lewat Crop Match.'
              },
              {
                num: '03',
                title: 'Kolaborasi & validasi HITL PT Pertanian',
                desc: 'Atur consent berbagi data, kirim foto daun untuk Pra-Diagnosa AI, jadwalkan kunjungan lapangan, dan terima validasi resmi agronomis.'
              }
            ].map(step => (
              <div key={step.num} className='flex gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950'>
                <span className='flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 font-mono text-xs font-bold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'>
                  {step.num}
                </span>
                <div>
                  <h3 className='text-base font-semibold'>{step.title}</h3>
                  <p className='mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400'>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Role Strip (MAC clean dark container) */}
      <section id='peran' className='mx-auto max-w-6xl px-4 py-16 sm:px-6'>
        <div className='rounded-3xl bg-zinc-950 p-8 text-white sm:p-10'>
          <div className='flex flex-col justify-between gap-4 sm:flex-row sm:items-end'>
            <div>
              <p className='text-xs font-medium uppercase tracking-wider text-emerald-400'>Ekosistem 4 Peran</p>
              <h2 className='mt-2 text-2xl font-bold tracking-tight sm:text-3xl'>
                Satu platform untuk seluruh rantai kolaborasi.
              </h2>
            </div>
            <Link to='/login'>
              <Button
                variant='outline'
                className='rounded-full border-zinc-700 bg-transparent text-white hover:bg-zinc-800'
              >
                Uji 4 Akun Demo
                <ArrowUpRight className='ml-1.5 size-4' />
              </Button>
            </Link>
          </div>

          <div className='mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
            {[
              { icon: Sprout, role: 'Petani (Client)', desc: 'Dashboard dual-mode, peta GIS, kalkulator, chat & consent.' },
              { icon: ShieldCheck, role: 'Agronomis Mitra', desc: 'Command center, validasi HITL AI daun, dosis & formula.' },
              { icon: Handshake, role: 'Admin Mitra', desc: 'Persetujuan kemitraan, undang staf, panen & logistik.' },
              { icon: MapPin, role: 'Super Admin', desc: 'Verifikasi mitra, master tanaman, integrasi & audit logs.' }
            ].map(item => {
              const Icon = item.icon

              return (
                <div key={item.role} className='rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5'>
                  <Icon className='size-5 text-[#10B981]' />
                  <h3 className='mt-3 text-sm font-semibold text-white'>{item.role}</h3>
                  <p className='mt-1 text-xs leading-relaxed text-zinc-400'>{item.desc}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* FAQ Section (Nookwell + MAC clean accordion) */}
      <section id='faq' className='mx-auto max-w-6xl px-4 py-12 sm:px-6'>
        <div className='grid gap-10 lg:grid-cols-12'>
          <div className='lg:col-span-4'>
            <p className='text-xs font-medium uppercase tracking-wider text-zinc-500'>Pertanyaan Umum</p>
            <h2 className='mt-2 text-3xl font-bold tracking-tight'>Kejelasan sebelum memulai.</h2>
            <p className='mt-2 text-sm text-zinc-600 dark:text-zinc-400'>
              Ringkasan cara kerja Dual-Mode, keamanan dosis agronomi, dan privasi data petani.
            </p>
          </div>

          <div className='divide-y divide-zinc-200 border-y border-zinc-200 lg:col-span-8 dark:divide-zinc-800 dark:border-zinc-800'>
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx

              return (
                <div key={faq.q} className='py-4'>
                  <button
                    type='button'
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className='flex w-full items-center justify-between gap-4 text-left text-sm font-semibold sm:text-base'
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={cn('size-4 shrink-0 text-zinc-500 transition-transform', isOpen && 'rotate-180')}
                    />
                  </button>
                  {isOpen && (
                    <p className='mt-2.5 pr-6 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400'>{faq.a}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA Band (MAC bold rounded-3xl strip) */}
      <section className='mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6'>
        <div className='flex flex-col items-start justify-between gap-6 rounded-3xl bg-zinc-950 px-8 py-12 text-white sm:flex-row sm:items-center sm:px-12'>
          <div>
            <h2 className='text-2xl font-bold tracking-tight sm:text-4xl'>Siap mengelola lahan lebih presisi?</h2>
            <p className='mt-2 text-sm text-zinc-400'>
              Masuk dengan 1 klik akun demo untuk melihat alur Petani, Agronomis, Admin Mitra, dan Super Admin.
            </p>
          </div>
          <Link to='/login'>
            <Button
              size='lg'
              className='h-12 shrink-0 rounded-full bg-white px-7 text-sm font-semibold text-zinc-950 hover:bg-zinc-200'
            >
              Masuk Sekarang
              <ArrowRight className='ml-2 size-4' />
            </Button>
          </Link>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className='border-t border-zinc-200/80 py-8 dark:border-zinc-800'>
        <div className='mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6'>
          <div className='flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100'>
            <Leaf className='size-4 text-[#10B981]' />
            <span>ecoagro.</span>
          </div>
          <p>© 2026 EcoAgro Hub — Eco-IoT & Agro-Collaboration Platform.</p>
        </div>
      </footer>
    </div>
  )
}
