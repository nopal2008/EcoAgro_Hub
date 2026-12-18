import axios from 'axios'

export interface ProblemDetails {
  type?: string
  title?: string
  status: number
  code?: string
  detail?: string
  message?: string
  errors?: Record<string, string[]>
}

export class ApiProblemError extends Error {
  status: number
  code?: string
  title?: string
  detail: string
  errors?: Record<string, string[]>

  constructor(problem: ProblemDetails) {
    const detail = problem.detail || problem.message || problem.title || 'Terjadi kesalahan pada server.'

    super(detail)
    this.name = 'ApiProblemError'
    this.status = problem.status
    this.code = problem.code
    this.title = problem.title
    this.detail = detail
    this.errors = problem.errors
  }

  get isDoseLocked(): boolean {
    return this.status === 409 && this.code === 'dose_locked'
  }

  get isOfficerDoubleBooked(): boolean {
    return this.status === 409 && this.code === 'officer_double_booked'
  }
}

export function parseApiError(error: unknown): ApiProblemError {
  if (error instanceof ApiProblemError) return error

  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0
    const data = error.response?.data as Partial<ProblemDetails> | undefined

    return new ApiProblemError({
      type: data?.type,
      title: data?.title,
      status,
      code: data?.code,
      detail: data?.detail || data?.message || error.message || 'Gagal terhubung ke server EcoAgro Hub.',
      errors: data?.errors
    })
  }

  if (error instanceof Error) {
    return new ApiProblemError({ status: 0, detail: error.message })
  }

  return new ApiProblemError({ status: 0, detail: 'Terjadi kesalahan yang tidak diketahui.' })
}
