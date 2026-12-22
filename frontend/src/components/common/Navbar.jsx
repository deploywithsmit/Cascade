import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Menu, ShieldCheck, X } from 'lucide-react'
import { CascadeLogo } from '@/components/common/CascadeLogo'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  const handleSectionNav = (sectionId) => {
    setMobileOpen(false)
    if (location.pathname !== '/') {
      navigate(`/#${sectionId}`)
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
      }, 120)
      return
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white border-t-4 border-t-[#183958]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#11796E] rounded-lg">
          <CascadeLogo showSubtitle />
        </Link>

        <nav className="hidden lg:flex items-center gap-6" aria-label="Public navigation">
          <Link
            to="/"
            className={cn(
              'text-sm font-medium transition-colors',
              location.pathname === '/' ? 'text-[#11796E]' : 'text-gray-600 hover:text-gray-900'
            )}
          >
            Home
          </Link>
          <button
            type="button"
            onClick={() => handleSectionNav('about')}
            className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
          >
            About
          </button>
          <button
            type="button"
            onClick={() => handleSectionNav('how-it-works')}
            className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
          >
            How It Works
          </button>
          <Link
            to="/track"
            className={cn(
              'text-sm font-medium transition-colors',
              location.pathname === '/track' ? 'text-[#11796E]' : 'text-gray-600 hover:text-gray-900'
            )}
          >
            Track Complaint
          </Link>
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          <Button variant="outline" size="sm" asChild>
            <Link to="/gov/access">
              <ShieldCheck className="h-4 w-4 text-[#11796E]" />
              Gov Control Room
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/report">Report an Issue</Link>
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-gray-200 bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-2">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-gray-800 hover:bg-[#E8F5F2] hover:text-[#11796E]"
            >
              Home
            </Link>
            <button
              type="button"
              onClick={() => handleSectionNav('about')}
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-gray-800 hover:bg-[#E8F5F2] hover:text-[#11796E] cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleSectionNav('how-it-works')}
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-gray-800 hover:bg-[#E8F5F2] hover:text-[#11796E] cursor-pointer"
            >
              How It Works
            </button>
            <Link
              to="/track"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-gray-800 hover:bg-[#E8F5F2] hover:text-[#11796E]"
            >
              Track Complaint
            </Link>
            <div className="mt-2 flex flex-col gap-2 pt-2 border-t border-gray-100">
              <Button variant="outline" asChild className="w-full justify-center">
                <Link to="/gov/access" onClick={() => setMobileOpen(false)}>
                  <ShieldCheck className="h-4 w-4 text-[#11796E]" />
                  Gov Control Room
                </Link>
              </Button>
              <Button asChild className="w-full justify-center">
                <Link to="/report" onClick={() => setMobileOpen(false)}>
                  Report an Issue
                </Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
