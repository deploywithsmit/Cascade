import { useMemo, useState } from 'react'
import {
  AlertCircle,
  Bot,
  Car,
  ClipboardList,
  Droplets,
  IndianRupee,
  ShieldCheck,
} from 'lucide-react'
import { FilterDropdown } from '@/components/common/FilterDropdown'
import { KPICard } from '@/components/common/KPICard'
import { SearchBar } from '@/components/common/SearchBar'
import {
  AgentDistributionChart,
  AgentSpendingBarChart,
  DailySpendingLineChart,
  SpendingVsDamageChart,
} from '@/components/dashboard/CostChart'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { useCascade } from '@/context/useCascade'
import { formatINR, formatShortDate } from '@/utils/formatters'

const AGENT_FILTER_OPTIONS = [
  { value: 'ALL', label: 'All Agents' },
  { value: 'Civic Agent', label: 'Civic Agent' },
  { value: 'Water Agent', label: 'Water Agent' },
  { value: 'Traffic Agent', label: 'Traffic Agent' },
  { value: 'Coordinator Agent', label: 'Coordinator Agent' },
]

export function CostLedgerPage() {
  const { costData } = useCascade()
  const [agentFilter, setAgentFilter] = useState('ALL')
  const [search, setSearch] = useState('')

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return costData.costTable.filter((row) => {
      if (agentFilter !== 'ALL' && row.agentName !== agentFilter) return false
      if (q) {
        const hay = `${row.id} ${row.agentName} ${row.taskName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [costData.costTable, agentFilter, search])

  const avgCostPerTask = useMemo(() => {
    if (costData.costTable.length === 0) return 0
    const sum = costData.costTable.reduce((acc, r) => acc + r.computeCost, 0)
    return Math.round(sum / costData.costTable.length)
  }, [costData.costTable])

  return (
    <div className="space-y-6">
      {/* Explicit Simulated Estimate Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#11796E]/25 bg-[#E8F5F2] p-4 text-xs sm:text-sm text-[#0D5F56]">
        <AlertCircle className="h-5 w-5 shrink-0 text-[#11796E] mt-0.5" />
        <div>
          <p className="font-semibold text-gray-900">
            Simulated Demo Cost &amp; Impact Estimates (Indian Rupees ₹)
          </p>
          <p className="mt-0.5 text-xs text-gray-700 leading-relaxed">
            All compute expenditure figures and &ldquo;Estimated Damage Prevented&rdquo; numbers are
            simulated demonstration estimates designed to illustrate cost-aware AI decision making.
            They are NOT verified real-world municipal savings.
          </p>
        </div>
      </div>

      {/* Six KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KPICard
          title="Total Compute Spending"
          value={formatINR(costData.summary.totalComputeSpending)}
          label="Today's combined AI compute (Est.)"
          icon={IndianRupee}
          trend="Simulated"
        />
        <KPICard
          title="Civic Agent Spending"
          value={formatINR(costData.summary.civicAgentSpending)}
          label="Deduplication & cluster triage"
          icon={ClipboardList}
        />
        <KPICard
          title="Water Agent Spending"
          value={formatINR(costData.summary.waterAgentSpending)}
          label="Pipeline & drainage modeling"
          icon={Droplets}
        />
        <KPICard
          title="Traffic Agent Spending"
          value={formatINR(costData.summary.trafficAgentSpending)}
          label="Corridor & detour forecasting"
          icon={Car}
        />
        <KPICard
          title="Coordinator Spending"
          value={formatINR(costData.summary.coordinatorSpending)}
          label="Cross-service plan synthesis"
          icon={Bot}
        />
        <KPICard
          title="Estimated Damage Prevented"
          value={formatINR(costData.summary.estimatedDamagePrevented)}
          label="Simulated estimate (not verified savings)"
          icon={ShieldCheck}
          trend="Demo Estimate"
          trendDirection="positive"
        />
      </div>

      {/* Total Spending Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Avg. Cost Per Logged Task (Est.)</p>
          <p className="mt-1 text-xl font-bold text-gray-900 tabular-nums">
            {formatINR(avgCostPerTask)}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">7-Day Cumulative Compute Spend</p>
          <p className="mt-1 text-xl font-bold text-[#11796E] tabular-nums">
            {formatINR(costData.dailyComputeSeries.reduce((a, b) => a + b.spend, 0))}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Highest Cost Specialization</p>
          <p className="mt-1 text-xl font-bold text-gray-900">Coordinator Agent</p>
        </div>
      </div>

      {/* Four Recharts Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AgentSpendingBarChart data={costData.agentWiseSpending} />
        <DailySpendingLineChart data={costData.dailyComputeSeries} />
        <SpendingVsDamageChart data={costData.dailyComputeSeries} />
        <AgentDistributionChart data={costData.agentWiseSpending} />
      </div>

      {/* Detailed Cost Table */}
      <Card>
        <CardHeader className="border-b border-gray-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Task-Level AI Compute Ledger</CardTitle>
              <CardDescription>
                Per-execution simulated cost breakdown by agent, task, and runtime
              </CardDescription>
            </div>
            <Badge variant="teal">All Values in ₹ (INR)</Badge>
          </div>

          <div className="mt-3 flex flex-col sm:flex-row gap-3 pt-2">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search task name or ledger ID..."
              className="flex-1"
            />
            <FilterDropdown
              label="Agent"
              value={agentFilter}
              onChange={setAgentFilter}
              options={AGENT_FILTER_OPTIONS}
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3.5 whitespace-nowrap">Agent Name</th>
                  <th className="px-4 py-3.5">Task Name</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Compute Cost (₹)</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Execution Time</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#E8F5F2]/30 transition-colors">
                    <td className="px-4 py-3.5 font-semibold text-gray-900 whitespace-nowrap">
                      {row.agentName}
                    </td>
                    <td className="px-4 py-3.5 text-gray-700 min-w-[240px]">
                      {row.taskName}
                      <span className="ml-2 font-mono text-[11px] text-gray-400">{row.id}</span>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#11796E] tabular-nums whitespace-nowrap">
                      {formatINR(row.computeCost)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-gray-600 whitespace-nowrap">
                      {row.executionTime}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-600 whitespace-nowrap">
                      {formatShortDate(row.date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
