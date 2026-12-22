import {Command} from '@/pages/gov/Command'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { CascadeProvider } from '@/context/CascadeContext'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { PublicLayout } from '@/layouts/PublicLayout'
import { AgentActivityPage } from '@/pages/gov/AgentActivityPage'
import { ComplaintsClustersPage } from '@/pages/gov/ComplaintsClustersPage'
import { WaterPage } from '@/pages/gov/WaterPage'
import { DependencyMapPage } from '@/pages/gov/DependencyMapPage'
import { GovAccessPage } from '@/pages/gov/GovAccessPage'
import { OverviewDashboard } from '@/pages/gov/OverviewDashboard'
import { SettingsPage } from '@/pages/gov/SettingsPage'
import { ComplaintResultPage } from '@/pages/public/ComplaintResultPage'
import { LandingPage } from '@/pages/public/LandingPage'
import { OtpVerificationPage } from '@/pages/public/OtpVerificationPage'
import { ReportComplaintPage } from '@/pages/public/ReportComplaintPage'
import { TrackComplaintPage } from '@/pages/public/TrackComplaintPage'

function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F3F4F6] px-4">
      <div className="max-w-md w-full rounded-2xl border border-gray-200 bg-white p-8 text-center space-y-4 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-[#11796E]">404 Route</p>
        <h1 className="text-2xl font-bold text-gray-900">Page Not Found</h1>
        <p className="text-sm text-gray-600">
          The requested CASCADE route does not exist. Return to the citizen portal or official
          control room.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button asChild>
            <Link to="/">Public Home</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/gov/access">Gov Control Room</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <CascadeProvider>
        <Routes>
          {/* Public Citizen Portal (Screens 1 - 4 + Track) */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/report" element={<ReportComplaintPage />} />
            <Route path="/report/verify-otp" element={<OtpVerificationPage />} />
            <Route path="/report/result" element={<ComplaintResultPage />} />
            <Route path="/track" element={<TrackComplaintPage />} />
          </Route>

          {/* Government Access Page (Screen 5) */}
          <Route path="/gov/access" element={<GovAccessPage />} />

          {/* Government Operations Control Room (Screens 6 - 11 + Settings) */}
          <Route path="/gov" element={<DashboardLayout />}>
            <Route index element={<Navigate to="/gov/overview" replace />} />
            <Route path="overview" element={<Command />} />
            <Route path="operations" element={<OverviewDashboard />} />
            <Route path="dependencies" element={<DependencyMapPage />} />
            <Route path="complaints" element={<ComplaintsClustersPage />} />
            <Route path="agents" element={<AgentActivityPage />} />
            <Route path="water" element={<WaterPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </CascadeProvider>
    </BrowserRouter>
  )
}
