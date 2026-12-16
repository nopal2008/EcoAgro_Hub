import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

import { useAuthStore } from '@/store/auth'
import { parseApiError } from './problem'
import type { AuthTokenResponse } from '@/types/api'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1'

export const HEALTH_BASE_URL =
  import.meta.env.VITE_HEALTH_BASE_URL || 'http://127.0.0.1:8000/api'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json'
  }
})

// Single-flight refresh mutex to prevent refresh token reuse detection (PRD M1)
let refreshPromise: Promise<string | null> | null = null

async function performSingleFlightRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise

  const { refreshToken, setSession, clearSession } = useAuthStore.getState()

  if (!refreshToken) {
    clearSession()

    return null
  }

  refreshPromise = axios
    .post<AuthTokenResponse>(
      `${API_BASE_URL}/auth/refresh`,
      { refresh_token: refreshToken },
      {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        }
      }
    )
    .then(res => {
      const data = res.data

      setSession({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        user: data.user
      })

      return data.access_token
    })
    .catch(() => {
      clearSession()

      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.location.href = '/login'
      }

      return null
    })
    .finally(() => {
      refreshPromise = null
    })

  return refreshPromise
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

apiClient.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableConfig | undefined
    const status = error.response?.status

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/refresh')

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true
      const newToken = await performSingleFlightRefresh()

      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`

        return apiClient(originalRequest)
      }
    }

    return Promise.reject(parseApiError(error))
  }
)
