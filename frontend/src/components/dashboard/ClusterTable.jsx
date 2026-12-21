import { Eye, Layers } from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/common/StateFeedback'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'
import { formatDateTime } from '@/utils/formatters'

export function ClusterTable({ clusters, highlightedClusterId, onViewCluster, onResetFilters }) {
  if (clusters.length === 0) {
    return (
      <EmptyState
        title="No matching clusters"
        description="No complaint clusters matched the active search or category filter."
        actionLabel="Reset Filters"
        onAction={onResetFilters}
      />
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full divide-y divide-gray-200 text-left text-sm">
          <thead className="bg-gray-50 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            <tr>
              <th className="px-2.5 py-3 whitespace-nowrap">Cluster ID</th>
              <th className="px-2.5 py-3">Location &amp; Issue</th>
              <th className="px-2.5 py-3 whitespace-nowrap">Category</th>
              <th className="px-2.5 py-3 whitespace-nowrap">Reports</th>
              <th className="px-2.5 py-3 whitespace-nowrap">First Reported</th>
              <th className="px-2.5 py-3 whitespace-nowrap">Last Reported</th>
              <th className="px-2.5 py-3 whitespace-nowrap">Status</th>
              <th className="px-2.5 py-3 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {clusters.map((cluster) => {
              const isHighlighted = highlightedClusterId === cluster.id
              return (
                <tr
                  key={cluster.id}
                  className={cn(
                    'transition-colors hover:bg-[#E8F5F2]/30',
                    isHighlighted && 'bg-[#E8F5F2]/60'
                  )}
                >
                  <td className="px-2.5 py-3 font-mono text-xs font-semibold text-[#11796E] whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      {cluster.id}
                    </span>
                  </td>
                  <td className="px-2.5 py-3 max-w-[180px]">
                    <p className="font-medium text-gray-900 truncate">{cluster.location}</p>
                    <p className="text-xs text-gray-500 truncate">{cluster.summary}</p>
                  </td>
                  <td className="px-2.5 py-3 whitespace-nowrap">
                    <StatusBadge status={cluster.category} showIcon={false} />
                  </td>
                  <td className="px-2.5 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center rounded-full bg-[#E8F5F2] px-2 py-0.5 text-xs font-bold text-[#11796E] tabular-nums">
                      {cluster.reportCount} reports
                    </span>
                  </td>
                  <td className="px-2.5 py-3 text-[11px] text-gray-600 whitespace-nowrap tabular-nums">
                    {formatDateTime(cluster.firstReportedAt)}
                  </td>
                  <td className="px-2.5 py-3 text-[11px] text-gray-600 whitespace-nowrap tabular-nums">
                    {formatDateTime(cluster.lastReportedAt)}
                  </td>
                  <td className="px-2.5 py-3 whitespace-nowrap">
                    <StatusBadge status={cluster.riskStatus} />
                  </td>
                  <td className="px-2.5 py-3 text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onViewCluster(cluster)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
