// Centralized simulated demo dataset for CASCADE — Agentic Urban Dependency Engine.
// NOTE: All operational metrics, AI telemetry, and INR monetary figures below are
// simulated demonstration data for frontend evaluation and are NOT live city feeds.

export const DEMO_PASSCODE = 'CASCADE-GOV-2026'
export const DEMO_OTP_CODE = '482910'

export const SERVICE_CATEGORIES = [
  {
    id: 'Traffic',
    name: 'Traffic Management',
    shortLabel: 'Traffic',
    description:
      'Monitors arterial corridors, signal timing, lane closures, and emergency vehicle clearance to prevent citywide congestion cascades.',
    examples: ['Signal outage', 'Lane blockage', 'Peak-hour bottleneck', 'Diversion hazard'],
    activeCorridors: 18,
    responseTarget: '25 mins',
  },
  {
    id: 'Water',
    name: 'Water Management',
    shortLabel: 'Water',
    description:
      'Tracks main pipeline ruptures, pressure drops, valve repairs, and stormwater waterlogging that frequently require street excavation.',
    examples: ['Main line leakage', 'Waterlogging', 'Low pressure zone', 'Valve chamber damage'],
    activeCorridors: 12,
    responseTarget: '40 mins',
  },
  {
    id: 'Civic',
    name: 'Civic Complaints',
    shortLabel: 'Civic Complaints',
    description:
      'Aggregates citizen reports on sanitation, streetlights, potholes, and blocked drains while protecting service SLAs from traffic delays.',
    examples: ['Blocked storm drain', 'Road cave-in', 'Garbage clearance delay', 'Streetlight outage'],
    activeCorridors: 24,
    responseTarget: '2 hrs',
  },
]

export const INITIAL_COMPLAINTS = [
  {
    id: 'CMP-2026-4812',
    location: 'MG Road Junction, Sector 14',
    category: 'Water',
    description:
      'Continuous pressurized water leakage near underground 400mm distribution valve causing pooling on the eastbound lane.',
    submittedAt: '2026-12-21T08:40:00+05:30',
    status: 'Cascade Flagged',
    clusterId: 'CLU-WTR-104',
    phoneVerified: true,
    photoUrl: null,
    triageNote: 'Matched to active cluster CLU-WTR-104. Excavation requires 2-lane closure on MG Road.',
  },
  {
    id: 'CMP-2026-4811',
    location: 'Ring Road Underpass, Ward 9',
    category: 'Water',
    description:
      'Stormwater backflow and ankle-deep waterlogging at underpass exit slowing down morning bus transit.',
    submittedAt: '2026-12-21T07:55:00+05:30',
    status: 'Cascade Flagged',
    clusterId: 'CLU-WTR-118',
    phoneVerified: true,
    photoUrl: null,
    triageNote: 'Waterlogging edge linked to Traffic Disruption node across Ring Road corridor.',
  },
  {
    id: 'CMP-2026-4809',
    location: 'Station Circle Eastbound, Ward 4',
    category: 'Traffic',
    description:
      'Traffic signal controller stuck on red for 4-minute intervals causing spillover toward Civil Hospital road.',
    submittedAt: '2026-12-21T07:10:00+05:30',
    status: 'Under Review',
    clusterId: 'CLU-TRF-209',
    phoneVerified: false,
    photoUrl: null,
    triageNote: 'Traffic Agentic AI flagged emergency corridor impact if MG Road diversion runs concurrently.',
  },
  {
    id: 'CMP-2026-4804',
    location: 'Nehru Market Lane 3, Sector 14',
    category: 'Civic',
    description:
      'Solid waste compactor vehicle unable to enter market lane due to overflow diversion from MG Road repair prep.',
    submittedAt: '2026-12-20T18:20:00+05:30',
    status: 'Clustered',
    clusterId: 'CLU-CVC-312',
    phoneVerified: true,
    photoUrl: null,
    triageNote: 'Civic SLA delay risk identified as downstream effect of Sector 14 traffic congestion.',
  },
  {
    id: 'CMP-2026-4798',
    location: 'MG Road Junction, Sector 14',
    category: 'Water',
    description:
      'Water supply pressure dropped sharply across Block B apartments while water is bubbling through asphalt seam.',
    submittedAt: '2026-12-20T15:05:00+05:30',
    status: 'Clustered',
    clusterId: 'CLU-WTR-104',
    phoneVerified: false,
    photoUrl: null,
    triageNote: 'Grouped with CLU-WTR-104 by Civic Agentic AI semantic deduplication.',
  },
  {
    id: 'CMP-2026-4785',
    location: 'Civil Lines Flyover Ramp, Ward 2',
    category: 'Traffic',
    description:
      'Loose barricade from overnight maintenance blocking left merge lane near bus shelter.',
    submittedAt: '2026-12-19T11:30:00+05:30',
    status: 'Resolved',
    clusterId: 'CLU-TRF-204',
    phoneVerified: true,
    photoUrl: null,
    triageNote: 'Cleared by Traffic Rapid Response unit within 32 minutes.',
  },
  {
    id: 'CMP-2026-4762',
    location: 'Lakshmibai Nagar Cross, Ward 11',
    category: 'Civic',
    description:
      'Three consecutive LED streetlights unlit along pedestrian school corridor after cable trench work.',
    submittedAt: '2026-12-16T19:45:00+05:30',
    status: 'Under Review',
    clusterId: 'CLU-CVC-305',
    phoneVerified: false,
    photoUrl: null,
    triageNote: 'Scheduled for evening electrical crew dispatch.',
  },
  {
    id: 'CMP-2026-4731',
    location: 'Old Bus Stand Feeder Road, Ward 6',
    category: 'Civic',
    description:
      'Sunken manhole cover creating sudden braking hazard for two-wheelers during evening commute.',
    submittedAt: '2026-12-11T17:15:00+05:30',
    status: 'Resolved',
    clusterId: 'CLU-CVC-298',
    phoneVerified: true,
    photoUrl: null,
    triageNote: 'Raised and resealed with coordinated 20-minute lane cone protection.',
  },
]

