import { useMemo, useState } from 'react'

import L from 'leaflet'
import { AlertTriangle, CloudRain, Droplets, Layers, Thermometer, Wind } from 'lucide-react'
import { GeoJSON, MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'

import 'leaflet/dist/leaflet.css'

import { cn } from '@/lib/utils'
import type { AlertItem, IotDevice, LandPlot, PlotFeatureCollection } from '@/types/api'

const iotPinIcon = L.divIcon({
  className: 'ecoagro-iot-pin',
  html: `<div style="width:26px;height:26px;border-radius:9999px;background:#09090B;border:2px solid #10B981;box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#34D399;font-size:10px;font-weight:700;">IoT</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13]
})

const riskColor = (status?: string) => {
  switch (status) {
    case 'critical':
      return { color: '#EF4444', fillColor: '#EF4444', fillOpacity: 0.3 }
    case 'warning':
      return { color: '#F59E0B', fillColor: '#F59E0B', fillOpacity: 0.28 }
    default:
      return { color: '#10B981', fillColor: '#10B981', fillOpacity: 0.25 }
  }
}

interface DashboardMiniMapProps {
  plots: LandPlot[]
  activePlot: LandPlot | null
  bboxCollection?: PlotFeatureCollection | null
  devices?: IotDevice[]
  alerts?: AlertItem[]
  onSelectPlot?: (publicId: string) => void
  heightClass?: string
}

export default function DashboardMiniMap({
  plots,
  activePlot,
  bboxCollection,
  devices = [],
  alerts = [],
  onSelectPlot,
  heightClass = 'h-[360px]'
}: DashboardMiniMapProps) {
  const [baseLayer, setBaseLayer] = useState<'satellite' | 'osm'>('satellite')
  const [activeFilter, setActiveFilter] = useState<'ph' | 'moisture' | 'wind' | 'rain'>('ph')

  const center: [number, number] = useMemo(() => {
    if (activePlot?.center_lat && activePlot?.center_lng) {
      return [Number(activePlot.center_lat), Number(activePlot.center_lng)]
    }

    const firstWithCenter = plots.find(p => p.center_lat && p.center_lng)

    if (firstWithCenter?.center_lat && firstWithCenter?.center_lng) {
      return [Number(firstWithCenter.center_lat), Number(firstWithCenter.center_lng)]
    }

    return [-6.914744, 107.60981]
  }, [activePlot, plots])

  const featureCollection = useMemo(() => {
    if (bboxCollection?.features?.length) return bboxCollection

    return {
      type: 'FeatureCollection' as const,
      features: plots
        .filter(p => p.geojson_polygon)
        .map(p => ({
          type: 'Feature' as const,
          geometry: p.geojson_polygon!,
          properties: {
            id: p.id,
            public_id: p.public_id,
            plot_name: p.plot_name,
            area_hectares: p.area_hectares,
            active_mode: p.active_mode,
            risk_status: p.risk_status
          }
        }))
    }
  }, [bboxCollection, plots])

  const sporeAlerts = useMemo(
    () => alerts.filter(a => a.alert_type === 'pest_risk' && a.spore_cone_geojson),
    [alerts]
  )

  const topAlert = alerts[0]

  return (
    <div className='space-y-3'>
      <div className={cn('relative w-full overflow-hidden rounded-xl border border-border', heightClass)}>
        <MapContainer
          key={`${center[0].toFixed(3)}-${center[1].toFixed(3)}`}
          center={center}
          zoom={15}
          scrollWheelZoom={false}
          className='h-full w-full'
        >
          {baseLayer === 'satellite' ? (
            <TileLayer
              attribution='&copy; Esri'
              url='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
            />
          ) : (
            <TileLayer
              attribution='&copy; OpenStreetMap'
              url='https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
            />
          )}

          {featureCollection.features.length > 0 && (
            <GeoJSON
              key={`${featureCollection.features.length}-${activePlot?.public_id ?? ''}-${activeFilter}`}
              data={featureCollection as unknown as GeoJSON.GeoJsonObject}
              style={feature => {
                const props = feature?.properties as { public_id?: string; risk_status?: string } | undefined
                const base = riskColor(props?.risk_status)
                const isSelected = props?.public_id === activePlot?.public_id

                return {
                  ...base,
                  weight: isSelected ? 3 : 2,
                  dashArray: isSelected ? undefined : '4 3'
                }
              }}
              onEachFeature={(feature, layer) => {
                const props = feature.properties as {
                  public_id?: string
                  plot_name?: string
                  area_hectares?: number
                  risk_status?: string
                }

                layer.bindPopup(
                  `<div style="font-size:12px">
                    <strong>${props.plot_name ?? 'Blok Lahan'}</strong><br/>
                    Luas: ${Number(props.area_hectares ?? 0).toFixed(2)} Ha<br/>
                    Risiko: <span style="text-transform:uppercase;font-weight:600">${props.risk_status ?? 'optimal'}</span>
                  </div>`
                )
                layer.on('click', () => {
                  if (props.public_id && onSelectPlot) {
                    onSelectPlot(props.public_id)
                  }
                })
              }}
            />
          )}

          {sporeAlerts.map(alert => (
            <GeoJSON
              key={`spore-${alert.public_id}`}
              data={alert.spore_cone_geojson as unknown as GeoJSON.GeoJsonObject}
              style={{
                color: '#DC2626',
                fillColor: '#EF4444',
                fillOpacity: 0.25,
                weight: 2,
                dashArray: '6 4'
              }}
            />
          ))}

          {devices
            .filter(d => d.latitude && d.longitude)
            .map(device => (
              <Marker
                key={device.public_id}
                position={[Number(device.latitude), Number(device.longitude)]}
                icon={iotPinIcon}
              >
                <Popup>
                  <div className='text-xs'>
                    <p className='font-semibold'>{device.device_code}</p>
                    <p>Status: {device.status}</p>
                    <p>Koneksi: {device.connectivity?.toUpperCase()}</p>
                  </div>
                </Popup>
              </Marker>
            ))}
        </MapContainer>

        {/* Top-Right Layer Switcher (never collides with bottom-right Leaflet attribution) */}
        <div className='pointer-events-auto absolute top-3 right-3 z-[30]'>
          <button
            type='button'
            onClick={() => setBaseLayer(b => (b === 'satellite' ? 'osm' : 'satellite'))}
            className='inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white/95 px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-sm backdrop-blur-xs transition hover:bg-white dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-100'
          >
            <Layers className='size-3.5 text-[#10B981]' />
            {baseLayer === 'satellite' ? 'Satelit' : 'Peta OSM'}
          </button>
        </div>

        {/* Bottom-Left Filter Pill */}
        <div className='pointer-events-auto absolute bottom-3 left-3 z-[30] flex flex-wrap items-center gap-1 rounded-full border border-zinc-200/80 bg-white/95 p-1 text-xs shadow-sm backdrop-blur-xs dark:border-zinc-700 dark:bg-zinc-900/95'>
          {[
            { id: 'ph' as const, label: 'pH', icon: Thermometer },
            { id: 'moisture' as const, label: 'Kelembaban', icon: Droplets },
            { id: 'wind' as const, label: 'Angin', icon: Wind },
            { id: 'rain' as const, label: 'Hujan', icon: CloudRain }
          ].map(item => {
            const Icon = item.icon

            return (
              <button
                key={item.id}
                type='button'
                onClick={() => setActiveFilter(item.id)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition',
                  activeFilter === item.id
                    ? 'bg-zinc-950 text-white dark:bg-[#10B981] dark:text-zinc-950'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                )}
              >
                <Icon className='size-3' />
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Subtle Status Strip Underneath Map */}
      {topAlert ? (
        <div className='flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'>
          <AlertTriangle className='mt-0.5 size-4 shrink-0 text-amber-600' />
          <p>
            <span className='font-semibold'>{topAlert.title ?? 'Peringatan aktif'}:</span>{' '}
            {topAlert.description ?? topAlert.message ?? 'Perlu perhatian segera pada blok ini.'}
          </p>
        </div>
      ) : (
        <div className='flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground'>
          <span className='size-2 rounded-full bg-[#10B981]' />
          Tidak ada peringatan kritis aktif pada blok ini. Kondisi lahan terpantau stabil.
        </div>
      )}
    </div>
  )
}
