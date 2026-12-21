import { Eye } from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/common/StateFeedback'
import { Button } from '@/components/ui/Button'
import { formatDateTime } from '@/utils/formatters'

export function ComplaintTable({ complaints, onViewDetails, onResetFilters }) {
  if (complaints.length === 0) {
    return (
      <EmptyState
        title="No matching complaints"
        description="Try adjusting your search keywords, category filter, or date window."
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
              <th className="px-3 py-3 whitespace-nowrap">Complaint ID</th>
              <th className="px-3 py-3">Location</th>
              <th className="px-3 py-3 whitespace-nowrap">Category</th>
              <th className="px-3 py-3">Description</th>
              <th className="px-3 py-3 whitespace-nowrap">Submitted</th>
              <th className="px-3 py-3 whitespace-nowrap">Status</th>
              <th className="px-3 py-3 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {complaints.map((cmp) => (
              <tr key={cmp.id} className="hover:bg-[#E8F5F2]/30 transition-colors">
                <td className="px-3 py-3 font-mono text-xs font-semibold text-[#11796E] whitespace-nowrap">
                  {cmp.id}
                </td>
                <td className="px-3 py-3 font-medium text-gray-900 max-w-[190px]">
                  <div className="truncate">{cmp.location}</div>
                  {cmp.clusterId && (
                    <span className="text-[11px] font-mono text-gray-400">
                      Cluster: {cmp.clusterId}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  <StatusBadge status={cmp.category} showIcon={false} />
                </td>
                <td className="px-3 py-3 text-xs text-gray-600 max-w-[240px]">
                  <p className="line-clamp-2">{cmp.description}</p>
                </td>
                <td className="px-3 py-3 text-[11px] text-gray-600 whitespace-nowrap tabular-nums">
                  {formatDateTime(cmp.submittedAt)}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  <StatusBadge status={cmp.status} />
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onViewDetails(cmp)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Details
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
