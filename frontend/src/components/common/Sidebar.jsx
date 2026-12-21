import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Bot,
  FileText,
  GitFork,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Settings,
  X,
} from 'lucide-react'
import { CascadeLogo } from '@/components/common/CascadeLogo'
import { useCascade } from '@/context/useCascade'
import { cn } from '@/utils/cn'

const NAV_ITEMS = [
  { label: 'Overview', path: '/gov/overview', icon: LayoutDashboard, key: 'overview' },
  { label: 'Dependency Map', path: '/gov/dependencies', icon: GitFork, key: 'dependencies' },
  { label: 'Complaints', path: '/gov/complaints', icon: FileText, key: 'complaints' },
  { label: 'Clusters', path: '/gov/complaints?tab=clusters', icon: Layers, key: 'clusters' },
  { label: 'AI Agents', path: '/gov/agents', icon: Bot, key: 'agents' },
  { label: 'Cost Ledger', path: '/gov/costs', icon: IndianRupee, key: 'costs' },
  { label: 'Settings', path: '/gov/settings', icon: Settings, key: 'settings' },
]

export function Sidebar({ mobileOpen, onCloseMobile }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { logoutGov, activeCascadesCount } = useCascade()

  const searchParams = new URLSearchParams(location.search)
  const activeTab = searchParams.get('tab')

  const isActive = (key) => {
    if (key === 'overview') return location.pathname === '/gov/overview'
    if (key === 'dependencies') return location.pathname === '/gov/dependencies'
    if (key === 'complaints') return location.pathname === '/gov/complaints' && activeTab !== 'clusters'
    if (key === 'clusters') return location.pathname === '/gov/complaints' && activeTab === 'clusters'
    if (key === 'agents') return location.pathname === '/gov/agents'
    if (key === 'costs') return location.pathname === '/gov/costs'
    if (key === 'settings') return location.pathname === '/gov/settings'
    return false
  }

  const handleLock = () => {
    logoutGov()
    onCloseMobile?.()
    navigate('/gov/access')
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-gray-200">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-gray-200 px-5">
          <Link to="/gov/overview" onClick={onCloseMobile}>
            <CascadeLogo size="sm" showSubtitle />
          </Link>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="lg:hidden rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="px-3 pt-4">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Control Room
          </p>
          <nav className="space-y-1" aria-label="Government dashboard navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const active = isActive(item.key)
              return (
                <Link
                  key={item.key}
                  to={item.path}
                  onClick={onCloseMobile}
                  className={cn(
                    'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-[#E8F5F2] text-[#11796E] border border-[#11796E]/15'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 border border-transparent'
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-[#11796E]' : 'text-gray-400')} />
                    <span>{item.label}</span>
                  </span>
                  {item.key === 'dependencies' && activeCascadesCount > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[11px] font-semibold text-white tabular-nums">
                      {activeCascadesCount}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>
        </div>
      </div>

      <div className="border-t border-gray-200 p-3 space-y-1">
        <Link
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5 text-gray-400" />
          Public Citizen Portal
        </Link>
        <button
          type="button"
          onClick={handleLock}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-gray-600 hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors cursor-pointer"
        >
          <Lock className="h-3.5 w-3.5" />
          Lock Control Room
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop / Tablet permanent sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-gray-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
