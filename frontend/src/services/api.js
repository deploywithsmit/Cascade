import axios from 'axios'

export const API_CONFIG = {
  useMockFallback:
    (localStorage.getItem('cascade_mode') ??
      (import.meta.env.VITE_USE_MOCK === 'true' ? 'simulated' : 'fastapi')) === 'simulated',
  baseURL:
    localStorage.getItem('cascade_endpoint') ||
    import.meta.env.VITE_API_BASE_URL ||
    window.location.origin,
}

export const apiClient = axios.create({ baseURL: API_CONFIG.baseURL, timeout: 15000 })
apiClient.interceptors.request.use((request) => {
  const token = sessionStorage.getItem('cascade_live_token')
  if (token) request.headers.Authorization = 'Bearer ' + token
  return request
})
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401 && sessionStorage.getItem('cascade_live_token')) {
      sessionStorage.removeItem('cascade_live_token')
      window.location.replace('/gov/access')
    }
    const detail = error.response?.data?.detail
    const message = typeof detail === 'string' ? detail : detail?.error || detail?.[0]?.msg
    error.message =
      message ||
      (error.response
        ? 'Service request failed.'
        : 'Unable to reach Cascade. Check your connection and endpoint.')
    return Promise.reject(error)
  },
)

export async function pages(path) {
  const rows = []
  const limit = 200
  for (;;) {
    const page = await apiClient.get(path, { params: { limit, offset: rows.length } })
    rows.push(...page)
    if (page.length < limit) return rows
  }
}

export async function submitReport(payload) {
  let device = localStorage.getItem('cascade_device')
  if (!device) {
    device = crypto.randomUUID()
    localStorage.setItem('cascade_device', device)
  }
  const fields = {
    device_id: device,
    area: payload.location,
    latitude: payload.pin?.lat,
    longitude: payload.pin?.lng,
    category: payload.category,
    description: payload.description,
    phone: payload.phone || undefined,
    otp_code: payload.otpCode || undefined,
  }
  let data
  try {
    if (payload.photoFile) {
      const form = new FormData()
      for (const [key, value] of Object.entries(fields)) if (value != null) form.append(key, value)
      form.append('photo', payload.photoFile)
      data = await apiClient.post('/civic/complaints/with-photo', form)
    } else {
      data = await apiClient.post('/civic/complaints', fields)
    }
  } catch (error) {
    if (error.response?.status !== 429) throw error
    return {
      outcome: 'RATE_LIMITED',
      message: error.message,
      retryAfterMinutes: Math.ceil(Number(error.response.headers['retry-after'] || 3600) / 60),
    }
  }
  const { complaint, cluster, is_duplicate_cluster } = data
  return {
    outcome: is_duplicate_cluster ? 'DUPLICATE_CLUSTER' : 'NEW_COMPLAINT',
    complaintId: 'CMP-' + complaint.id,
    clusterId: 'CLU-' + cluster.id,
    cluster: {
      id: 'CLU-' + cluster.id,
      location: cluster.area,
      category: cluster.category,
      reportCount: cluster.report_count,
      summary: complaint.description,
    },
    payload: {
      location: payload.location,
      category: complaint.category,
      phoneVerified: complaint.verified,
    },
  }
}
