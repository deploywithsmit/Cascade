import { roles as names, agentName } from '@/utils/agentNames'
import { API_CONFIG } from './api'
import { formatDateTime } from '@/utils/formatters'

const readable = (s) => s.replaceAll('_', ' ')
const utc = (s) => (s ? s.replace(' ', 'T') + 'Z' : null)
const dateLabel = (s) => formatDateTime(utc(s))
const edgeId = (from, to) => from + ':' + to
const risk = (value) =>
  value >= 60 ? 'Critical Impact' : value >= 30 ? 'Predicted Risk' : 'Normal Dependency'

export function mapComplaint(c) {
  return {
    id: 'CMP-' + c.id,
    number: c.id,
    location: c.area,
    pin: c.pin,
    category: c.category,
    description: c.description,
    submittedAt: utc(c.created_at),
    status: c.status,
    clusterId: c.cluster_id ? 'CLU-' + c.cluster_id : null,
    phoneVerified: c.verified,
    photoUrl: c.photo_url?.startsWith('/complaints/photos/')
      ? API_CONFIG.baseURL + '/civic' + c.photo_url
      : null,
    triageNote: c.cluster_id
      ? 'Linked to CLU-' + c.cluster_id + ' by location, category and reporting time.'
      : 'Awaiting review.',
  }
}

function recommendation(task) {
  const plan = task.result
  const projection = task.projection
  const before = projection?.baseline
  const after = projection?.scheduled
  const saved = projection ? before.estimated_damage_rs - after.estimated_damage_rs : null
  const steps = Object.fromEntries(
    plan.combined_plan.map((step) => [
      step.agent,
      readable(step.action) + ' · ' + readable(step.window),
    ]),
  )
  const comparison = plan.impact
  return {
    id: task.id,
    shortId: task.id.slice(0, 8),
    clusterId: task.cluster_id ? 'CLU-' + task.cluster_id : null,
    title: plan.area,
    projection,
    steps,
    status:
      task.decision === 'approve'
        ? 'Approved Action'
        : task.decision === 'reject'
          ? 'Rejected'
          : 'AI Proposed',
    decisionNote: task.note,
    mailStatus: task.mail_status,
    emailDepartments: task.email_departments,
    riskLevel: plan.cascade_risk ? 'Predicted Risk' : 'Normal Dependency',
    recommendedAction: plan.combined_plan.map((s) => agentName(s.agent) + ': ' + steps[s.agent]).join(' · '),
    reason: plan.explanation,
    affectedServices: plan.combined_plan.map(s => names[s.agent]),
    predictedImpact: {
      trafficDelayChange: steps.traffic,
      civicSlaImpact: steps['civic-complaints'],
      waterRestoration: steps.water,
    },
    alternativeTimeSlots: projection
      ? [before, after].map((s, i) => ({
          id: i,
          label: (i ? 'Scheduled' : 'Baseline') + ' · ' + readable(s.action) + ' at ' + s.time + ' IST',
          commuterDelay: s.total_severity + ' severity points',
          estimatedDisruptionCost: s.estimated_damage_rs,
          risk: risk(s.effects[0]?.severity || 0),
          recommended: Boolean(i),
        }))
      : [],
    costComparison: {
      uncoordinatedCost: before?.estimated_damage_rs,
      recommendedCost: after?.estimated_damage_rs,
      netSimulatedSavings: saved === null ? null : saved,
    },
    whyExplanation: [
      'Combined harm score: ' +
        comparison.proposed.harm_score +
        ' → ' +
        comparison.recommended.harm_score +
        ' across ' +
        comparison.schedules_checked +
        ' schedules.',
      ...plan.risk_reasons,
      ...comparison.recommended.conflicts.map((c) => 'Remaining conflict: ' + c),
      ...Object.values(plan.proposals).map((p) => p.reason),
      projection
        ? 'Rupee estimates cover only ' +
          readable(projection.action) +
          '. Off-peak uses the lowest modeled hourly severity.'
        : 'These actions have no monetary impact model.',
    ],
    linkedEdgeIds: [],
  }
}

// Separate columns along the causal chain. Feedback paths are still inspectable.
const columns = [
  ['pipe_repair', 'water_leak', 'reroute'],
  ['water_shutdown', 'waterlogging', 'road_closure'],
  ['noise_complaints', 'low_pressure', 'traffic_congestion'],
  ['civic_complaints', 'bus_delays', 'access_delay', 'emergency_delay'],
  ['field_visit', 'complaint_backlog', 'response_delay', 'repair_delay'],
  ['repeat_reports', 'supply_delay'],
]

function graphView(graph, rec, clusters, preview) {
  const projection = rec?.projection
  const simulation =
    preview || (rec?.status === 'Approved Action' ? projection?.scheduled : projection?.baseline)
  const effects = simulation?.effects || []
  const byNode = new Map(effects.map((e) => [e.node, e]))
  const edges = graph.edges.map((edge) => {
    const { source, target } = edge
    const effect = byNode.get(target)
    const severity = effect?.path.at(-2) === source ? risk(effect.severity) : 'Normal Dependency'
    return {
      ...edge,
      id: edgeId(source, target),
      relationship: readable(source) + ' → ' + readable(target),
      description: edge.description + ' Weight: ' + edge.weight,
      severity,
      mitigatedSeverity: severity,
      label: severity === 'Normal Dependency' ? undefined : String(effect.severity),
    }
  })
  const nodes = graph.nodes.map(({ id, domain }, i) => {
    const col = columns.findIndex((c) => c.includes(id))
    const effect = byNode.get(id)
    const category = names[domain]
    const issues = clusters.filter(
      (c) => c.category === category && (!simulation || c.location === simulation.area),
    )
    return {
      id,
      type: 'cascadeNode',
      position: {
        x: (col < 0 ? columns.length : col) * 330,
        y: (col < 0 ? i : columns[col].indexOf(id)) * 215,
      },
      data: {
        title: readable(id),
        subtitle: category + (effect ? ' · ' + effect.severity + ' points' : ''),
        severity: risk(effect?.severity || 0),
        nodeKind: id === simulation?.action ? 'Main Service' : category,
        activeIssues: issues.reduce((n, c) => n + c.reportCount, 0),
        clusterRef: issues[0]?.id,
        corridor: simulation?.area || rec?.title || 'All areas',
        description:
          effect?.explanation ||
          graph.edges
            .filter((e) => e.source === id)
            .map((e) => e.description)
            .join(' '),
      },
    }
  })
  return { nodes, edges }
}