export const INITIAL_CLUSTERS = [
  {
    id: 'CLU-WTR-104',
    location: 'MG Road Junction, Sector 14',
    category: 'Water',
    summary: '400mm main pipeline leakage & Sector 14 pressure drop',
    reportCount: 14,
    firstReportedAt: '2026-12-19T09:15:00+05:30',
    lastReportedAt: '2026-12-21T08:40:00+05:30',
    riskStatus: 'Critical Impact',
    linkedServices: ['Water', 'Traffic', 'Civic'],
    keywords: ['mg road', 'sector 14', 'water', 'leak', 'pipe', 'pressure'],
    sampleComplaintIds: ['CMP-2026-4812', 'CMP-2026-4798'],
  },
  {
    id: 'CLU-WTR-118',
    location: 'Ring Road Underpass, Ward 9',
    category: 'Water',
    summary: 'Stormwater backflow & underpass waterlogging',
    reportCount: 9,
    firstReportedAt: '2026-12-20T06:40:00+05:30',
    lastReportedAt: '2026-12-21T07:55:00+05:30',
    riskStatus: 'Predicted Risk',
    linkedServices: ['Water', 'Traffic'],
    keywords: ['ring road', 'underpass', 'waterlog', 'drain', 'flood'],
    sampleComplaintIds: ['CMP-2026-4811'],
  },
  {
    id: 'CLU-TRF-209',
    location: 'Station Circle Eastbound, Ward 4',
    category: 'Traffic',
    summary: 'Signal phase failure & ambulance corridor spillover',
    reportCount: 7,
    firstReportedAt: '2026-12-20T17:10:00+05:30',
    lastReportedAt: '2026-12-21T07:10:00+05:30',
    riskStatus: 'Predicted Risk',
    linkedServices: ['Traffic', 'Civic'],
    keywords: ['station circle', 'signal', 'traffic', 'jam', 'ward 4'],
    sampleComplaintIds: ['CMP-2026-4809'],
  },
  {
    id: 'CLU-CVC-312',
    location: 'Nehru Market Lane 3, Sector 14',
    category: 'Civic',
    summary: 'Sanitation truck access delay due to arterial congestion',
    reportCount: 6,
    firstReportedAt: '2026-12-20T10:30:00+05:30',
    lastReportedAt: '2026-12-20T18:20:00+05:30',
    riskStatus: 'Normal Dependency',
    linkedServices: ['Civic', 'Traffic'],
    keywords: ['nehru market', 'garbage', 'sanitation', 'waste'],
    sampleComplaintIds: ['CMP-2026-4804'],
  },
]

