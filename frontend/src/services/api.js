import axios from 'axios'

// FastAPI + Gemini Backend Integration Client
// Defaults to simulated local demonstration mode when VITE_API_BASE_URL is not configured.
export const API_CONFIG = {
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  useMockFallback: import.meta.env.VITE_USE_MOCK !== 'false',
}

export const apiClient = axios.create({
  baseURL: API_CONFIG.baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('cascade_gov_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})
