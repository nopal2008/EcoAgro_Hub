export type UserRole = 'client' | 'agronomist' | 'company_admin' | 'super_admin'

export interface NotificationPreference {
  id?: number
  user_id?: number
  channel: 'in_app' | 'push' | 'whatsapp' | 'sms'
  enabled: boolean
  quiet_from: string | null
  quiet_to: string | null
}

export interface User {
  id: number
  public_id: string
  name: string
  email: string
  phone?: string | null
  avatar_url?: string | null
  company_id: number | null
  roles: UserRole[]
  notification_preferences?: NotificationPreference[]
}

export interface AuthTokenResponse {
  token_type: 'Bearer'
  access_token: string
  expires_in: number
  refresh_token: string
  user: User
}

export interface Company {
  id: number
  public_id: string
  name: string
  license_number?: string | null
  address?: string | null
  contact_email?: string | null
  contact_phone?: string | null
  is_verified: boolean
  is_active: boolean
  created_at?: string
}

export interface Partnership {
  id: number
  public_id: string
  farmer_id: number
  company_id: number
  status: 'pending' | 'active' | 'rejected' | 'ended'
  data_sharing_consent: boolean
  consent_granted_at: string | null
  consent_revoked_at: string | null
  started_at: string | null
  ended_at: string | null
  farmer?: { id: number; public_id: string; name: string; email: string }
  company?: { id: number; public_id: string; name: string; is_verified: boolean }
}

export interface Farm {
  id: number
  public_id: string
  owner_id: number
  name: string
  address: string | null
  region_code: string | null
  timezone: string
  plots_count?: number
  plots?: LandPlot[]
}

export interface GeoJsonPolygon {
  type: 'Polygon'
  coordinates: number[][][]
}

export interface LandPlot {
  id: number
  public_id: string
  user_id: number
  farm_id: number | null
  company_id: number | null
  partnership_id: number | null
  plot_name: string
  geojson_polygon: GeoJsonPolygon | null
  area_hectares: number
  center_lat: number | null
  center_lng: number | null
  soil_type: string
  target_ph: number | null
  bmkg_adm4_code: string | null
  region_code: string | null
  active_mode: 'api' | 'iot'
  risk_status: 'optimal' | 'warning' | 'critical'
  company?: Company | null
}

export interface PlotFeature {
  type: 'Feature'
  geometry: GeoJsonPolygon | null
  properties: {
    id: number
    public_id: string
    plot_name: string
    farmer_name?: string | null
    area_hectares: number
    active_mode: 'api' | 'iot'
    risk_status: 'optimal' | 'warning' | 'critical'
  }
}

export interface PlotFeatureCollection {
  type: 'FeatureCollection'
  features: PlotFeature[]
}

export interface MetricProvenance {
  value: number | string | null
  source: string | null
  measured_at?: string | null
  quality?: string | null
  is_estimate?: boolean
}

export interface DolomiteResult {
  recommended_kg_per_ha?: number
  total_kg?: number
  delta_ph?: number
  current_ph?: number
  target_ph?: number
  soil_type?: string
  note?: string
  [key: string]: unknown
}

export interface SprayWindowEvaluation {
  is_safe?: boolean
  status?: string
  reason?: string
  wind_speed_kmh?: number
  rain_probability_pct?: number
  [key: string]: unknown
}

export interface AlertItem {
  id: number
  public_id: string
  land_plot_id: number
  alert_type: string
  severity: 'info' | 'warning' | 'critical' | string
  state: 'open' | 'acknowledged' | 'resolved'
  title?: string
  description?: string
  message?: string
  is_resolved: boolean
  opened_at?: string | null
  acknowledged_at?: string | null
  resolved_at?: string | null
  created_at?: string
  metadata?: Record<string, unknown> | null
  spore_cone_geojson?: GeoJsonPolygon | null
  land_plot?: { id: number; public_id: string; plot_name: string }
}

export interface ActionTask {
  id: number
  public_id?: string
  land_plot_id: number
  created_by: number
  title: string
  condition_detected: string | null
  crop_impact: string | null
  exact_action: string | null
  priority: 'low' | 'medium' | 'high' | 'urgent' | string
  category: string
  status: 'pending' | 'in_progress' | 'completed'
  due_at: string | null
  completed_at: string | null
  validated_by_id?: number | null
  validated_at?: string | null
  creator?: { id: number; name: string }
}

