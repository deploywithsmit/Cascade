import { CascadeLogo } from '@/components/common/CascadeLogo'
import { useState } from 'react'
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  Calendar,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  LayoutGrid,
  Droplets,
  GitFork,
  FileText,
  Layers,
  Bot,
  Settings,
  LogOut,
  Lock,
  ChevronRight,
} from 'lucide-react'
import { NotificationPanel } from '@/components/common/NotificationPanel'
import { Sidebar } from '@/components/common/Sidebar'
import { AIDrawer } from '@/components/dashboard/AIDrawer'
import { Button } from '@/components/ui/Button'
import { useCascade } from '@/context/useCascade'
import { formatTodayBanner } from '@/utils/formatters'

const links = [
  [
    'overview',
    'Overview',
    LayoutGrid,
    'Monitor city services and coordinate incident responses.',
  ],
  [
    'water',
    'Water',
    Droplets,
    'JalSankalp AI for reservoir forecasts and AquaPulse for pipeline leaks.',
  ],
  [
    'dependencies',
    'Dependencies',
    GitFork,
    'Explore how changes in one service affect others.',
  ],
  [
    'complaints',
    'Complaints',
    FileText,
    'Search citizen reports and review related issues.',
  ],
  [
    'operations',
    'Service plans',
    Layers,
    'Review proposed work and follow approved actions.',
  ],
  [
    'agents',
    'Agentic AI',
    Bot,
    'Inspect Agentic AI decisions, tool calls and activity.',
  ],
  [
    'settings',
    'Settings',
    Settings,
    'Manage connections and workspace preferences.',
  ],
]
const PAGE_TITLES = {
  '/gov/overview': 'Incident command centre',
  '/gov/operations': 'Service plans',
  '/gov/dependencies': 'Service dependencies',
  '/gov/complaints': 'Complaints & Clusters',
  '/gov/agents': 'Agentic AI Activity Monitor',
  '/gov/water': 'Dam & pipeline planning',
  '/gov/settings': 'System & API Settings',
}

export function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const {
    isGovAuthenticated,
    loadError,
    logoutGov,
    globalSearchQuery,
    setGlobalSearchQuery,
    setAiDrawerOpen,
    recommendations,
  } = useCascade()

  if (!isGovAuthenticated) {
    return (
      <Navigate
        to="/gov/access"
        replace
        state={{ from: location.pathname + location.search }}
      />
    )
  }

  const searchParams = new URLSearchParams(location.search)
  const isClustersTab =
    location.pathname === '/gov/complaints' &&
    searchParams.get('tab') === 'clusters'
  const heading = isClustersTab
    ? 'Complaint Clusters'
    : PAGE_TITLES[location.pathname] || 'Dashboard'
  const pendingRecCount = recommendations.filter(
    (r) => r.status === 'AI Proposed',
  ).length

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault()
    if (globalSearchQuery.trim() && location.pathname !== '/gov/complaints') {
      navigate('/gov/complaints')
    }
  }

  return (
    <div className="civic-workspace min-h-screen">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <header className="studio-head">
        <div className="studio-width flex items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2">
            <button
              className="lg:hidden p-2"
              onClick={() => setMobileOpen(true)}
              aria-label="Open sidebar navigation"
            >
              <Menu size={20} />
            </button>
            <Link to="/gov/overview">
              <CascadeLogo size="sm" />
            </Link>
          </div>
          <nav aria-label="Workspace" className="studio-tabs hidden lg:flex">
            {links.slice(0, 6).map(([key, label, Icon]) => (
              <Link
                key={key}
                aria-current={
                  location.pathname === '/gov/' + key ? 'page' : undefined
                }
                to={'/gov/' + key}
              >
                <Icon size={15} />
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              className="studio-icon"
              aria-label="Settings"
              title="Settings"
              to="/gov/settings"
            >
              <Settings size={17} />
            </Link>
            <NotificationPanel />
            <Link
              className="studio-icon hidden sm:flex"
              aria-label="Citizen portal"
              title="Citizen portal"
              to="/"
            >
              <LogOut size={16} />
            </Link>
            <button
              className="flex items-center gap-2 text-left"
              aria-label="Lock workspace"
              title="Lock workspace"
              onClick={() => {
                logoutGov()
                navigate('/gov/access')
              }}
            >
              <span className="studio-avatar">
                <ShieldCheck size={17} />
              </span>
              <span className="hidden xl:block text-xs font-semibold">
                Control officer
                <small className="block text-slate-500 font-normal">
                  Pune · Demo
                </small>
              </span>
              <Lock size={13} className="hidden xl:block text-slate-500" />
            </button>
          </div>
        </div>
      </header>
      <main className="studio-width py-6">
        <div className="flex gap-2 items-center text-xs text-slate-500 mb-3">
          <Link to="/gov/overview">Workspace</Link>
          <ChevronRight size={13} />
          <span className="text-slate-800">{heading}</span>
          <span className="ml-auto hidden sm:flex items-center gap-1">
            <Calendar size={13} />
            {formatTodayBanner()}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight">
              {heading}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {links.find(([key]) => location.pathname === '/gov/' + key)?.[3]}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <form
              onSubmit={handleGlobalSearchSubmit}
              className="relative hidden md:block"
            >
              <Search
                className="absolute left-3 top-2.5 text-slate-500"
                size={15}
              />
              <input
                type="search"
                className="studio-search"
                aria-label="Search complaints"
                placeholder="Search complaints"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
              />
            </form>
            <Button
              size="sm"
              onClick={() => setAiDrawerOpen(true)}
              className="studio-primary"
            >
              <Sparkles size={15} />
              AI plans {pendingRecCount > 0 && <span>({pendingRecCount})</span>}
            </Button>
          </div>
        </div>
        {loadError && (
          <p role="alert" className="text-sm text-red-600">
            {loadError}
          </p>
        )}
        <Outlet />
      </main>

      {/* Screen 8: Global Interactive AI Recommendation Drawer */}
      <AIDrawer />
    </div>
  )
}
