import { DrawerContent } from '@/components/dashboard/DrawerContent'
import { Sparkles, X } from 'lucide-react'
import { RecommendationCard } from '@/components/dashboard/RecommendationCard'
import { useCascade } from '@/context/useCascade'
import { cn } from '@/utils/cn'

export function AIDrawer() {
  const {
    aiDrawerOpen,
    setAiDrawerOpen,
    recommendations,
    activeRecommendationId,
    setActiveRecommendationId,
    handleRecommendationDecision,
  } = useCascade()

  if (!aiDrawerOpen) return null

  const current =
    recommendations.find((r) => r.id === activeRecommendationId) || recommendations[0]

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-gray-900/40 backdrop-blur-[1px]"
        onClick={() => setAiDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside
        aria-label="AI Recommendation Drawer"
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-gray-200 bg-[#F3F4F6] shadow-2xl"
      >
        <div className="studio-band flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F5F2] text-[#11796E]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">AI Recommendation Drawer</h2>
              <p className="text-xs text-gray-500">Coordinator Agentic AI Decision Support</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAiDrawerOpen(false)}
            aria-label="Close AI drawer"
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <DrawerContent>
        <div className="border-b border-gray-200 bg-white px-5 py-2.5 flex items-center gap-2 overflow-x-auto">
          {recommendations.map((rec) => {
            const active = rec.id === current.id
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => setActiveRecommendationId(rec.id)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                  active
                    ? 'border-[#11796E] bg-[#E8F5F2] text-[#11796E]'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                )}
              >
                {rec.shortId || rec.id} • {rec.status === 'Approved Action' ? 'Approved' : rec.status === 'Rejected' ? 'Rejected' : 'Pending'}
              </button>
            )
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <RecommendationCard
            key={current?.id} recommendation={current}
            onDecision={handleRecommendationDecision}
          />
        </div>
      </DrawerContent>
      </aside>
    </div>
  )
}
