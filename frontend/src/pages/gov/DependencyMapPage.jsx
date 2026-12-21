import { useNavigate } from 'react-router-dom'
import { Eye, Sparkles } from 'lucide-react'
import { DependencyGraph } from '@/components/dashboard/DependencyGraph'
import { RecommendationCard } from '@/components/dashboard/RecommendationCard'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { useCascade } from '@/context/useCascade'
import { cn } from '@/utils/cn'

export function DependencyMapPage() {
  const navigate = useNavigate()
  const {
    dependencyGraph,
    recommendations,
    activeRecommendationId,
    setActiveRecommendationId,
    handleRecommendationDecision,
    previewMitigated,
    setPreviewMitigated,
    setAiDrawerOpen,
  } = useCascade()

  const activeRec =
    recommendations.find((r) => r.id === activeRecommendationId) || recommendations[0]

  const allApproved = recommendations.every((r) => r.status === 'Approved Action')

  return (
    <div className="space-y-5">
      {/* Header Controls & Legend */}
      <div className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-gray-900">
            Service Dependency &amp; Cascade Risk Graph
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Visualizing how Water repairs and drainage impact Traffic corridors and Civic response
            times.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            size="sm"
            variant={previewMitigated || allApproved ? 'default' : 'mint'}
            onClick={() => setPreviewMitigated((p) => !p)}
            disabled={allApproved}
          >
            <Eye className="h-3.5 w-3.5" />
            {allApproved
              ? 'Approved Mitigation Active'
              : previewMitigated
                ? 'Showing AI Mitigated State'
                : 'Simulate AI Mitigation'}
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setAiDrawerOpen(true)}
            className="xl:hidden"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#11796E]" />
            Open AI Drawer
          </Button>
        </div>
      </div>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <span className="font-semibold text-gray-700">Graph Legend:</span>
          <span className="inline-flex items-center gap-2 text-gray-700">
            <span className="h-0.5 w-6 bg-[#6B7280] inline-block" />
            Normal Dependency
          </span>
          <span className="inline-flex items-center gap-2 text-[#DC2626] font-medium">
            <span className="h-0.5 w-6 border-t-2 border-dashed border-[#DC2626] inline-block" />
            Predicted Risk
          </span>
          <span className="inline-flex items-center gap-2 text-[#DC2626] font-semibold">
            <span className="h-1 w-6 bg-[#DC2626] rounded-full inline-block" />
            Critical Impact
          </span>
          <span className="inline-flex items-center gap-2 text-[#11796E] font-medium">
            <span className="h-0.5 w-6 bg-[#11796E] inline-block" />
            Mitigated Dependency
          </span>
        </div>

        <span className="text-[11px] text-gray-500">
          Main Services: Water • Traffic • Civic Complaints
        </span>
      </div>

      {/* Desktop Split: Main Dependency Graph + Right-Side AI Recommendation Drawer */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        <div className="xl:col-span-8">
          <DependencyGraph
            graphData={dependencyGraph}
            recommendations={recommendations}
            previewMitigated={previewMitigated}
            onSelectCluster={(clusterId) =>
              navigate(`/gov/complaints?tab=clusters&highlight=${encodeURIComponent(clusterId)}`)
            }
          />
        </div>

        {/* Right-Side AI Recommendation Panel (Screen 8 integrated on Desktop) */}
        <Card className="xl:col-span-4 border-gray-200">
          <CardHeader className="border-b border-gray-100 pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-[#11796E]" />
                AI Recommendation Drawer
              </CardTitle>
              <button
                type="button"
                onClick={() => setAiDrawerOpen(true)}
                className="text-xs font-semibold text-[#11796E] hover:underline cursor-pointer"
              >
                Expand
              </button>
            </div>

            {/* Recommendation Switcher */}
            <div className="mt-2 flex flex-wrap gap-1.5 pt-1">
              {recommendations.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setActiveRecommendationId(rec.id)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                    rec.id === activeRec.id
                      ? 'border-[#11796E] bg-[#E8F5F2] text-[#11796E]'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  )}
                >
                  {rec.id}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="p-4 max-h-[540px] overflow-y-auto">
            <RecommendationCard
              recommendation={activeRec}
              onDecision={handleRecommendationDecision}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
