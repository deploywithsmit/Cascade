import { useEffect, useMemo, useState } from 'react'
import { API_CONFIG } from '@/services/api'
import { LiveProvider } from './LiveProvider'
import { CascadeContext } from '@/context/useCascade'
import {
  DEPENDENCY_GRAPH_DATA,
  INITIAL_AGENTS,
  INITIAL_AGENT_TIMELINE,
  INITIAL_CLUSTERS,
  INITIAL_COMPLAINTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_RECOMMENDATIONS,
} from '@/data/mockData'

const STORAGE_KEY = 'cascade_demo_state_v1'

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function CascadeProvider({ children }) {
  return API_CONFIG.useMockFallback ? <DemoProvider>{children}</DemoProvider> : <LiveProvider>{children}</LiveProvider>
}

function DemoProvider({ children }) {
  const initialSaved = useMemo(() => loadPersistedState(), [])

  const [isGovAuthenticated, setIsGovAuthenticated] = useState(
    () => sessionStorage.getItem('cascade_gov_auth') === 'true'
  )
  const [complaints, setComplaints] = useState(
    () => initialSaved?.complaints || INITIAL_COMPLAINTS
  )
  const [clusters, setClusters] = useState(
    () => initialSaved?.clusters || INITIAL_CLUSTERS
  )
  const [recommendations, setRecommendations] = useState(
    () => initialSaved?.recommendations || INITIAL_RECOMMENDATIONS
  )
  const [agents, setAgents] = useState(
    () => initialSaved?.agents || INITIAL_AGENTS
  )
  const [agentTimeline, setAgentTimeline] = useState(
    () => initialSaved?.agentTimeline || INITIAL_AGENT_TIMELINE
  )
  const [notifications, setNotifications] = useState(
    () => initialSaved?.notifications || INITIAL_NOTIFICATIONS
  )

  // Public submission session state (supports rate-limit simulation + last submission result)
  const [sessionSubmissionCount, setSessionSubmissionCount] = useState(
    () => initialSaved?.sessionSubmissionCount ?? 0
  )
  const [rateLimitThreshold, setRateLimitThreshold] = useState(
    () => initialSaved?.rateLimitThreshold ?? 3
  )
  const [lastSubmissionResult, setLastSubmissionResult] = useState(
    () => initialSaved?.lastSubmissionResult || null
  )

  useEffect(() => {
    try {
      const serializableComplaints = complaints.map((c) => ({
        ...c,
        photoUrl: c.photoUrl?.startsWith('blob:') ? null : c.photoUrl,
      }))
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          complaints: serializableComplaints,
          clusters,
          recommendations,
          agents,
          agentTimeline,
          notifications,
          sessionSubmissionCount,
          rateLimitThreshold,
          lastSubmissionResult,
        })
      )
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [
    complaints,
    clusters,
    recommendations,
    agents,
    agentTimeline,
    notifications,
    sessionSubmissionCount,
    rateLimitThreshold,
    lastSubmissionResult,
  ])

  // AI Drawer UI state
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false)
  const [activeRecommendationId, setActiveRecommendationId] = useState(INITIAL_RECOMMENDATIONS[0].id)
  const [previewMitigated, setPreviewMitigated] = useState(false)

  // Settings / Backend readiness flags
  const [backendMode, setBackendMode] = useState('simulated') // 'simulated' | 'fastapi'
  const [apiEndpoint, setApiEndpoint] = useState(API_CONFIG.baseURL)
  const [globalSearchQuery, setGlobalSearchQuery] = useState('')

  const loginGov = () => {
    sessionStorage.setItem('cascade_gov_auth', 'true')
    sessionStorage.setItem('cascade_gov_token', 'demo-gov-session-token')
    setIsGovAuthenticated(true)
  }

  const logoutGov = () => {
    sessionStorage.removeItem('cascade_gov_auth')
    sessionStorage.removeItem('cascade_gov_token')
    setIsGovAuthenticated(false)
  }

  const registerSubmittedComplaint = (result) => {
    if (!result || result.outcome === 'RATE_LIMITED') {
      setLastSubmissionResult(result)
      return
    }

    const nowIso = new Date().toISOString()
    const { payload, complaintId } = result

    if (result.outcome === 'DUPLICATE_CLUSTER') {
      const targetClusterId = result.cluster.id
      const newComplaint = {
        id: complaintId,
        location: payload.location,
        category: payload.category,
        description: payload.description,
        submittedAt: nowIso,
        status: 'Clustered',
        clusterId: targetClusterId,
        phoneVerified: Boolean(payload.phoneVerified),
        photoUrl: payload.photoPreviewUrl || null,
        triageNote: `Civic Agentic AI linked this report to existing cluster ${targetClusterId}.`,
      }
      setComplaints((prev) => [newComplaint, ...prev])
      setClusters((prev) =>
        prev.map((c) =>
          c.id === targetClusterId
            ? {
                ...c,
                reportCount: c.reportCount + 1,
                lastReportedAt: nowIso,
                sampleComplaintIds: [complaintId, ...(c.sampleComplaintIds || [])],
              }
            : c
        )
      )
      setNotifications((prev) => [
        {
          id: `NOTIF-${Date.now()}`,
          title: `Cluster ${targetClusterId} Updated`,
          description: `New citizen report joined ${result.cluster.location} (${result.cluster.reportCount} reports).`,
          time: 'Just now',
          type: 'info',
          read: false,
          route: '/gov/complaints?tab=clusters',
        },
        ...prev,
      ])
    } else if (result.outcome === 'NEW_COMPLAINT') {
      const newComplaint = {
        id: complaintId,
        location: payload.location,
        category: payload.category,
        description: payload.description,
        submittedAt: nowIso,
        status: 'Open',
        clusterId: result.clusterId,
        phoneVerified: Boolean(payload.phoneVerified),
        photoUrl: payload.photoPreviewUrl || null,
        triageNote: 'Logged via Public Citizen Portal; queued for Civic Agentic AI dependency scan.',
      }
      const newCluster = {
        id: result.clusterId,
        location: payload.location,
        category: payload.category,
        summary: payload.description.slice(0, 72),
        reportCount: 1,
        firstReportedAt: nowIso,
        lastReportedAt: nowIso,
        riskStatus: 'Normal Dependency',
        linkedServices: [payload.category],
        keywords: [],
        sampleComplaintIds: [complaintId],
      }
      setComplaints((prev) => [newComplaint, ...prev])
      setClusters((prev) => [newCluster, ...prev])
      setNotifications((prev) => [
        {
          id: `NOTIF-${Date.now()}`,
          title: `New Complaint Logged (${complaintId})`,
          description: `${payload.category} report at ${payload.location}.`,
          time: 'Just now',
          type: 'info',
          read: false,
          route: '/gov/complaints',
        },
        ...prev,
      ])
    }

    setSessionSubmissionCount((c) => c + 1)
    setLastSubmissionResult(result)
  }

  const updateComplaintStatus = (complaintId, newStatus) => {
    setComplaints((prev) =>
      prev.map((c) => (c.id === complaintId ? { ...c, status: newStatus } : c))
    )
  }

  const handleRecommendationDecision = (recId, decision, note = '') => {
    const newStatus = decision === 'approve' ? 'Approved Action' : 'Rejected'
    setRecommendations((prev) =>
      prev.map((rec) =>
        rec.id === recId ? { ...rec, status: newStatus, decisionNote: note } : rec
      )
    )

    const targetRec = recommendations.find((r) => r.id === recId)
    if (decision === 'approve' && targetRec) {
      setAgents((prev) =>
        prev.map((ag) =>
          ag.id === 'coordinator-agent'
            ? {
                ...ag,
                status: 'Completed',
                currentTask: `Approved action dispatched: ${targetRec.recommendedAction}`,
                lastActivity: 'Just now',
                activityLog: [
                  {
                    time: 'Just now',
                    message: `Official approved ${targetRec.id}. Coordinated schedule dispatched to Water, Traffic & Civic teams.`,
                  },
                  ...ag.activityLog,
                ],
              }
            : ag.id === 'traffic-agent'
              ? {
                  ...ag,
                  status: 'Completed',
                  currentTask: 'Mitigation window confirmed; daytime peak gridlock averted.',
                  lastActivity: 'Just now',
                }
              : ag
        )
      )
      setAgentTimeline((prev) => [
        {
          id: `tl-${Date.now()}`,
          time: 'Just now',
          agent: 'Coordinator Agentic AI',
          event: `Official APPROVED plan ${targetRec.id}: "${targetRec.recommendedAction}"`,
          severity: 'Normal Dependency',
        },
        ...prev,
      ])
      setNotifications((prev) => [
        {
          id: `NOTIF-${Date.now()}`,
          title: `Approved Action: ${targetRec.title}`,
          description: 'Cascade risk mitigated in live dependency graph.',
          time: 'Just now',
          type: 'recommendation',
          read: false,
          route: '/gov/dependencies',
        },
        ...prev,
      ])
    } else if (decision === 'reject' && targetRec) {
      setAgentTimeline((prev) => [
        {
          id: `tl-${Date.now()}`,
          time: 'Just now',
          agent: 'Coordinator Agentic AI',
          event: `Official REJECTED plan ${targetRec.id}. Re-evaluating alternate schedules.`,
          severity: 'Predicted Risk',
        },
        ...prev,
      ])
    }
  }

  const runAgentDiagnostic = (agentId) => {
    setAgents((prev) =>
      prev.map((ag) => (ag.id === agentId ? { ...ag, status: 'Running', lastActivity: 'Running now' } : ag))
    )
    setTimeout(() => {
      setAgents((prev) =>
        prev.map((ag) =>
          ag.id === agentId
            ? {
                ...ag,
                status: 'Completed',
                lastActivity: 'Just now',
                executionInfo: {
                  ...ag.executionInfo,
                  tasksToday: ag.executionInfo.tasksToday + 1,
                },
                activityLog: [
                  {
                    time: 'Just now',
                    message: 'Manual telemetry sync completed cleanly; dependency signals updated.',
                  },
                  ...ag.activityLog,
                ],
              }
            : ag
        )
      )
    }, 900)
  }

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY)
    setComplaints(INITIAL_COMPLAINTS)
    setClusters(INITIAL_CLUSTERS)
    setRecommendations(INITIAL_RECOMMENDATIONS)
    setAgents(INITIAL_AGENTS)
    setAgentTimeline(INITIAL_AGENT_TIMELINE)
    setNotifications(INITIAL_NOTIFICATIONS)
    setSessionSubmissionCount(0)
    setLastSubmissionResult(null)
    setPreviewMitigated(false)
  }

  const activeCascadesCount = useMemo(() => {
    const approvedIds = new Set(
      recommendations.filter((r) => r.status === 'Approved Action').flatMap((r) => r.linkedEdgeIds)
    )
    return DEPENDENCY_GRAPH_DATA.edges.filter(
      (e) =>
        (e.severity === 'Critical Impact' || e.severity === 'Predicted Risk') &&
        !approvedIds.has(e.id)
    ).length
  }, [recommendations])

  const openComplaintsCount = useMemo(
    () => complaints.filter((c) => c.status !== 'Resolved').length,
    [complaints]
  )

  const value = {
    isGovAuthenticated,
    loginGov,
    logoutGov,
    complaints,
    clusters,
    recommendations,
    agents,
    agentTimeline,
    notifications,
    dependencyGraph: DEPENDENCY_GRAPH_DATA,
    sessionSubmissionCount,
    setSessionSubmissionCount,
    rateLimitThreshold,
    setRateLimitThreshold,
    lastSubmissionResult,
    setLastSubmissionResult,
    registerSubmittedComplaint,
    updateComplaintStatus,
    handleRecommendationDecision,
    runAgentDiagnostic,
    markAllNotificationsRead,
    resetDemoData,
    aiDrawerOpen,
    setAiDrawerOpen,
    activeRecommendationId,
    setActiveRecommendationId,
    previewMitigated,
    setPreviewMitigated,
    backendMode,
    setBackendMode,
    apiEndpoint,
    setApiEndpoint,
    globalSearchQuery,
    setGlobalSearchQuery,
    activeCascadesCount,
    openComplaintsCount,
  }

  return <CascadeContext.Provider value={value}>{children}</CascadeContext.Provider>
}