export const DEPENDENCY_GRAPH_DATA = {
  nodes: [
    {
      id: 'water-service',
      type: 'cascadeNode',
      position: { x: 40, y: 175 },
      data: {
        title: 'Water',
        subtitle: 'Water Management',
        nodeKind: 'Main Service',
        severity: 'Critical Impact',
        activeIssues: 23,
        corridor: 'Sector 14 & Ring Road',
        description:
          'Primary municipal water distribution & stormwater drainage control node. Currently tracking 400mm main pipeline leakage and underpass pooling.',
        clusterRef: 'CLU-WTR-104',
      },
    },
    {
      id: 'water-repair',
      type: 'cascadeNode',
      position: { x: 320, y: 55 },
      data: {
        title: 'Water Repair',
        subtitle: 'Excavation & Valve Isolation',
        nodeKind: 'Cascade Trigger',
        severity: 'Predicted Risk',
        activeIssues: 14,
        corridor: 'MG Road Junction',
        description:
          'Scheduled trench excavation to seal the 400mm distribution valve requires heavy machinery staging on 2 traffic lanes.',
        clusterRef: 'CLU-WTR-104',
      },
    },
    {
      id: 'water-leakage',
      type: 'cascadeNode',
      position: { x: 320, y: 310 },
      data: {
        title: 'Water Leakage',
        subtitle: 'Surface Runoff & Backflow',
        nodeKind: 'Cascade Trigger',
        severity: 'Predicted Risk',
        activeIssues: 9,
        corridor: 'Ring Road Underpass',
        description:
          'Pressurized leakage and blocked stormwater outlets are discharging surface water into lower grade commuter lanes.',
        clusterRef: 'CLU-WTR-118',
      },
    },
    {
      id: 'road-closure',
      type: 'cascadeNode',
      position: { x: 600, y: 55 },
      data: {
        title: 'Road Closure',
        subtitle: 'MG Road 2-Lane Restriction',
        nodeKind: 'Operational Impact',
        severity: 'Critical Impact',
        activeIssues: 2,
        corridor: 'MG Road Eastbound',
        description:
          'Closing two eastbound lanes during daytime shifts 2,400 vehicles/hour onto narrow Sector 14 feeder roads.',
        clusterRef: 'CLU-WTR-104',
      },
    },
    {
      id: 'waterlogging',
      type: 'cascadeNode',
      position: { x: 600, y: 310 },
      data: {
        title: 'Waterlogging',
        subtitle: 'Underpass Lane Submersion',
        nodeKind: 'Operational Impact',
        severity: 'Predicted Risk',
        activeIssues: 9,
        corridor: 'Ring Road Ward 9',
        description:
          'Standing water depth of 18–22 cm reduces underpass speed limits to 12 km/h and stalls low-clearance vehicles.',
        clusterRef: 'CLU-WTR-118',
      },
    },
    {
      id: 'traffic-service',
      type: 'cascadeNode',
      position: { x: 890, y: 175 },
      data: {
        title: 'Traffic',
        subtitle: 'Traffic Management',
        nodeKind: 'Main Service',
        severity: 'Critical Impact',
        activeIssues: 7,
        corridor: 'MG Road & Station Circle',
        description:
          'Monitors signal coordination, transit corridors, and emergency clearance. Threatened simultaneously by MG Road closure and Ring Road waterlogging.',
        clusterRef: 'CLU-TRF-209',
      },
    },
    {
      id: 'traffic-congestion',
      type: 'cascadeNode',
      position: { x: 1170, y: 175 },
      data: {
        title: 'Traffic Congestion',
        subtitle: 'Spillover & Queue Delay',
        nodeKind: 'Operational Impact',
        severity: 'Critical Impact',
        activeIssues: 13,
        corridor: 'Sector 14 → Ward 4',
        description:
          'Projected +38 minute peak gridlock across 4 intersections, degrading municipal fleet routing and ambulance travel times.',
        clusterRef: 'CLU-TRF-209',
      },
    },
    {
      id: 'civic-service',
      type: 'cascadeNode',
      position: { x: 1450, y: 175 },
      data: {
        title: 'Civic Complaints',
        subtitle: 'Delayed Civic Response',
        nodeKind: 'Main Service',
        severity: 'Predicted Risk',
        activeIssues: 6,
        corridor: 'Nehru Market & Ward 4',
        description:
          'Sanitation compactors, electrical maintenance vans, and field inspectors experience delayed dispatch SLAs when feeder corridors lock up.',
        clusterRef: 'CLU-CVC-312',
      },
    },
  ],
  edges: [
    {
      id: 'e-water-repair',
      source: 'water-service',
      target: 'water-repair',
      label: 'Repair Trigger',
      relationship: 'Water Service → Water Repair',
      severity: 'Normal Dependency',
      mitigatedSeverity: 'Normal Dependency',
      description: 'Active cluster CLU-WTR-104 requires physical valve excavation.',
    },
    {
      id: 'e-repair-closure',
      source: 'water-repair',
      target: 'road-closure',
      label: 'Water Repair → Road Closure',
      relationship: 'Water Repair → Road Closure',
      severity: 'Critical Impact',
      mitigatedSeverity: 'Mitigated',
      description:
        'Daytime excavation closes 2 arterial lanes on MG Road. Moving work to Thursday 11 PM avoids peak commuter lane closure impact.',
    },
    {
      id: 'e-closure-traffic',
      source: 'road-closure',
      target: 'traffic-service',
      label: 'Road Closure → Traffic Impact',
      relationship: 'Road Closure → Traffic Congestion',
      severity: 'Critical Impact',
      mitigatedSeverity: 'Normal Dependency',
      description:
        'Daytime closure forces heavy rerouting into Station Circle; night window retains free-flow capacity.',
    },
    {
      id: 'e-water-leakage',
      source: 'water-service',
      target: 'water-leakage',
      label: 'Runoff Signal',
      relationship: 'Water Service → Water Leakage',
      severity: 'Predicted Risk',
      mitigatedSeverity: 'Normal Dependency',
      description: 'Unaddressed seepage increases drainage pressure downstream.',
    },
    {
      id: 'e-leakage-waterlogging',
      source: 'water-leakage',
      target: 'waterlogging',
      label: 'Water Leakage → Waterlogging',
      relationship: 'Water Leakage → Waterlogging',
      severity: 'Predicted Risk',
      mitigatedSeverity: 'Mitigated',
      description:
        'Surface leakage combined with clogged grates creates standing water at Ring Road Underpass.',
    },
    {
      id: 'e-waterlogging-traffic',
      source: 'waterlogging',
      target: 'traffic-service',
      label: 'Waterlogging → Traffic Disruption',
      relationship: 'Waterlogging → Traffic Disruption',
      severity: 'Predicted Risk',
      mitigatedSeverity: 'Normal Dependency',
      description:
        'Slow-moving traffic through flooded lanes cuts underpass throughput by 46%.',
    },
    {
      id: 'e-traffic-congestion',
      source: 'traffic-service',
      target: 'traffic-congestion',
      label: 'Queue Spillover',
      relationship: 'Road Closure → Traffic Congestion',
      severity: 'Critical Impact',
      mitigatedSeverity: 'Normal Dependency',
      description:
        'Concurrent disruptions create multi-junction gridlock along Sector 14 arterial roads.',
    },
    {
      id: 'e-congestion-civic',
      source: 'traffic-congestion',
      target: 'civic-service',
      label: 'Traffic Congestion → Delayed Civic Response',
      relationship: 'Traffic Congestion → Delayed Civic Response',
      severity: 'Predicted Risk',
      mitigatedSeverity: 'Normal Dependency',
      description:
        'Civic response vehicles (sanitation & street repair crews) face +45 min SLA delays across Nehru Market.',
    },
  ],
}

