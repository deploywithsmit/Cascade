import { useCascade } from '@/context/useCascade'
import { Link } from 'react-router-dom'
import { CascadeLogo } from '@/components/common/CascadeLogo'

export function Footer() {
  const {backendMode} = useCascade()
  return (
    <footer className="border-t border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <CascadeLogo showSubtitle />
            <p className="max-w-md text-sm text-gray-600 leading-relaxed">
              Fix One Problem Without Breaking Another. CASCADE connects Traffic Management, Water
              Management, and Civic Complaints using multi-agent dependency analysis.
            </p>
            <p className="text-xs text-gray-500">
              {backendMode === 'fastapi' ? 'Reports are saved on the civic service. OTP delivery is simulated and planning requires officer review.' : 'Demo mode uses simulated municipal records.'}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-900">
              Citizen Services
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-gray-600">
              <li>
                <Link to="/" className="hover:text-[#11796E] transition-colors">
                  Public Portal Home
                </Link>
              </li>
              <li>
                <Link to="/report" className="hover:text-[#11796E] transition-colors">
                  Report an Issue (No Login)
                </Link>
              </li>
              <li>
                <Link to="/report/verify-otp" className="hover:text-[#11796E] transition-colors">
                  Optional Phone OTP Check
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-[#11796E] transition-colors">
                  Track Complaint Status
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-900">
              Municipal Operations
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-gray-600">
              <li>
                <Link to="/gov/access" className="hover:text-[#11796E] transition-colors">
                  Government Control Room
                </Link>
              </li>
              <li>
                <Link to="/gov/dependencies" className="hover:text-[#11796E] transition-colors">
                  Live Dependency Map
                </Link>
              </li>
              <li>
                <Link to="/gov/agents" className="hover:text-[#11796E] transition-colors">
                  Agentic AI Monitor
                </Link>
              </li>
              <li>
                <Link to="/gov/water" className="hover:text-[#11796E] transition-colors">
                  Water planning
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-t border-gray-100 pt-6 text-xs text-gray-500">
          <span>© 2026 CASCADE — Agentic Urban Dependency Engine. Smart City Operations Prototype.</span>
          <span>Traffic • Water • Civic Complaints</span>
        </div>
      </div>
    </footer>
  )
}
