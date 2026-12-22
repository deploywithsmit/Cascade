import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { CascadeContext } from './useCascade'
import { API_CONFIG, apiClient, pages } from '@/services/api'
import { dashboard } from '@/services/dashboard'

const empty = {
  reports: [],
  groups: [],
  tasks: [],
  graph: { nodes: [], edges: [] },
  activity: { events: [],
    fallbacks: [],
  },
}

export function LiveProvider({ children }) {
  const { pathname } = useLocation()
  const [isGovAuthenticated, setAuth] = useState(() =>
    Boolean(sessionStorage.getItem('cascade_live_token')),
  )
  const [lastSubmissionResult, setLastSubmissionResult] = useState(null)
  const [globalSearchQuery, setGlobalSearchQuery] = useState('')
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false)
  const [activeRecommendationId, setActiveRecommendationId] = useState(null)
  const [preview, setPreview] = useState(null)
  const [data, setData] = useState(empty)
  const [loadError, setError] = useState('')
  const [read, setRead] = useState([])
  const [syncing, setSyncing] = useState(false)
  const [sessionSubmissionCount, setCount] = useState(0)
  const generation = useRef(0)
  const cancelRefresh = useCallback(() => {
    generation.current++
  }, [])
  const gov = pathname.startsWith('/gov/') && isGovAuthenticated

  const loginGov = (token) => {
    sessionStorage.setItem('cascade_live_token', token)
    setAuth(true)
  }
  const logoutGov = () => {
    sessionStorage.removeItem('cascade_live_token')
    setAuth(false)
    setData(empty)
    setAiDrawerOpen(false)
  }

  const refresh = useCallback(async () => {
    if (!gov) return
    const version = ++generation.current
    setSyncing(true)
    const sources = {
      reports: pages('/civic/complaints'),
      groups: pages('/civic/clusters'),
      tasks: pages('/api/tasks'),
      water:apiClient.get('/api/water?limit=1'),
      activity: apiClient.get('/api/activity'),
      graph: apiClient.get('/api/graph'),
      health: apiClient.get('/api/health'),
    }
    const results = await Promise.allSettled(Object.values(sources))
    if (version !== generation.current) return
    const updates = {},
      errors = []
    Object.keys(sources).forEach((key, i) => {
      if (results[i].status === 'fulfilled') updates[key] = results[i].value
      else errors.push(key + ': ' + results[i].reason.message)
    })
    setData((old) => ({ ...old, ...updates }))
    setError(errors.join(' · '))
    setSyncing(false)
  }, [gov])

  useEffect(() => {
    if (!gov) return
    const start = setTimeout(refresh, 0)
    const interval = setInterval(() => {
      if (!document.hidden) refresh()
    }, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(start)
      cancelRefresh()
      clearInterval(interval)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh, gov, pathname, cancelRefresh])

  const view = useMemo(
    () => dashboard(data, activeRecommendationId, preview),
    [data, activeRecommendationId, preview],
  )
  const notifications = view.agentTimeline.slice(0, 8).map((e) => ({
    id: e.id,
    time: e.time,
    title: e.agent,
    description: e.event,
    read: read.includes(e.id),
    type: 'recommendation',
    route: '/gov/dependencies',
  }))
  async function decide(id, decision, note) {
    try {
      const updated = await apiClient.post('/api/tasks/' + id + '/decision', { decision, note })
      setData((old) => ({ ...old, tasks: old.tasks.map((t) => (t.id === id ? updated : t)) }))
      setPreview(null)
    } catch (error) {
      if (error.response?.status === 401) logoutGov()
      if (error.response?.status === 409) await refresh()
      throw error
    }
  }
  async function generatePlan(request) {
    try {
      const result = await apiClient.post('/api/plan', request, { timeout: 1200000 })
      const task = await apiClient.get('/api/tasks/' + result.task_id)
      setData((old) => ({ ...old, tasks: [task, ...old.tasks.filter((t) => t.id !== task.id)] }))
      setActiveRecommendationId(task.id)
      setPreview(null)
      setAiDrawerOpen(true)
    } finally {
      refresh()
    }
  }
  async function updateComplaintStatus(id, status) {
    const n = Number(id.slice(4))
    await apiClient.patch('/civic/complaints/' + n + '/status', { status })
    setData((old) => ({ ...old, reports: old.reports.map((c) => (c.id === n ? { ...c, status } : c)) }))
  }
  const value = {
    ...view,
    waterRun:data.water?.runs?.[0],
    isGovAuthenticated,
    loginGov,
    logoutGov,
    loadError,
    syncing,
    backendMode: 'fastapi',
    apiEndpoint: API_CONFIG.baseURL,
    geminiConfigured: data.health?.gemini_configured,
    lastSubmissionResult,
    sessionSubmissionCount,
    rateLimitThreshold: 5,
    registerSubmittedComplaint(result) {
      setLastSubmissionResult(result)
      if (result.complaintId) {
        localStorage.setItem('last_report', result.complaintId)
        localStorage.setItem('last_cluster', result.clusterId)
      }
      if (result.outcome !== 'RATE_LIMITED') setCount((n) => n + 1)
    },
    aiDrawerOpen,
    setAiDrawerOpen,
    globalSearchQuery,
    setGlobalSearchQuery,
    activeRecommendationId,
    setActiveRecommendationId(id) {
      setPreview(null)
      setActiveRecommendationId(id)
    },
    notifications,
    markAllNotificationsRead: () => setRead(notifications.map((n) => n.id)),
    handleRecommendationDecision: decide,
    generatePlan,
    runAgentDiagnostic: refresh,
    updateComplaintStatus,
    previewMitigated: Boolean(preview),
    setPreview,
  }
  return <CascadeContext.Provider value={value}>{children}</CascadeContext.Provider>
}
