import { useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Calendar, Menu, Search, ShieldCheck, Sparkles } from 'lucide-react'
import { NotificationPanel } from '@/components/common/NotificationPanel'
import { Sidebar } from '@/components/common/Sidebar'
import { AIDrawer } from '@/components/dashboard/AIDrawer'
import { Button } from '@/components/ui/Button'
import { useCascade } from '@/context/useCascade'
import { formatTodayBanner } from '@/utils/formatters'

const PAGE_TITLES = {
  '/gov/overview': 'Operations Overview',
  '/gov/dependencies': 'Live Dependency Map',
  '/gov/complaints': 'Complaints & Clusters',
  '/gov/agents': 'AI Agent Activity Monitor',
  '/gov/costs': 'AI Compute Cost Ledger',
  '/gov/settings': 'System & API Settings',
}

export function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const {
    isGovAuthenticated,
    globalSearchQuery,
    setGlobalSearchQuery,
    setAiDrawerOpen,
    recommendations,
  } = useCascade()

  if (!isGovAuthenticated) {
    return <Navigate to="/gov/access" replace state={{ from: location.pathname + location.search }} />
  }

  const searchParams = new URLSearchParams(location.search)
  const isClustersTab = location.pathname === '/gov/complaints' && searchParams.get('tab') === 'clusters'
  const heading = isClustersTab ? 'Complaint Clusters' : PAGE_TITLES[location.pathname] || 'Dashboard'
  const pendingRecCount = recommendations.filter((r) => r.status === 'AI Proposed').length

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault()
    if (globalSearchQuery.trim() && location.pathname !== '/gov/complaints') {
      navigate('/gov/complaints')
    }
  }

  return (
    <div className="min-h-screen flex bg-[#F3F4F6] text-gray-900">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open sidebar navigation"
              className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-gray-900 truncate">{heading}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Search bar */}
            <form onSubmit={handleGlobalSearchSubmit} className="hidden md:block relative w-56 lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search ID, location, cluster..."
                aria-label="Search dashboard records"
                className="h-9 w-full rounded-lg border border-gray-200 bg-gray-50 pl-9 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-[#11796E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#11796E]/20"
              />
            </form>

            {/* Quick AI Drawer trigger */}
            <Button
              variant="mint"
              size="sm"
              onClick={() => setAiDrawerOpen(true)}
              className="hidden sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#11796E]" />
              <span>AI Plans</span>
              {pendingRecCount > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#11796E] px-1 text-[10px] font-bold text-white tabular-nums">
                  {pendingRecCount}
                </span>
              )}
            </Button>

            {/* Date indicator */}
            <div className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-600">
              <Calendar className="h-3.5 w-3.5 text-[#11796E]" />
              <span>{formatTodayBanner()}</span>
            </div>

            <NotificationPanel />

            {/* Government official profile indicator */}
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#11796E] text-white">
                <ShieldCheck className="h-3.5 w-3.5" />
              </div>
              <div className="leading-tight hidden md:block">
                <p className="text-xs font-semibold text-gray-900">Control Officer</p>
                <p className="text-[10px] text-gray-500">Municipal Ops</p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Screen 8: Global Interactive AI Recommendation Drawer */}
      <AIDrawer />
    </div>
  )
}
