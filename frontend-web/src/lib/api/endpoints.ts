import { apiClient, API_BASE_URL } from './client'
import type {
  ActionTask,
  AlertItem,
  AuditLogItem,
  AuthTokenResponse,
  Company,
  CompanyDashboardResponse,
  Consultation,
  ConsultationMessage,
  Crop,
  CropCycle,
  Farm,
  FieldVisit,
  FormulaVersion,
  HarvestForecastRow,
  IntegrationRun,
  IotDevice,
  LandPlot,
  LogisticsJob,
  ManualMeasurement,
  NotificationItem,
  NotificationPreference,
  PaginatedResponse,
  Partnership,
  PlotCalendarResponse,
  PlotDashboardResponse,
  PlotFeatureCollection,
  PlotHistoryResponse,
  PlotWeatherResponse,
  User
} from '@/types/api'

// M1: Auth & Profile
export const authApi = {
  login: async (payload: { email: string; password: string; device_name?: string }) => {
    const { data } = await apiClient.post<AuthTokenResponse>('/auth/login', payload)

    return data
  },
  register: async (payload: {
    name: string
    email: string
    phone?: string
    password: string
    password_confirmation: string
  }) => {
    const { data } = await apiClient.post<AuthTokenResponse>('/auth/register', payload)

    return data
  },
  logout: async (refreshToken?: string | null) => {
    const { data } = await apiClient.post('/auth/logout', refreshToken ? { refresh_token: refreshToken } : {})

    return data
  },
  me: async () => {
    const { data } = await apiClient.get<User>('/me')

    return data
  },
  updateMe: async (payload: { name?: string; phone?: string | null; avatar_url?: string | null }) => {
    const { data } = await apiClient.patch<User>('/me', payload)

    return data
  },
  inviteStaff: async (
    companyIdentifier: string | number,
    payload: { name: string; email: string; phone?: string; role: 'agronomist' | 'company_admin'; password: string }
  ) => {
    const { data } = await apiClient.post<User>(`/companies/${companyIdentifier}/staff`, payload)

    return data
  }
}

// M2: Companies & Partnerships
export const partnershipApi = {
  listCompanies: async (verifiedOnly?: boolean) => {
    const { data } = await apiClient.get<{ data: Company[] }>('/companies', {
      params: verifiedOnly ? { verified: true } : undefined
    })

    return data.data
  },
  listPartnerships: async () => {
    const { data } = await apiClient.get<{ data: Partnership[] }>('/partnerships')

    return data.data
  },
  requestPartnership: async (companyId: string | number) => {
    const { data } = await apiClient.post<Partnership>('/partnerships', { company_id: companyId })

    return data
  },
  updatePartnershipStatus: async (partnershipPublicId: string, status: 'active' | 'rejected' | 'ended') => {
    const { data } = await apiClient.patch<Partnership>(`/partnerships/${partnershipPublicId}`, { status })

    return data
  },
  updateConsent: async (partnershipPublicId: string, granted: boolean) => {
    const { data } = await apiClient.put<Partnership>(`/partnerships/${partnershipPublicId}/consent`, { granted })

    return data
  },
  linkPlot: async (plotPublicId: string, partnershipPublicId: string) => {
    const { data } = await apiClient.post<LandPlot>(`/plots/${plotPublicId}/partnership`, {
      partnership_id: partnershipPublicId
    })

    return data
  }
}

// M3: Farms & Plots
export const plotApi = {
  listFarms: async () => {
    const { data } = await apiClient.get<{ data: Farm[] }>('/farms')

    return data.data
  },
  createFarm: async (payload: { name: string; address?: string; region_code?: string; timezone?: string }) => {
    const { data } = await apiClient.post<Farm>('/farms', payload)

    return data
  },
  createFarmPlot: async (
    farmPublicId: string,
    payload: {
      name: string
      geometry: { type: 'Polygon'; coordinates: number[][][] }
      soil_type: string
      target_ph?: number
      bmkg_adm4_code?: string
      active_mode?: 'api' | 'iot'
    }
  ) => {
    const { data } = await apiClient.post<LandPlot>(`/farms/${farmPublicId}/plots`, payload)

    return data
  },
  listPlots: async () => {
    const { data } = await apiClient.get<PaginatedResponse<LandPlot>>('/plots')

    return data.data
  },
  listPlotsBbox: async (bbox: string) => {
    const { data } = await apiClient.get<PlotFeatureCollection>('/plots', { params: { bbox } })

    return data
  },
  getPlot: async (plotPublicId: string) => {
    const { data } = await apiClient.get<LandPlot>(`/plots/${plotPublicId}`)

    return data
  },
  switchMode: async (plotPublicId: string, mode: 'api' | 'iot') => {
    const { data } = await apiClient.patch<{ plot: LandPlot }>(`/plots/${plotPublicId}/mode`, { mode })

    return data.plot
  },
  getDashboard: async (plotPublicId: string, mode?: 'api' | 'iot') => {
    const { data } = await apiClient.get<PlotDashboardResponse>(`/plots/${plotPublicId}/dashboard`, {
      params: mode ? { mode } : undefined
    })

    return data
  },
  syncWeather: async (plotPublicId: string) => {
    const { data } = await apiClient.post(`/plots/${plotPublicId}/sync-weather`)

    return data
  }
}

