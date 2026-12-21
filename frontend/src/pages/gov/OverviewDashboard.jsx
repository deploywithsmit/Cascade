import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Car,
  CheckCircle2,
  ClipboardList,
  Droplets,
  FileWarning,
  GitFork,
  IndianRupee,
  Sparkles,
} from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { KPICard } from '@/components/common/KPICard'
import { StatusBadge } from '@/components/common/StatusBadge'
import { DemoNoticeBanner } from '@/components/common/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { useCascade } from '@/context/useCascade'
import { formatDateTime, formatINR } from '@/utils/formatters'

export function OverviewDashboard() {
  const navigate = useNavigate()
  const {
    complaints,
    agents,
    recommendations,
    costData,
    openComplaintsCount,
    activeCascadesCount,
    setAiDrawerOpen,
    setActiveRecommendationId,
  } = useCascade()

  const runningAgentsCount = agents.filter(
    (a) => a.status === 'Running' || a.status === 'Completed' || a.status === 'Waiting'
  ).length

  const primaryRecommendation =
    recommendations.find((r) => r.status === 'AI Proposed') || recommendations[0]

  const recentComplaints = complaints.slice(0, 5)
  const cascadeAlerts = recommendations.filter((r) => r.status === 'AI Proposed')

  return (
    <div className="space-y-6">
      <DemoNoticeBanner text="Simulated Operations Environment: Displayed incidents, agent logs, and INR cost estimates are demonstration datasets prepared for FastAPI + Gemini integration." />

      {/* Four KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard
          title="Open Complaints"
          value={openComplaintsCount}
          label="Across Traffic, Water & Civic"
          icon={FileWarning}
          trend="Live Queue"
          trendDirection="neutral"
          onClick={() => navigate('/gov/complaints')}
        />
        <KPICard
          title="Active Cascades"
          value={activeCascadesCount}
          label={
            activeCascadesCount > 0
              ? 'Cross-service risks needing action'
              : 'All detected cascades mitigated'
          }
          icon={GitFork}
          alert={activeCascadesCount > 0}
          trend={activeCascadesCount > 0 ? 'Risk Alert' : 'Clear'}
          trendDirection={activeCascadesCount > 0 ? 'alert' : 'positive'}
          onClick={() => navigate('/gov/dependencies')}
        />
        <KPICard
          title="Agents Running"
          value={`${runningAgentsCount} / ${agents.length}`}
          label="Civic, Water, Traffic & Coordinator"
          icon={Bot}
          trend="Operational"
          trendDirection="positive"
          onClick={() => navigate('/gov/agents')}
        />
        <KPICard
          title="Compute Spent Today"
          value={formatINR(costData.summary.totalComputeSpending)}
          label="Simulated Gemini API estimate"
          icon={IndianRupee}
          trend="Within Budget"
          trendDirection="positive"
          onClick={() => navigate('/gov/costs')}
        />
      </div>

      {/* Row 1: Dependency Map Preview + AI Recommendation Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Live Dependency Map Preview */}
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <CardHeader className="border-b border-gray-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Live Dependency Map Preview</CardTitle>
                <CardDescription>
                  Interconnected urban workflow between Water, Traffic, and Civic services
                </CardDescription>
              </div>
              <Button size="sm" variant="mint" asChild>
                <Link to="/gov/dependencies">
                  Open Full Map
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-5 space-y-4">
            <div className="rounded-xl border border-gray-200 bg-[#F3F4F6] p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
                <div className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col justify-between space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11796E]">
                      <Droplets className="h-4 w-4 shrink-0" />
                      Water
                    </span>
                    <StatusBadge
                      status={activeCascadesCount > 0 ? 'Critical Impact' : 'Mitigated'}
                      showIcon={false}
                    />
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    MG Road 400mm Valve Repair &amp; Underpass Drainage
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col justify-between space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11796E]">
                      <Car className="h-4 w-4 shrink-0" />
                      Traffic
                    </span>
                    <StatusBadge
                      status={activeCascadesCount > 0 ? 'Predicted Risk' : 'Mitigated'}
                      showIcon={false}
                    />
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    2-Lane Road Closure → Station Circle Spillover
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col justify-between space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11796E]">
                      <ClipboardList className="h-4 w-4 shrink-0" />
                      Civic
                    </span>
                    <StatusBadge
                      status={activeCascadesCount > 0 ? 'Predicted Risk' : 'Normal Dependency'}
                      showIcon={false}
                    />
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Sanitation &amp; Streetlight Dispatch SLA Protection
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-gray-200 pt-3">
                <span
                  className={
                    activeCascadesCount > 0
                      ? 'font-medium text-[#DC2626]'
                      : 'font-medium text-[#11796E]'
                  }
                >
                  {activeCascadesCount > 0
                    ? `${activeCascadesCount} dependency edges flagged with cascade risk.`
                    : 'All primary cascade chains mitigated by approved coordination schedule.'}
                </span>
                <Link
                  to="/gov/dependencies"
                  className="font-semibold text-[#11796E] hover:underline"
                >
                  Inspect Interactive Graph →
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* AI Recommendation Summary */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader className="border-b border-gray-100">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#11796E]" />
                <CardTitle>AI Recommendation Summary</CardTitle>
              </div>
              <StatusBadge status={primaryRecommendation.status} />
            </div>
            <CardDescription>Coordinator Agent least-harm action proposal</CardDescription>
          </CardHeader>

          <CardContent className="p-5 flex-1 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="rounded-xl border border-[#11796E]/20 bg-[#E8F5F2]/60 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#11796E]">
                  {primaryRecommendation.title}
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900">
                  {primaryRecommendation.recommendedAction}
                </p>
                <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                  {primaryRecommendation.reason}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-gray-200 p-3">
                  <p className="text-gray-500">Traffic Delay Effect</p>
                  <p className="mt-0.5 font-semibold text-[#11796E]">
                    {primaryRecommendation.predictedImpact.trafficDelayChange}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-200 p-3">
                  <p className="text-gray-500">Simulated Net Savings</p>
                  <p className="mt-0.5 font-semibold text-gray-900 tabular-nums">
                    {formatINR(primaryRecommendation.costComparison.netSimulatedSavings)}
                  </p>
                </div>
              </div>
            </div>

            <Button
              onClick={() => {
                setActiveRecommendationId(primaryRecommendation.id)
                setAiDrawerOpen(true)
              }}
              className="w-full"
            >
              Review &amp; Decide in AI Drawer
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Important Alerts + Recent Complaints */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Important Alerts */}
        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-gray-100">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle
                className={
                  cascadeAlerts.length > 0 ? 'h-4 w-4 text-[#DC2626]' : 'h-4 w-4 text-[#11796E]'
                }
              />
              Important Cascade Alerts
            </CardTitle>
            <CardDescription>
              Warnings appear only when active service conflicts require official review
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 space-y-3">
            {cascadeAlerts.length === 0 ? (
              <div className="rounded-xl border border-[#11796E]/25 bg-[#E8F5F2]/60 p-4 flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-[#11796E] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    No Unresolved Cascade Conflicts
                  </p>
                  <p className="mt-1 text-xs text-gray-600">
                    All Coordinator Agent mitigation schedules have been reviewed and dispatched.
                  </p>
                </div>
              </div>
            ) : (
              cascadeAlerts.map((alertPlan) => (
                <div
                  key={alertPlan.id}
                  className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2]/60 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="red">{alertPlan.riskLevel}</Badge>
                    <span className="text-[11px] font-mono text-gray-500">
                      Cluster {alertPlan.clusterId}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-gray-900">{alertPlan.title}</p>
                  <p className="text-xs text-gray-700 leading-relaxed">{alertPlan.reason}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveRecommendationId(alertPlan.id)
                      setAiDrawerOpen(true)
                    }}
                    className="mt-1"
                  >
                    Inspect AI Mitigation Plan
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Recent Complaints */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-gray-100">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Recent Citizen Complaints</CardTitle>
                <CardDescription>Latest reports triaged by the Civic Agent</CardDescription>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/gov/complaints">View All</Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="divide-y divide-gray-100">
              {recentComplaints.map((cmp) => (
                <div
                  key={cmp.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 hover:bg-gray-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-[#11796E]">
                        {cmp.id}
                      </span>
                      <StatusBadge status={cmp.category} showIcon={false} />
                    </div>
                    <p className="text-sm font-medium text-gray-900 truncate">{cmp.location}</p>
                    <p className="text-xs text-gray-500 truncate">{cmp.description}</p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    <StatusBadge status={cmp.status} />
                    <span className="text-[11px] text-gray-400">
                      {formatDateTime(cmp.submittedAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Agent Activity Overview + Cost Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Agent Activity Overview */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-gray-100">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>AI Agent Activity Overview</CardTitle>
                <CardDescription>Live operational state across the 4 Gemini agents</CardDescription>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/gov/agents">Agent Console</Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-gray-900">{agent.name}</p>
                  <StatusBadge status={agent.status} />
                </div>
                <p className="text-xs text-gray-600 line-clamp-2">{agent.currentTask}</p>
                <p className="text-[11px] text-gray-400">Last update: {agent.lastActivity}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Cost Overview */}
        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-gray-100">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Daily Compute Overview</CardTitle>
                <CardDescription>Simulated AI expenditure in ₹ (7-day trend)</CardDescription>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/gov/costs">Cost Ledger</Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-5 space-y-3">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-xs text-gray-500">Estimated Damage Prevented (Simulated)</p>
                <p className="text-xl font-bold text-[#11796E] tabular-nums">
                  {formatINR(costData.summary.estimatedDamagePrevented)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500">Today&apos;s Compute</p>
                <p className="text-lg font-bold text-gray-900 tabular-nums">
                  {formatINR(costData.summary.totalComputeSpending)}
                </p>
              </div>
            </div>

            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costData.dailyComputeSeries}>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val) => [formatINR(val), 'Compute Spend']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="spend" fill="#11796E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
