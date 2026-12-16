import { useEffect, useMemo, useState } from 'react'

import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet'
import type L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '@geoman-io/leaflet-geoman-free'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
import { Layers } from 'lucide-react'

import type { GeoJsonPolygon, LandPlot } from '@/types/api'

interface GeomanControlProps {
  onPolygonCreated: (polygon: GeoJsonPolygon) => void
}

function GeomanDrawControl({ onPolygonCreated }: GeomanControlProps) {
  const map = useMap()

  useEffect(() => {
     
    const pm = (map as any).pm

    if (!pm) return

    pm.addControls({
      position: 'topleft',
      drawMarker: false,
      drawCircleMarker: false,
      drawPolyline: false,
      drawCircle: false,
      drawText: false,
      drawRectangle: true,
      drawPolygon: true,
      editMode: true,
      dragMode: false,
      cutPolygon: false,
      removalMode: true
    })

     
    const handleCreate = (e: any) => {
      const layer = e.layer as L.Polygon
      const geojson = layer.toGeoJSON()

      if (geojson.geometry?.type === 'Polygon') {
        onPolygonCreated({
          type: 'Polygon',
          coordinates: geojson.geometry.coordinates as number[][][]
        })
      }
    }

    map.on('pm:create', handleCreate)

    return () => {
      map.off('pm:create', handleCreate)
      pm.removeControls()
    }
  }, [map, onPolygonCreated])

  return null
}

interface InteractiveGeomanMapProps {
  plots: LandPlot[]
  activePlotPublicId?: string | null
  onSelectPlot?: (publicId: string) => void
  onPolygonCreated: (polygon: GeoJsonPolygon) => void
}

export default function InteractiveGeomanMap({
  plots,
  activePlotPublicId,
  onSelectPlot,
  onPolygonCreated
}: InteractiveGeomanMapProps) {
  const [baseLayer, setBaseLayer] = useState<'satellite' | 'osm'>('satellite')

  const center: [number, number] = useMemo(() => {
    const selected = plots.find(p => p.public_id === activePlotPublicId) ?? plots[0]

    if (selected?.center_lat && selected?.center_lng) {
      return [Number(selected.center_lat), Number(selected.center_lng)]
    }

    return [-6.914744, 107.60981]
  }, [plots, activePlotPublicId])

  const featureCollection = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: plots
        .filter(p => p.geojson_polygon)
        .map(p => ({
          type: 'Feature' as const,
          geometry: p.geojson_polygon!,
          properties: {
            public_id: p.public_id,
            plot_name: p.plot_name,
            area_hectares: p.area_hectares,
            risk_status: p.risk_status
          }
        }))
    }),
    [plots]
  )

  return (
    <div className='relative h-[560px] w-full overflow-hidden rounded-xl border border-border'>
      <MapContainer center={center} zoom={15} className='h-full w-full'>
        {baseLayer === 'satellite' ? (
          <TileLayer
            attribution='Tiles &copy; Esri'
            url='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          />
        ) : (
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url='https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
          />
        )}

        <GeomanDrawControl onPolygonCreated={onPolygonCreated} />

        {featureCollection.features.length > 0 && (
          <GeoJSON
            key={`geoman-plots-${featureCollection.features.length}-${activePlotPublicId ?? ''}`}
            data={featureCollection as unknown as GeoJSON.GeoJsonObject}
            style={feature => {
              const status = (feature?.properties as { risk_status?: string })?.risk_status

              const color =
                status === 'critical' ? '#EF4444' : status === 'warning' ? '#F59E0B' : '#10B981'

              return { color, fillColor: color, fillOpacity: 0.28, weight: 2.5 }
            }}
            onEachFeature={(feature, layer) => {
              const props = feature.properties as {
                public_id?: string
                plot_name?: string
                area_hectares?: number
                risk_status?: string
              }

              layer.bindPopup(
                `<div style="font-size:12px"><strong>${props.plot_name}</strong><br/>Luas: ${Number(props.area_hectares ?? 0).toFixed(2)} Ha<br/>Status: ${props.risk_status}</div>`
              )
              layer.on('click', () => {
                if (props.public_id && onSelectPlot) onSelectPlot(props.public_id)
              })
            }}
          />
        )}
      </MapContainer>

      <button
        type='button'
        onClick={() => setBaseLayer(b => (b === 'satellite' ? 'osm' : 'satellite'))}
        className='absolute top-3 right-3 z-[30] inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white/95 px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-sm backdrop-blur-xs transition hover:bg-white dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-100'
      >
        <Layers className='size-3.5 text-[#10B981]' />
        {baseLayer === 'satellite' ? 'Satelit Esri' : 'Peta OSM'}
      </button>
    </div>
  )
}
