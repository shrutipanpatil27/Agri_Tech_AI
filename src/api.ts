import i18n from './i18n'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export type CurrentUser = {
    id: string
    name: string
    mobile: string
    role: 'farmer' | 'buyer' | 'admin'
    language: 'en' | 'hi' | 'mr'
    preferred_theme: 'light' | 'dark'
    state: string | null
    district: string | null
    village: string | null
    farm_size_acres: number | null
}

export class ApiError extends Error {
    readonly status: number

    constructor(message: string, status: number) {
        super(message)
        this.name = 'ApiError'
        this.status = status
    }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = sessionStorage.getItem('krishisetu-token')
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
    let response: Response
    try {
        response = await fetch(`${API_URL}${path}`, {
            ...options,
            headers: {
                ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
                'Accept-Language': i18n.language,
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...options.headers,
            },
        })
    } catch (error) {
        if (error instanceof TypeError) {
            throw new Error(`${i18n.t('Cannot reach the API. Check the backend connection, then try again.')} (${API_URL})`, { cause: error })
        }
        throw error
    }
    if (!response.ok) {
        const data = await response.json().catch(() => ({ detail: 'Request failed' }))
        const detail = typeof data.detail === 'string' ? data.detail : 'Request failed'
        throw new ApiError(i18n.t(detail), response.status)
    }
    return response.json() as Promise<T>
}