// M4: Crops & Formulas
export const referenceApi = {
  listCrops: async () => {
    const { data } = await apiClient.get<{ data: Crop[] }>('/crops')

    return data.data
  },
  createCrop: async (payload: {
    name: string
    min_ph: number
    max_ph: number
    optimal_temp_min: number
    optimal_temp_max: number
    preferred_season: string
    growth_duration_days: number
    season_fits?: Record<string, number>
  }) => {
    const { data } = await apiClient.post<Crop>('/admin/crops', payload)

    return data
  },
  listFormulas: async (code?: string) => {
    const { data } = await apiClient.get<{ data: FormulaVersion[] }>('/admin/formulas', {
      params: code ? { code } : undefined
    })

    return data.data
  },
  createFormula: async (payload: { code: string; params: Record<string, unknown>; source_ref?: string }) => {
    const { data } = await apiClient.post<FormulaVersion>('/admin/formulas', payload)

    return data
  },
  validateFormula: async (formulaPublicId: string) => {
    const { data } = await apiClient.post<FormulaVersion>(`/admin/formulas/${formulaPublicId}/validate`)

    return data
  }
}

// M5 & M6: IoT Devices & Manual Measurements
export const iotApi = {
  listDevices: async (plotPublicId: string) => {
    const { data } = await apiClient.get<{ data: IotDevice[] }>(`/plots/${plotPublicId}/devices`)

    return data.data
  },
  registerDevice: async (
    plotPublicId: string,
    payload: {
      device_code: string
      connectivity?: 'wifi' | 'lora' | 'gsm'
      firmware_version?: string
      latitude?: number
      longitude?: number
    }
  ) => {
    const { data } = await apiClient.post<{ device: IotDevice; device_token: string; notice: string }>(
      `/plots/${plotPublicId}/devices`,
      payload
    )

    return data
  },
  rotateToken: async (devicePublicId: string) => {
    const { data } = await apiClient.post<{
      device_public_id: string
      token_prefix: string
      device_token: string
      notice: string
    }>(`/devices/${devicePublicId}/rotate-token`)

    return data
  },
  revokeDevice: async (devicePublicId: string) => {
    const { data } = await apiClient.delete<{ message: string }>(`/devices/${devicePublicId}`)

    return data
  },
  createCalibration: async (
    devicePublicId: string,
    payload: {
      sensor: string
      method?: string
      offset_value?: number
      slope_value?: number
      calibrated_at: string
      next_due_at?: string
      note?: string
    }
  ) => {
    const { data } = await apiClient.post(`/devices/${devicePublicId}/calibrations`, payload)

    return data
  },
  listMeasurements: async (plotPublicId: string) => {
    const { data } = await apiClient.get<{ data: ManualMeasurement[] }>(`/plots/${plotPublicId}/measurements`)

    return data.data
  },
  createMeasurement: async (
    plotPublicId: string,
    payload: {
      method: 'test_kit' | 'lab' | 'handheld_meter'
      soil_ph: number
      measured_at: string
      lab_reference?: string
      note?: string
    }
  ) => {
    const { data } = await apiClient.post<ManualMeasurement>(`/plots/${plotPublicId}/measurements`, payload)

    return data
  }
}

// M7, M8, M16: Weather, Decision Engine, History, CSV
export const decisionApi = {
  getWeather: async (plotPublicId: string) => {
    const { data } = await apiClient.get<PlotWeatherResponse>(`/plots/${plotPublicId}/weather`)

    return data
  },
  getDecisionSummary: async (plotPublicId: string, mode?: 'api' | 'iot') => {
    const { data } = await apiClient.get<Record<string, unknown>>(`/plots/${plotPublicId}/decision-summary`, {
      params: mode ? { mode } : undefined
    })

    return data
  },
  runCalculation: async (
    plotPublicId: string,
    kind: 'dolomite' | 'spray_window' | 'crop_match' | 'water_balance' | 'harvest_projection'
  ) => {
    const { data } = await apiClient.post<Record<string, unknown>>(`/plots/${plotPublicId}/calculations/${kind}`)

    return data
  },
  getHistory: async (
    plotPublicId: string,
    params: { metric: 'temp' | 'wind' | 'ph'; from?: string; to?: string; compare?: 'api' }
  ) => {
    const { data } = await apiClient.get<PlotHistoryResponse>(`/plots/${plotPublicId}/history`, { params })

    return data
  },
  downloadExportCsv: async (plotPublicId: string) => {
    const response = await apiClient.get(`${API_BASE_URL}/plots/${plotPublicId}/export.csv`, {
      responseType: 'blob'
    })

    return response.data as Blob
  }
}

