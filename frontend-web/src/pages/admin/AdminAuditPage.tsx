import { useQuery } from '@tanstack/react-query'
import { Activity, ShieldCheck } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { companyApi } from '@/lib/api/endpoints'

export default function AdminAuditPage() {
  const { data: integrationRuns = [] } = useQuery({
    queryKey: ['admin-integration-runs'],
    queryFn: companyApi.integrationRuns
  })

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: companyApi.auditLogs
  })

  return (
    <Tabs defaultValue='audit' className='space-y-4'>
      <TabsList>
        <TabsTrigger value='audit'>
          <ShieldCheck className='mr-1.5 size-4' />
          Audit Logs (Append-Only) ({auditLogs.length})
        </TabsTrigger>
        <TabsTrigger value='integrations'>
          <Activity className='mr-1.5 size-4' />
          Integration Runs ({integrationRuns.length})
        </TabsTrigger>
      </TabsList>

      <TabsContent value='audit'>
        <Card className='rounded-xl border-border/80'>
          <CardHeader>
            <CardTitle className='text-base'>Jejak Audit Sistem (Read-Only / Append-Only)</CardTitle>
            <CardDescription className='text-xs'>
              Terproteksi trigger database MySQL — mencatat login, consent, validasi HITL, ekspor CSV, dan perubahan
              formula.
            </CardDescription>
          </CardHeader>
          <CardContent className='overflow-x-auto'>
            <table className='w-full text-left text-xs'>
              <thead className='border-b text-muted-foreground'>
                <tr>
                  <th className='pb-2 pr-4'>Waktu</th>
                  <th className='pb-2 pr-4'>Aktor</th>
                  <th className='pb-2 pr-4'>Aksi</th>
                  <th className='pb-2 pr-4'>Entitas</th>
                  <th className='pb-2'>ID Entitas</th>
                </tr>
              </thead>
              <tbody className='divide-y'>
                {auditLogs.map(log => (
                  <tr key={log.id}>
                    <td className='py-2.5 pr-4 whitespace-nowrap text-muted-foreground'>
                      {new Date(log.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className='py-2.5 pr-4 font-medium'>{log.actor?.name ?? 'System'}</td>
                    <td className='py-2.5 pr-4'>
                      <Badge variant='outline' className='font-mono text-[10px]'>
                        {log.action}
                      </Badge>
                    </td>
                    <td className='py-2.5 pr-4'>{log.entity_type}</td>
                    <td className='py-2.5 font-mono text-[11px] text-muted-foreground'>{log.entity_id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value='integrations'>
        <Card className='rounded-xl border-border/80'>
          <CardHeader>
            <CardTitle className='text-base'>Kesehatan Integrasi Eksternal (BMKG / Open-Meteo / NASA / AI-GIS)</CardTitle>
          </CardHeader>
          <CardContent className='overflow-x-auto'>
            <table className='w-full text-left text-xs'>
              <thead className='border-b text-muted-foreground'>
                <tr>
                  <th className='pb-2 pr-4'>Mulai</th>
                  <th className='pb-2 pr-4'>Provider</th>
                  <th className='pb-2 pr-4'>Status</th>
                  <th className='pb-2 pr-4'>Durasi</th>
                  <th className='pb-2'>Error</th>
                </tr>
              </thead>
              <tbody className='divide-y'>
                {integrationRuns.length === 0 ? (
                  <tr>
                    <td colSpan={5} className='py-8 text-center text-muted-foreground'>
                      Belum ada riwayat panggilan integrasi eksternal.
                    </td>
                  </tr>
                ) : (
                  integrationRuns.map(run => (
                    <tr key={run.id}>
                      <td className='py-2.5 pr-4 whitespace-nowrap text-muted-foreground'>
                        {new Date(run.started_at).toLocaleString('id-ID')}
                      </td>
                      <td className='py-2.5 pr-4 font-semibold'>{run.provider}</td>
                      <td className='py-2.5 pr-4'>
                        <Badge
                          className={
                            run.status === 'success' || run.status === 'ok'
                              ? 'bg-emerald-500/15 text-emerald-700'
                              : 'bg-red-500/15 text-red-700'
                          }
                        >
                          {run.status}
                        </Badge>
                      </td>
                      <td className='py-2.5 pr-4'>{run.duration_ms ? `${run.duration_ms} ms` : '—'}</td>
                      <td className='py-2.5 text-red-600'>{run.error_message ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}