export const INITIAL_RECOMMENDATIONS = [
  {
    id: 'REC-COORD-01',
    title: 'MG Road 400mm Valve Repair Scheduling',
    recommendedAction: 'Schedule the water pipeline repair on Thursday night (11:00 PM – 04:00 AM).',
    reason:
      'The proposed repair time is expected to reduce traffic disruption and avoid delays in nearby civic complaint responses.',
    affectedServices: ['Water', 'Traffic', 'Civic Complaints'],
    riskLevel: 'High Risk',
    mitigatedRiskLevel: 'Low',
    status: 'AI Proposed', // 'AI Proposed' | 'Approved Action' | 'Rejected'
    linkedEdgeIds: ['e-repair-closure', 'e-closure-traffic', 'e-traffic-congestion', 'e-congestion-civic'],
    clusterId: 'CLU-WTR-104',
    predictedImpact: {
      trafficDelayChange: '-74% peak delay reduction',
      civicSlaImpact: 'Zero sanitation & repair fleet SLA breach',
      waterRestoration: 'Full pressure restored before 05:30 AM morning demand',
    },
    alternativeTimeSlots: [
      {
        id: 'slot-day',
        label: 'Immediate Daytime (Today, 10:00 AM – 03:00 PM)',
        risk: 'Critical Impact',
        commuterDelay: '+42 min avg corridor delay',
        estimatedDisruptionCost: 185000,
        recommended: false,
      },
      {
        id: 'slot-midday',
        label: 'Tomorrow Mid-Day (12:30 PM – 04:30 PM)',
        risk: 'Predicted Risk',
        commuterDelay: '+18 min avg corridor delay',
        estimatedDisruptionCost: 74000,
        recommended: false,
      },
      {
        id: 'slot-night',
        label: 'Thursday Night Window (11:00 PM – 04:00 AM)',
        risk: 'Low',
        commuterDelay: '+3 min minimal detour',
        estimatedDisruptionCost: 12500,
        recommended: true,
      },
    ],
    costComparison: {
      uncoordinatedCost: 185000,
      recommendedCost: 12500,
      netSimulatedSavings: 172352,
    },
    whyExplanation: [
      'Traffic telemetry shows MG Road vehicle volume drops by 86% after 11:00 PM compared to daytime peaks.',
      'Civic Agentic AI flagged 6 active sanitation and streetlight requests in Sector 14 whose dispatch trucks rely on MG Road Feeder.',
      'Water Agentic AI verified residential storage tanks can sustain a 4-hour overnight valve isolation without household outage.',
    ],
    generatedAt: '2026-12-21T08:46:00+05:30',
    decisionNote: '',
  },
  {
    id: 'REC-COORD-02',
    title: 'Ring Road Underpass Stormwater Pre-Pumping',
    recommendedAction:
      'Deploy mobile dewatering pump prior to evening peak and divert heavy freight via Outer Bypass for 90 minutes.',
    reason:
      'Clears standing waterlogged lane before 05:30 PM commuter rush and prevents spillover delay to Station Circle.',
    affectedServices: ['Water', 'Traffic'],
    riskLevel: 'Predicted Risk',
    mitigatedRiskLevel: 'Low',
    status: 'AI Proposed',
    linkedEdgeIds: ['e-water-leakage', 'e-leakage-waterlogging', 'e-waterlogging-traffic'],
    clusterId: 'CLU-WTR-118',
    predictedImpact: {
      trafficDelayChange: '-61% underpass queue reduction',
      civicSlaImpact: 'Keeps ambulance corridor clear',
      waterRestoration: 'Drainage cleared within 75 minutes',
    },
    alternativeTimeSlots: [
      {
        id: 'slot-wait',
        label: 'Wait for Routine Gravity Drain (6+ hrs)',
        risk: 'Critical Impact',
        commuterDelay: '+31 min peak bottleneck',
        estimatedDisruptionCost: 112000,
        recommended: false,
      },
      {
        id: 'slot-pump',
        label: 'Pre-Peak Mobile Pumping (03:30 PM – 05:00 PM)',
        risk: 'Low',
        commuterDelay: '+4 min freight detour only',
        estimatedDisruptionCost: 18400,
        recommended: true,
      },
    ],
    costComparison: {
      uncoordinatedCost: 112000,
      recommendedCost: 18400,
      netSimulatedSavings: 93488,
    },
    whyExplanation: [
      'Water Agentic AI identified silt buildup at Ring Road catch-pit preventing normal stormwater discharge.',
      'Traffic Agentic AI confirmed Outer Bypass has 42% spare capacity between 03:30 PM and 05:00 PM.',
    ],
    generatedAt: '2026-12-21T08:12:00+05:30',
    decisionNote: '',
  },
]

