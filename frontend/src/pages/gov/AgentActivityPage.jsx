import { Bot, Clock } from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { DemoNoticeBanner } from '@/components/common/StateFeedback'
import { AgentCard } from '@/components/dashboard/AgentCard'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { useCascade } from '@/context/useCascade'

export function AgentActivityPage() {
  const { agents, agentTimeline, runAgentDiagnostic } = useCascade()

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-gray-900">
            Multi-Agent Coordination Monitor
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Real-time status, execution telemetry, and activity logs for CASCADE&apos;s four Gemini
            agents.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-[#11796E] bg-[#E8F5F2] px-3 py-1.5 rounded-lg">
          <Bot className="h-4 w-4" />
          <span>4 Specialized Agents Active</span>
        </div>
      </div>

      <DemoNoticeBanner text="Simulated Agent Telemetry: Agent execution logs and Gemini latency metrics reflect demonstration state until connected to the live FastAPI worker queue." />

      {/* Four Agent Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {agents.map((agent) => (
          <AgentCard
            key={agent.id}
            agent={agent}
            onRunDiagnostic={runAgentDiagnostic}
          />
        ))}
      </div>

      {/* Recent Agent Activity Timeline */}
      <Card>
        <CardHeader className="border-b border-gray-100">
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#11796E]" />
            Recent Cross-Agent Activity Timeline
          </CardTitle>
          <CardDescription>
            Chronological sequence of detections, escalations, and coordinated proposals
          </CardDescription>
        </CardHeader>

        <CardContent className="p-5">
          <div className="relative space-y-4 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-gray-200">
            {agentTimeline.map((entry) => (
              <div key={entry.id} className="relative flex items-start gap-4 pl-8">
                <span
                  className={
                    entry.severity === 'Critical Impact'
                      ? 'absolute left-1.5 top-1.5 h-3 w-3 rounded-full border-2 border-white bg-[#DC2626]'
                      : 'absolute left-1.5 top-1.5 h-3 w-3 rounded-full border-2 border-white bg-[#11796E]'
                  }
                />
                <div className="flex-1 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-gray-900">{entry.agent}</span>
                      <StatusBadge status={entry.severity} showIcon={false} />
                    </div>
                    <span className="text-xs font-mono text-gray-500">{entry.time}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-gray-700">{entry.event}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