export interface CropSeasonFit {
  id?: number
  crop_id?: number
  season_phase: 'dry' | 'transition' | 'wet'
  fit_pct: number
}

export interface Crop {
  id: number
  name: string
  min_ph: number
  max_ph: number
  optimal_temp_min: number
  optimal_temp_max: number
  preferred_season: string
  growth_duration_days: number
  season_fits?: CropSeasonFit[]
}

export interface CropRecommendation {
  id: number
  land_plot_id: number
  crop_id: number
  match_score_pct: number
  reason?: string | null
  crop?: Crop
}

export interface PlotDashboardResponse {
  plot: {
    id: number
    public_id: string
    plot_name: string
    active_mode: 'api' | 'iot'
    risk_status: 'optimal' | 'warning' | 'critical'
  }
  mode: 'api' | 'iot'
  effective_mode: 'api' | 'iot'
  fallback_active: boolean
  fallback_reason: string | null
  dose_locked: boolean
  data_source: string | null
  provenance: Record<string, MetricProvenance>
  metrics: {
    soil_ph: number | null
    soil_ph_source: string | null
    soil_moisture_pct: number | null
    temperature_c: number | null
    air_humidity_pct: number | null
    wind_speed_kmh: number | null
    wind_bearing_deg: number | null
    rain_probability_pct: number | null
    rainfall_mm: number | null
    solar_radiation: number | null
    ndvi_index: number | null
    et0_fao_evapotranspiration: number | null
    season_phase: string | null
    recorded_at: string | null
  }
  agronomy: {
    dolomite: DolomiteResult | null
    spray_window: SprayWindowEvaluation | null
  }
  alerts: AlertItem[]
  pending_tasks: ActionTask[]
  crop_recommendations: CropRecommendation[]
}

export interface WeatherSnapshot {
  id: number
  source: string
  valid_at: string | null
  fetched_at: string | null
  temperature_c: number | null
  rainfall_mm: number | null
  rain_probability_pct: number | null
  wind_speed_kmh: number | null
  wind_bearing_deg: number | null
  wind_direction?: string | null
  solar_radiation?: number | null
  ndvi_index?: number | null
  season_phase?: string | null
}

export interface PlotWeatherResponse {
  source: string | null
  fetched_at: string | null
  current: WeatherSnapshot | null
  forecast_48h: WeatherSnapshot[]
}

export interface ManualMeasurement {
  id: number
  public_id?: string
  land_plot_id: number
  method: 'test_kit' | 'lab' | 'handheld_meter'
  soil_ph: number
  measured_at: string
  lab_reference: string | null
  note: string | null
  measured_by?: { id: number; public_id: string; name: string }
}

export interface DeviceCalibration {
  id: number
  sensor: string
  method: string | null
  offset_value: number | null
  slope_value: number | null
  calibrated_at: string
  next_due_at: string | null
  note: string | null
}

export interface IotDevice {
  id: number
  public_id: string
  land_plot_id: number
  device_code: string
  token_prefix: string | null
  connectivity: 'wifi' | 'lora' | 'gsm'
  firmware_version: string | null
  latitude: number | null
  longitude: number | null
  status: 'online' | 'offline' | string
  last_seen_at: string | null
  calibrations?: DeviceCalibration[]
}

export interface HistorySeriesPoint {
  timestamp: string | null
  value: number
  source: string
}

export interface PlotHistoryResponse {
  metric: 'temp' | 'wind' | 'ph'
  api_comparison_available: boolean
  iot_series: HistorySeriesPoint[]
  api_series: HistorySeriesPoint[]
}

export interface Consultation {
  id: number
  public_id?: string
  land_plot_id: number
  client_id: number
  agronomist_id: number | null
  subject: string
  status: 'open' | 'resolved'
  created_at?: string
  closed_at?: string | null
  land_plot?: { id: number; public_id: string; plot_name: string }
  client?: { id: number; public_id: string; name: string }
  agronomist?: { id: number; public_id: string; name: string } | null
}

