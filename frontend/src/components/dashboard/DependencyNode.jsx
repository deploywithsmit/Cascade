import { Handle, Position } from '@xyflow/react'
import {
  AlertTriangle,
  Car,
  ClipboardList,
  Construction,
  Droplets,
  Waves,
} from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { cn } from '@/utils/cn'

function renderNodeIcon(id, domain) {
  if (domain==='Water' || id.includes('water-service')) return <Droplets className="h-4 w-4" />
  if (id.includes('water-repair')) return <Construction className="h-4 w-4" />
  if (id.includes('water-leakage') || id.includes('waterlogging')) return <Waves className="h-4 w-4" />
  if (domain==='Traffic' || id.includes('traffic') || id.includes('road-closure')) return <Car className="h-4 w-4" />
  return <ClipboardList className="h-4 w-4" />
}

export function DependencyNode({ id, data, selected }) {
  const isMainService = data.nodeKind === 'Main Service'
  const effectiveSeverity = data.effectiveSeverity || data.severity
  const isCritical = effectiveSeverity === 'Critical Impact'
  const isPredicted = effectiveSeverity === 'Predicted Risk'

  return (
    <div
      className={cn(
        'w-[228px] rounded-xl border bg-white shadow-xs transition-all duration-150 select-none',
        selected
          ? 'ring-2 ring-[#11796E] border-[#11796E] shadow-md'
          : isCritical
            ? 'border-[#DC2626]/55'
            : isPredicted
              ? 'border-[#DC2626]/35'
              : 'border-gray-200 hover:border-[#11796E]/50'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-[#11796E]"
      />

      {/* Top Strip for Main Service vs Operational Node */}
      <div
        className={cn(
          'flex items-center justify-between rounded-t-[11px] border-b px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider',
          isMainService
            ? 'border-[#11796E]/15 bg-[#11796E] text-white'
            : isCritical
              ? 'border-[#DC2626]/20 bg-[#FEF2F2] text-[#DC2626]'
              : 'border-gray-100 bg-gray-50 text-gray-500'
        )}
      >
        <span>{data.nodeKind}</span>
        {isCritical && !isMainService && <AlertTriangle className="h-3 w-3 text-[#DC2626]" />}
        {isMainService && <span className="text-[#E8F5F2]">Core Node</span>}
      </div>

      <div className="p-3 space-y-2">
        <div className="flex items-start gap-2.5">
          <div
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
              isCritical
                ? 'border-[#DC2626]/20 bg-[#FEF2F2] text-[#DC2626]'
                : 'border-[#11796E]/15 bg-[#E8F5F2] text-[#11796E]'
            )}
          >
            {renderNodeIcon(id, data.nodeKind)}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-gray-900 leading-tight truncate">{data.title}</p>
            <p className="text-[11px] text-gray-500 truncate mt-0.5">{data.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1 pt-1 border-t border-gray-100">
          <StatusBadge status={effectiveSeverity} className="text-[10px] px-2 py-0" />
          <span className="text-[11px] font-semibold text-gray-600 tabular-nums">
            {data.activeIssues} issues
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-[#11796E]"
      />
    </div>
  )
}
