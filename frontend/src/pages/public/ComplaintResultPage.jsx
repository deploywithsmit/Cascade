import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Layers,
  MapPin,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { useCascade } from '@/context/useCascade'

const SAMPLE_PREVIEW_STATES = {
  NEW_COMPLAINT: {
    outcome: 'NEW_COMPLAINT',
    complaintId: 'CMP-2026-4835',
    clusterId: 'CLU-TRF-321',
    payload: {
      location: 'Indira Nagar Cross, Ward 8',
      category: 'Traffic',
      description: 'Main north-south traffic signal blinking amber only since 08:15 AM.',
      phoneVerified: true,
    },
  },
  DUPLICATE_CLUSTER: {
    outcome: 'DUPLICATE_CLUSTER',
    complaintId: 'CMP-2026-4836',
    cluster: {
      id: 'CLU-WTR-104',
      location: 'MG Road Junction, Sector 14',
      category: 'Water',
      summary: '400mm main pipeline leakage & Sector 14 pressure drop',
      reportCount: 15,
    },
    payload: {
      location: 'MG Road Junction, Sector 14',
      category: 'Water',
      phoneVerified: false,
    },
  },
  RATE_LIMITED: {
    outcome: 'RATE_LIMITED',
    message:
      'To keep our citizen reporting channel responsive for everyone, temporary submissions from this browser session are capped. Please wait a few minutes before submitting again.',
    retryAfterMinutes: 15,
  },
}