export const INITIAL_AGENTS = [
  {
    id: 'civic-agent',
    name: 'Civic Agentic AI',
    model: 'Gemini 2.5 Flash',
    role: 'Complaint Triage & Semantic Clustering',
    status: 'Running',
    currentTask: 'Scanning Ward 14 incoming feed for duplicate water & sanitation reports',
    lastActivity: '2 mins ago',
    executionInfo: {
      tasksToday: 142,
      avgLatencyMs: 680,
      confidence: '96.4%',
    },
    responsibilities: [
      'Reads incoming citizen complaints in real time',
      'Detects duplicate complaints across nearby intersections',
      'Identifies and merges emerging complaint clusters',
      'Finds early warning signals before infrastructure failure',
    ],
    activityLog: [
      { time: '08:41 AM', message: 'Merged CMP-2026-4812 into existing cluster CLU-WTR-104 (14 reports).' },
      { time: '08:25 AM', message: 'Flagged SLA delay correlation in Nehru Market Lane 3 (CLU-CVC-312).' },
      { time: '07:56 AM', message: 'Escalated Ring Road waterlogging surge to Water Agentic AI.' },
    ],
  },
  {
    id: 'water-agent',
    name: 'Water Agentic AI',
    model: 'Gemini 2.5 Flash',
    role: 'Pipeline Diagnostics & Drainage Analysis',
    status: 'Completed',
    currentTask: 'Evaluated overnight pressure isolation feasibility for 400mm Sector 14 valve',
    lastActivity: '5 mins ago',
    executionInfo: {
      tasksToday: 58,
      avgLatencyMs: 920,
      confidence: '94.8%',
    },
    responsibilities: [
      'Monitors water-service complaints and sensor anomalies',
      'Analyses pipe rupture severity and isolation boundaries',
      'Proposes repair windows and stormwater pumping solutions',
    ],
    activityLog: [
      { time: '08:43 AM', message: 'Confirmed 4-hour overnight valve shutoff preserves overhead residential reserve.' },
      { time: '08:05 AM', message: 'Estimated 75-minute mobile pump clearance for Ring Road Underpass.' },
      { time: '07:18 AM', message: 'Mapped downstream runoff link from Sector 14 to Ward 9 drain.' },
    ],
  },
  {
    id: 'traffic-agent',
    name: 'Traffic Agentic AI',
    model: 'Gemini 2.5 Flash',
    role: 'Corridor Flow & Disruption Forecasting',
    status: 'Requires Attention',
    currentTask: 'Predicting peak-hour gridlock impact if MG Road closes during daytime',
    lastActivity: '1 min ago',
    executionInfo: {
      tasksToday: 74,
      avgLatencyMs: 840,
      confidence: '95.1%',
    },
    responsibilities: [
      'Monitors live arterial traffic conditions and bottlenecks',
      'Analyses proposed road closures and lane restrictions',
      'Predicts spillover traffic disruptions across junctions',
      'Proposes off-peak windows and alternate diversion corridors',
    ],
    activityLog: [
      { time: '08:45 AM', message: 'ALERT: Daytime MG Road closure triggers +42 min spillover onto Station Circle.' },
      { time: '08:10 AM', message: 'Validated Outer Bypass capacity for Ring Road heavy freight detour.' },
      { time: '07:14 AM', message: 'Flagged Station Circle eastbound signal phase fault (CLU-TRF-209).' },
    ],
  },
  {
    id: 'coordinator-agent',
    name: 'Coordinator Agentic AI',
    model: 'Gemini 2.5 Pro',
    role: 'Cross-Service Conflict Resolution',
    status: 'Waiting',
    currentTask: 'Awaiting official sign-off on Thursday Night Water Repair Plan (REC-COORD-01)',
    lastActivity: 'Just now',
    executionInfo: {
      tasksToday: 29,
      avgLatencyMs: 1420,
      confidence: '97.2%',
    },
    responsibilities: [
      'Receives solution proposals from Civic, Water and Traffic Agentic AI',
      'Identifies cross-departmental scheduling conflicts',
      'Coordinates interdependent municipal services',
      'Suggests the least harmful combined action plan for official approval',
    ],
    activityLog: [
      { time: '08:46 AM', message: 'Published REC-COORD-01: Thursday Night Window avoids 74% traffic penalty.' },
      { time: '08:12 AM', message: 'Published REC-COORD-02: Ring Road Underpass pre-peak pumping plan.' },
      { time: '07:45 AM', message: 'Resolved conflict between Sector 14 waste pickup & arterial maintenance.' },
    ],
  },
]