export function dashboard({ reports, groups, tasks, graph, activity, water }, selected, preview) {
  const complaints = reports.map(mapComplaint)
  const recommendations = tasks.filter((t) => t.result).map((t) => recommendation(t))
  for (const rec of recommendations) {
    if (rec.steps.water && groups.some(g => 'CLU-' + g.id === rec.clusterId && g.category.toLowerCase() === 'traffic')) {
      rec.scopeWarning = 'This earlier traffic plan includes water work. Generate a new plan from the traffic complaint before approving.'
    }
  }
  const active = recommendations.find((r) => r.id === selected) || recommendations[0]
  const pending = recommendations.filter(
    (r) => r.status === 'AI Proposed' && r.riskLevel === 'Predicted Risk',
  )
  const clusters = groups.map((c) => {
    const id = 'CLU-' + c.id
    const members = complaints.filter((r) => r.clusterId === id)
    return {
      id,
      number: c.id,
      location: c.area,
      category: c.category,
      reportCount: c.report_count,
      firstReportedAt: utc(c.first_seen),
      lastReportedAt: utc(c.last_seen),
      summary: members[0]?.description || c.category,
      pin: members[0]?.pin,
      riskStatus:
        members.length && members.every((r) => r.status === 'Resolved')
          ? 'Resolved'
          : pending.some((r) => r.clusterId === id)
            ? 'Predicted Risk'
            : 'Normal Dependency',
    }
  })
  const agentTimeline = tasks.flatMap((t) => {
    const entries = [
      {
        id: t.id,
        time: dateLabel(t.finished_at || t.started_at),
        agent: t.snapshot?.area || 'Planner',
        event: t.error || t.result?.explanation || 'Planning in progress',
        severity: t.error || t.result?.cascade_risk ? 'Predicted Risk' : 'Normal Dependency',
      },
    ]
    if (t.decision)
      entries.unshift({
        id: t.id + '-review',
        time: dateLabel(t.decided_at),
        agent: 'Official',
        severity: t.decision === 'approve' ? 'Approved Action' : 'Rejected',
        event: t.decision === 'approve' ? 'Plan approved' : 'Plan rejected',
      })
    return entries
  })
  const agents = Object.entries(names).map(([key, name]) => {
    const rows = activity.events
      .filter((r) => r.agent === key)
      .sort((a, b) => b.last_at.localeCompare(a.last_at))
    const last = rows[0]
    const activityLog = rows.slice(0, 8).map((r) => ({
      time: dateLabel(r.last_at),
      message: r.name + ' · ' + r.task_id.slice(0, 8),
    }))
    for (const f of activity.fallbacks.filter((f) => f.agent === key))
      activityLog.unshift({
        time: dateLabel(f.created_at),
        message: f.status + (f.to_model===f.from_model?' retry ':' fallback to ') + f.to_model.replace(/^gemini-/i, ''),
      })
    const task = tasks.find((t) => t.id === last?.task_id || t.last_agent === key)
    const latestWater = water?.runs?.[0]
    const stage = latestWater?.messages.findLast(m => m.source_agent === key)
    const recent = stage && (!last || latestWater.task_id===last.task_id || stage.created_at.slice(0,19).replace('T',' ')>=last.last_at)
    const failure = recent ? stage.status==='failed' && latestWater.error : task?.last_agent === key && task?.error
    const role =
      key === 'coordinator'
        ? 'Compare schedules and explain trade-offs'
        : 'Review ' + name.toLowerCase() + ' conditions and propose action'
    const running = (recent && stage.status==="running") || tasks.find(t => t.status === 'running' && t.last_agent === key)
    return {
      id: (key === 'civic-complaints' ? 'civic' : key) + '-agent',
      name: agentName(key),
      role,
      responsibilities: [role],
      status: running ? 'Running' : failure ? 'Requires Attention' : last ? 'Completed' : 'Waiting',
      lastActivity: dateLabel(last?.last_at),
      currentTask: running
        ? 'Planning in progress'
        : failure ||
          (recent && stage.result.reason) || task?.result?.proposals[key]?.reason ||
          task?.result?.explanation ||
          (last ? 'Service proposal recorded' : 'Waiting for a planning request'),
      model: last?.requested_model || '—',
      activityLog,
      executionInfo: { tool: last?.name, confidence: failure ? 'Check' : last ? 'Recorded' : '—',
        tasksToday: new Set(rows.map((r) => r.task_id)).size,
      },
    }
  })
  return {
    complaints,
    clusters,
    recommendations,
    agents,
    agentTimeline,
    openComplaintsCount: complaints.filter((c) => c.status !== 'Resolved').length,
    activeCascadesCount: pending.length,
    dependencyGraph: graphView(graph, active, clusters, preview),
  }
}
