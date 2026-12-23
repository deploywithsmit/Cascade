import {
  Activity,
  Bot,
  Car,
  ClipboardList,
  Clock,
  Droplets,
  RefreshCw,
} from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { cn } from '@/utils/cn'

const AGENT_ICONS = {
  'civic-agent': ClipboardList,
  'water-agent': Droplets,
  'traffic-agent': Car,
  'coordinator-agent': Bot,
}

export function AgentCard({ agent, onRunDiagnostic }) {
  const Icon = AGENT_ICONS[agent.id] || Bot
  const isAttention = agent.status === 'Requires Attention'

  return (
    <Card
      className={cn(
        'flex flex-col justify-between transition-colors',
        isAttention ? 'border-[#DC2626]/35' : 'border-gray-200'
      )}
    >
      <div>
        <CardHeader className="border-b border-gray-100 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
                  isAttention
                    ? 'border-[#DC2626]/20 bg-[#FEF2F2] text-[#DC2626]'
                    : 'border-[#11796E]/20 bg-[#E8F5F2] text-[#11796E]'
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">{agent.name}</h3>
                {agent.id === 'water-agent' && (
                  <p className="text-sm font-semibold text-teal-800">JalSankalp AI &amp; AquaPulse</p>
                )}
                <p className="text-xs text-gray-500">{agent.role}</p>
              </div>
            </div>
            <StatusBadge status={agent.status} />
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-4">
          {/* Current Task */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              <span>Current Task</span>
              <span className="inline-flex items-center gap-1 font-normal normal-case text-gray-400">
                <Clock className="h-3 w-3" />
                {agent.lastActivity}
              </span>
            </div>
            <p className="text-sm font-medium text-gray-900 leading-snug">{agent.currentTask}</p>
          </div>

          {/* Execution Info Telemetry */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-lg border border-gray-100 bg-white p-2">
              <p className="text-[10px] uppercase text-gray-400">Model</p>
              <p className="mt-0.5 text-xs font-semibold text-gray-800 truncate">
                {agent.model.replace(/^gemini[- ]/i, '')}
              </p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-2">
              <p className="text-[10px] uppercase text-gray-400">Tasks</p>
              <p className="mt-0.5 text-xs font-bold text-gray-900 tabular-nums">
                {agent.executionInfo.tasksToday}
              </p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-2">
              <p className="mt-0.5 text-xs font-bold text-gray-900 tabular-nums">
                Last tool · {agent.executionInfo.tool || '—'}
              </p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-2">
              <p className="mt-0.5 text-xs font-bold text-[#11796E] tabular-nums">
                {agent.executionInfo.tool?'Audit':'Confidence'} · {agent.executionInfo.confidence}
              </p>
            </div>
          </div>

          {/* Core Responsibilities */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
              Responsibilities
            </p>
            <ul className="space-y-1 text-xs text-gray-600 list-disc pl-4">
              {agent.responsibilities.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          {/* Activity Log */}
          <div className="border-t border-gray-100 pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                <Activity className="h-3.5 w-3.5 text-[#11796E]" />
                Activity Log
              </span>
              <Button
                size="sm"
                variant="mint"
                disabled={agent.status === 'Running' && agent.lastActivity === 'Running now'}
                onClick={() => onRunDiagnostic(agent.id)}
              >
                <RefreshCw
                  className={cn(
                    'h-3 w-3',
                    agent.lastActivity === 'Running now' && 'animate-spin'
                  )}
                />
                Refresh activity
              </Button>
            </div>

            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {agent.activityLog.map((log, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-xs"
                >
                  <span className="font-mono font-semibold text-[#11796E] mr-2">{log.time}</span>
                  <span className="text-gray-700">{log.message}</span>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </div>
    </Card>
  )
}