export const INITIAL_AGENT_TIMELINE = [
  {
    id: 'tl-1',
    time: '08:46 AM',
    agent: 'Coordinator Agentic AI',
    event: 'Synthesized Thursday night repair plan (REC-COORD-01) awaiting official approval.',
    severity: 'Normal Dependency',
  },
  {
    id: 'tl-2',
    time: '08:45 AM',
    agent: 'Traffic Agentic AI',
    event: 'Flagged Critical Cascade if MG Road closes during 10 AM – 3 PM commuter peak.',
    severity: 'Critical Impact',
  },
  {
    id: 'tl-3',
    time: '08:43 AM',
    agent: 'Water Agentic AI',
    event: 'Submitted overnight valve isolation proposal (11 PM – 4 AM) with zero household outage.',
    severity: 'Normal Dependency',
  },
  {
    id: 'tl-4',
    time: '08:41 AM',
    agent: 'Civic Agentic AI',
    event: 'Clustered duplicate complaint CMP-2026-4812 into CLU-WTR-104 (14 total reports).',
    severity: 'Predicted Risk',
  },
  {
    id: 'tl-5',
    time: '08:05 AM',
    agent: 'Water Agentic AI',
    event: 'Evaluated Ring Road Underpass stormwater pumping schedule with Traffic Agentic AI.',
    severity: 'Normal Dependency',
  },
]

export const INITIAL_NOTIFICATIONS = [
  {
    id: 'NOTIF-1',
    title: 'Critical Cascade Risk: MG Road Closure',
    description: 'Daytime water repair will trigger congestion and delay Sector 14 civic responses.',
    time: '3 mins ago',
    type: 'alert',
    read: false,
    route: '/gov/dependencies',
  },
  {
    id: 'NOTIF-2',
    title: 'AI Plan Ready for Official Review',
    description: 'Coordinator Agentic AI recommends Thursday Night repair window (REC-COORD-01).',
    time: '4 mins ago',
    type: 'recommendation',
    read: false,
    route: '/gov/dependencies',
  },
  {
    id: 'NOTIF-3',
    title: 'Cluster Threshold Reached: CLU-WTR-104',
    description: '14 citizen reports clustered around MG Road Junction water leakage.',
    time: '12 mins ago',
    type: 'info',
    read: false,
    route: '/gov/complaints?tab=clusters',
  },
]