export function ComplaintResultPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { backendMode, lastSubmissionResult, setSessionSubmissionCount } = useCascade()
  const [previewOverride, setPreviewOverride] = useState(null)

  const activeResult =
    previewOverride ||
    location.state?.result ||
    lastSubmissionResult ||
    (backendMode === 'simulated' ? SAMPLE_PREVIEW_STATES.NEW_COMPLAINT : null)

  if (!activeResult) return <Link to="/report">Submit a complaint to get a tracking ID</Link>

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      {/* State A: New Complaint Success */}
      {activeResult.outcome === 'NEW_COMPLAINT' && (
        <Card className="border-[#11796E]/25 shadow-sm overflow-hidden">
          <div className="border-b border-[#11796E]/15 bg-[#E8F5F2] px-6 py-5 flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#11796E] text-white">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <Badge variant="solidTeal">New Complaint Logged</Badge>
              <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-gray-900">
                Your Complaint Has Been Submitted
              </h1>
            </div>
          </div>

          <CardContent className="p-6 space-y-6">
            <p className="text-sm text-gray-600 leading-relaxed">
              Thank you for helping keep your city resilient. The Civic Agentic AI has created a new
              tracking record and queued it for cross-service dependency analysis.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Complaint Reference ID
                </p>
                <p className="mt-1 text-lg font-bold text-[#11796E] font-mono">
                  {activeResult.complaintId}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Service Category
                </p>
                <div className="mt-1.5">
                  <StatusBadge status={activeResult.payload?.category || 'Civic'} />
                </div>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Submitted Location
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-gray-900">
                  <MapPin className="h-4 w-4 text-[#11796E] shrink-0" />
                  {activeResult.payload?.location}
                </p>
              </div>
              {activeResult.payload?.phoneVerified && (
                <div className="sm:col-span-2 flex items-center gap-1.5 text-xs font-medium text-[#11796E]">
                  <ShieldCheck className="h-4 w-4" />
                  Mobile number verified via OTP.
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                onClick={() => navigate(`/track?id=${encodeURIComponent(activeResult.complaintId)}`)}
              >
                <Search className="h-4 w-4" />
                Track Complaint Status
              </Button>
              <Button variant="outline" asChild>
                <Link to="/report">Submit Another Issue</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* State B: Duplicate Complaint Detected */}
      {activeResult.outcome === 'DUPLICATE_CLUSTER' && (
        <Card className="border-[#11796E]/30 shadow-sm overflow-hidden">
          <div className="border-b border-[#11796E]/15 bg-[#E8F5F2] px-6 py-5 flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#11796E] text-white">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <Badge variant="teal">Duplicate Complaint Detected</Badge>
              <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-gray-900">
                Your Report Joined an Active Issue Cluster
              </h1>
            </div>
          </div>

          <CardContent className="p-6 space-y-6">
            <p className="text-sm text-gray-600 leading-relaxed">
              Citizens nearby have already reported this problem. Rather than creating a fragmented
              ticket, our Civic Agentic AI linked your submission (
              <span className="font-mono font-semibold text-gray-900">{activeResult.complaintId}</span>
              ) to the existing cluster to boost its dispatch priority.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Existing Cluster ID
                </p>
                <p className="mt-1 text-base font-bold text-[#11796E] font-mono">
                  {activeResult.cluster?.id}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Updated Report Count
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900 tabular-nums">
                  {activeResult.cluster?.reportCount} reports
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Category
                </p>
                <div className="mt-1.5">
                  <StatusBadge status={activeResult.cluster?.category || 'Water'} />
                </div>
              </div>
              <div className="sm:col-span-3 border-t border-gray-200 pt-3">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Existing Issue Information
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900">
                  {activeResult.cluster?.summary}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-600">
                  <MapPin className="h-3.5 w-3.5 text-[#11796E]" />
                  {activeResult.cluster?.location}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                onClick={() =>
                  navigate(`/track?id=${encodeURIComponent(activeResult.cluster?.id || '')}`)
                }
              >
                <Search className="h-4 w-4" />
                Track Cluster Progress
              </Button>
              <Button variant="outline" asChild>
                <Link to="/report">Report a Different Issue</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* State C: Rate-Limit Warning */}
      {activeResult.outcome === 'RATE_LIMITED' && (
        <Card className="border-[#DC2626]/30 shadow-sm overflow-hidden">
          <div className="border-b border-[#DC2626]/20 bg-[#FEF2F2] px-6 py-5 flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#DC2626] text-white">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <Badge variant="red">Submission Limit Reached</Badge>
              <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-gray-900">
                Please Pause Before Submitting Again
              </h1>
            </div>
          </div>

          <CardContent className="p-6 space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-[#DC2626]/20 bg-[#FEF2F2]/50 p-4 text-sm text-gray-700 leading-relaxed">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#DC2626] mt-0.5" />
              <div>
                <p className="font-semibold text-gray-900">Temporary Citizen Rate-Limit Protection</p>
                <p className="mt-1">
                  {activeResult.message ||
                    'You have reached the maximum number of complaint submissions allowed in this short window.'}
                </p>
                <p className="mt-2 text-xs font-medium text-[#DC2626]">
                  Recommended wait time: ~{activeResult.retryAfterMinutes || 15} minutes
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button asChild variant="outline">
                <Link to="/track">
                  Track Existing Complaint
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="mint"
                onClick={() => {
                  setSessionSubmissionCount(0)
                  navigate('/report')
                }}
              >
                <RotateCcw className="h-4 w-4" />
                {backendMode === 'simulated' ? 'Reset Demo Rate Limit' : 'Return to Report'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Demo State Switcher for Evaluators */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-medium text-gray-500">
            Demo Preview — Inspect All Screen 4 Result States:
          </span>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={activeResult.outcome === 'NEW_COMPLAINT' ? 'default' : 'outline'}
              onClick={() => setPreviewOverride(SAMPLE_PREVIEW_STATES.NEW_COMPLAINT)}
            >
              New Complaint
            </Button>
            <Button
              size="sm"
              variant={activeResult.outcome === 'DUPLICATE_CLUSTER' ? 'default' : 'outline'}
              onClick={() => setPreviewOverride(SAMPLE_PREVIEW_STATES.DUPLICATE_CLUSTER)}
            >
              Duplicate Cluster
            </Button>
            <Button
              size="sm"
              variant={activeResult.outcome === 'RATE_LIMITED' ? 'danger' : 'outline'}
              onClick={() => setPreviewOverride(SAMPLE_PREVIEW_STATES.RATE_LIMITED)}
            >
              Rate-Limit Warning
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