export interface AiDiagnosisPayload {
  status?: string
  disease_name?: string
  disease?: string
  confidence?: number
  confidence_pct?: number
  recommendation?: string
  treatment?: string
  [key: string]: unknown
}

export interface ConsultationMessage {
  id: number
  consultation_id: number
  sender_id: number
  message: string
  attachment_image_url: string | null
  attached_sensor_snapshot: Record<string, unknown> | null
  ai_diagnosis_payload: AiDiagnosisPayload | null
  is_agronomist_validated: boolean
  created_at: string
  sender?: { id: number; name: string; email?: string }
}

export interface FieldVisit {
  id: number
  public_id?: string
  land_plot_id: number
  requested_by: number
  assigned_officer_id: number | null
  purpose: string
  status: 'requested' | 'scheduled' | 'completed' | 'cancelled'
  scheduled_at: string | null
  officer_notes: string | null
  created_at?: string
  land_plot?: { id: number; public_id: string; plot_name: string }
  requester?: { id: number; name: string }
  assigned_officer?: { id: number; name: string } | null
}

export interface CyclePhasePlan {
  id: number
  crop_cycle_id: number
  phase: 'tillage' | 'planting' | 'maintenance' | 'harvest'
  planned_start: string
  planned_end: string
  actual_start: string | null
}

export interface LogisticsJob {
  id: number
  public_id: string
  crop_cycle_id: number
  company_id: number
  job_type: 'lime_delivery' | 'fertilizer_delivery' | 'harvest_pickup'
  status: 'planned' | 'in_transit' | 'done' | 'cancelled'
  scheduled_at: string
  quantity: number | null
  unit: string | null
  note: string | null
}

export interface CropCycle {
  id: number
  public_id: string
  land_plot_id: number
  crop_id: number
  status: 'active' | 'closed'
  current_phase: 'tillage' | 'planting' | 'maintenance' | 'harvest'
  planting_date: string
  estimated_harvest_date: string | null
  actual_harvest_date: string | null
  estimated_yield_tons: number | null
  actual_yield_tons: number | null
  offtaker_status: string | null
  crop?: Crop
  phases?: CyclePhasePlan[]
  logistics_jobs?: LogisticsJob[]
}

export interface PlotCalendarResponse {
  plot_public_id: string
  active_cycle: CropCycle | null
  phases: CyclePhasePlan[]
  logistics_jobs: LogisticsJob[]
  rainfall_outlook: WeatherSnapshot[]
}

export interface NotificationItem {
  id: number
  public_id: string
  channel: string
  title?: string
  body?: string
  message?: string
  status: 'queued' | 'sent' | 'read'
  read_at: string | null
  created_at: string
  payload?: Record<string, unknown> | null
}

export interface FormulaVersion {
  id: number
  public_id: string
  code: string
  version: number
  params: Record<string, unknown>
  status: 'draft' | 'validated'
  source_ref: string | null
  validated_at: string | null
  validated_by?: { id: number; public_id: string; name: string } | null
}

export interface CompanyDashboardResponse {
  kpis: {
    total_consented_plots: number
    total_area_hectares: number
    critical_plots: number
    warning_plots: number
    optimal_plots: number
    open_alerts: number
    open_consultations: number
  }
}

export interface HarvestForecastRow {
  cycle_public_id: string
  plot_public_id: string | null
  plot_name: string | null
  farmer_name: string | null
  crop_name: string | null
  current_phase: string
  estimated_harvest_date: string | null
  estimated_yield_tons: number | null
  ndvi_index: number | null
  offtaker_status: string | null
  logistics_jobs_count: number
}

export interface IntegrationRun {
  id: number
  provider: string
  endpoint?: string | null
  status: string
  http_status?: number | null
  duration_ms?: number | null
  error_message?: string | null
  started_at: string
  finished_at?: string | null
}

export interface AuditLogItem {
  id: number
  action: string
  entity_type: string
  entity_id: string
  before_state?: Record<string, unknown> | null
  after_state?: Record<string, unknown> | null
  created_at: string
  actor?: { id: number; public_id: string; name: string; email: string } | null
}

export interface PaginatedResponse<T> {
  data: T[]
  current_page?: number
  last_page?: number
  total?: number
}