// M9: Alerts
export const alertApi = {
  list: async (params?: { state?: 'open' | 'acknowledged' | 'resolved'; plot_id?: string }) => {
    const { data } = await apiClient.get<{ data: AlertItem[] }>('/alerts', { params })

    return data.data
  },
  acknowledge: async (alertPublicId: string) => {
    const { data } = await apiClient.post<AlertItem>(`/alerts/${alertPublicId}/acknowledge`)

    return data
  },
  resolve: async (alertPublicId: string) => {
    const { data } = await apiClient.post<AlertItem>(`/alerts/${alertPublicId}/resolve`)

    return data
  }
}

// M10: Action Tasks (NOTE: backend index/store/updateStatus type-hint int $plot / int $task)
export const taskApi = {
  list: async (plotId: number) => {
    const { data } = await apiClient.get<PaginatedResponse<ActionTask>>(`/plots/${plotId}/tasks`)

    return data.data
  },
  create: async (
    plotId: number,
    payload: {
      title: string
      condition_detected: string
      crop_impact: string
      exact_action: string
      priority: 'low' | 'medium' | 'high' | 'urgent'
      category: string
      due_at?: string
    }
  ) => {
    const { data } = await apiClient.post<ActionTask>(`/plots/${plotId}/tasks`, payload)

    return data
  },
  updateStatus: async (taskId: number, status: 'pending' | 'in_progress' | 'completed') => {
    const { data } = await apiClient.patch<{ task: ActionTask }>(`/tasks/${taskId}/status`, { status })

    return data.task
  },
  validateTask: async (taskIdentifier: string | number) => {
    const { data } = await apiClient.post<{ task: ActionTask }>(`/tasks/${taskIdentifier}/validate`)

    return data.task
  }
}

// M11: Notifications
export const notificationApi = {
  list: async (status?: 'queued' | 'sent' | 'read') => {
    const { data } = await apiClient.get<{ data: NotificationItem[] }>('/notifications', {
      params: status ? { status } : undefined
    })

    return data.data
  },
  markRead: async (notificationPublicId: string) => {
    const { data } = await apiClient.patch<NotificationItem>(`/notifications/${notificationPublicId}/read`)

    return data
  },
  getPreferences: async () => {
    const { data } = await apiClient.get<{ data: NotificationPreference[] }>('/me/notification-preferences')

    return data.data
  },
  updatePreferences: async (preferences: NotificationPreference[]) => {
    const { data } = await apiClient.put<{ data: NotificationPreference[] }>('/me/notification-preferences', {
      preferences
    })

    return data.data
  }
}

// M12: Consultations & Presigned Uploads
export const consultationApi = {
  presignUpload: async (payload: {
    kind?: 'leaf_photo' | 'attachment' | 'report'
    mime_type: 'image/jpeg' | 'image/png' | 'image/webp'
    size_bytes: number
    filename?: string
  }) => {
    const { data } = await apiClient.post<{
      attachment: { public_id: string; storage_key: string }
      upload_url: string
      method: string
      headers: Record<string, string>
    }>('/uploads/presign', payload)

    return data
  },
  uploadContent: async (attachmentPublicId: string, file: File) => {
    const formData = new FormData()

    formData.append('file', file)

    const { data } = await apiClient.put(`/uploads/${attachmentPublicId}/content`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    return data
  },
  confirmUpload: async (attachmentPublicId: string) => {
    const { data } = await apiClient.post(`/uploads/${attachmentPublicId}/confirm`)

    return data
  },
  createConsultation: async (plotId: number, subject: string) => {
    const { data } = await apiClient.post<{ consultation: Consultation }>(`/plots/${plotId}/consultations`, { subject })

    return data.consultation
  },
  listMessages: async (consultationId: number) => {
    const { data } = await apiClient.get<PaginatedResponse<ConsultationMessage>>(
      `/consultations/${consultationId}/messages`
    )

    return data.data
  },
  sendMessage: async (
    consultationId: number,
    payload: { message?: string; image?: File | null; attach_sensor_snapshot?: boolean }
  ) => {
    const formData = new FormData()

    if (payload.message) formData.append('message', payload.message)
    if (payload.attach_sensor_snapshot) formData.append('attach_sensor_snapshot', '1')
    if (payload.image) formData.append('image', payload.image)

    const { data } = await apiClient.post<{ message: ConsultationMessage }>(
      `/consultations/${consultationId}/messages`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    )

    return data.message
  },
  validateDiagnosis: async (messageId: number, isAgronomistValidated: boolean) => {
    const { data } = await apiClient.patch<{ message: ConsultationMessage }>(
      `/consultation-messages/${messageId}/diagnosis`,
      { is_agronomist_validated: isAgronomistValidated }
    )

    return data.message
  },
  resolveConsultation: async (consultationIdentifier: string | number) => {
    const { data } = await apiClient.post<{ consultation: Consultation }>(
      `/consultations/${consultationIdentifier}/resolve`
    )

    return data.consultation
  }
}

// M13: Field Visits
export const visitApi = {
  list: async () => {
    const { data } = await apiClient.get<PaginatedResponse<FieldVisit>>('/visits')

    return data.data
  },
  create: async (payload: { land_plot_id: number; purpose: string }) => {
    const { data } = await apiClient.post<{ field_visit: FieldVisit }>('/visits', payload)

    return data.field_visit
  },
  update: async (
    visitId: number,
    payload: {
      status: 'scheduled' | 'completed' | 'cancelled'
      assigned_officer_id?: number
      scheduled_at?: string
      officer_notes?: string
    }
  ) => {
    const { data } = await apiClient.patch<{ field_visit: FieldVisit }>(`/visits/${visitId}`, payload)

    return data.field_visit
  }
}

// M14: Crop Cycles & Calendar
export const cycleApi = {
  createCycle: async (plotPublicId: string, payload: { crop_id: number; planting_date: string }) => {
    const { data } = await apiClient.post<CropCycle>(`/plots/${plotPublicId}/cycles`, payload)

    return data
  },
  updatePhase: async (
    cyclePublicId: string,
    payload: {
      phase: 'tillage' | 'planting' | 'maintenance' | 'harvest'
      status?: 'active' | 'closed'
      actual_harvest_date?: string
      actual_yield_tons?: number
    }
  ) => {
    const { data } = await apiClient.patch<CropCycle>(`/cycles/${cyclePublicId}/phase`, payload)

    return data
  },
  getCalendar: async (plotPublicId: string) => {
    const { data } = await apiClient.get<PlotCalendarResponse>(`/plots/${plotPublicId}/calendar`)

    return data
  }
}

// M15, M17, M18, M19: Company Portal & Admin
export const companyApi = {
  dashboard: async () => {
    const { data } = await apiClient.get<CompanyDashboardResponse>('/company/dashboard')

    return data
  },
  plots: async () => {
    const { data } = await apiClient.get<PlotFeatureCollection>('/company/plots')

    return data
  },
  incidents: async () => {
    const { data } = await apiClient.get<{ data: AlertItem[] }>('/company/incidents')

    return data.data
  },
  consultations: async (status?: 'open' | 'resolved') => {
    const { data } = await apiClient.get<{ data: Consultation[] }>('/company/consultations', {
      params: status ? { status } : undefined
    })

    return data.data
  },
  harvestForecast: async () => {
    const { data } = await apiClient.get<{ data: HarvestForecastRow[] }>('/company/harvest-forecast')

    return data.data
  },
  createLogisticsJob: async (payload: {
    crop_cycle_id: string
    job_type: 'lime_delivery' | 'fertilizer_delivery' | 'harvest_pickup'
    scheduled_at: string
    quantity?: number
    unit?: string
    note?: string
  }) => {
    const { data } = await apiClient.post<LogisticsJob>('/company/logistics-jobs', payload)

    return data
  },
  updateLogisticsJob: async (
    jobPublicId: string,
    payload: {
      status?: 'planned' | 'in_transit' | 'done' | 'cancelled'
      scheduled_at?: string
      quantity?: number
      unit?: string
      note?: string
    }
  ) => {
    const { data } = await apiClient.patch<LogisticsJob>(`/company/logistics-jobs/${jobPublicId}`, payload)

    return data
  },
  verifyCompany: async (companyPublicId: string, isVerified: boolean) => {
    const { data } = await apiClient.patch<Company>(`/admin/companies/${companyPublicId}/verify`, {
      is_verified: isVerified
    })

    return data
  },
  integrationRuns: async () => {
    const { data } = await apiClient.get<{ data: IntegrationRun[] }>('/admin/integration-runs')

    return data.data
  },
  auditLogs: async () => {
    const { data } = await apiClient.get<{ data: AuditLogItem[] }>('/admin/audit-logs')

    return data.data
  }
}
