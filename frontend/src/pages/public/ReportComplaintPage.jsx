import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Info, PhoneCall, ShieldCheck } from 'lucide-react'
import { ComplaintForm } from '@/components/public/ComplaintForm'
import { Card, CardContent } from '@/components/ui/Card'
import { useCascade } from '@/context/useCascade'

export function ReportComplaintPage() {
  const [searchParams] = useSearchParams()
  const initialCategory = searchParams.get('category') || ''
  const { backendMode, sessionSubmissionCount, rateLimitThreshold } = useCascade()

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#11796E] hover:underline mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to CASCADE Home
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Report a City Issue</h1>
          <p className="mt-1 text-sm text-gray-600">
            Submit Traffic, Water, or Civic concerns directly. No account registration required.
          </p>
        </div>

        <div className="text-xs text-gray-500 rounded-lg border border-gray-200 bg-white px-3 py-2">
          This session: <strong className="text-gray-900 tabular-nums">{sessionSubmissionCount}</strong> · Limit {' '}
          <span className="tabular-nums">{rateLimitThreshold}</span> {backendMode === 'fastapi' ? 'per rolling hour' : 'limit'}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8">
          <ComplaintForm key={initialCategory} initialCategory={initialCategory} />
        </div>

        <div className="lg:col-span-4 space-y-4">
          <Card>
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <ShieldCheck className="h-4 w-4 text-[#11796E]" />
                How Your Report Is Processed
              </div>
              <ol className="space-y-2.5 text-xs text-gray-600 list-decimal list-inside leading-relaxed">
                <li>
                  <strong>Civic Agentic AI</strong> reviews existing reports when a plan is requested
                  and groups duplicates into one priority cluster.
                </li>
                <li>
                  <strong>Water Agentic AI &amp; Traffic Agentic AI</strong> analyze whether repair work affects
                  nearby road lanes.
                </li>
                <li>
                  <strong>Coordinator Agentic AI</strong> proposes the least disruptive window for city
                  officials to approve.
                </li>
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <PhoneCall className="h-4 w-4 text-[#11796E]" />
                Optional OTP Verification
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                Adding a mobile number and verifying via OTP is completely optional. You can preview
                the dedicated OTP verification step anytime.
              </p>
              <Link
                to="/report/verify-otp"
                className="inline-flex text-xs font-semibold text-[#11796E] hover:underline"
              >
                Preview OTP Verification Screen →
              </Link>
            </CardContent>
          </Card>

          <div className="rounded-xl border border-[#11796E]/20 bg-[#E8F5F2] p-4 flex items-start gap-2.5 text-xs text-[#0D5F56]">
            <Info className="h-4 w-4 shrink-0 text-[#11796E] mt-0.5" />
            <span>
              Tip: Try submitting a <strong>Water</strong> report at{' '}
              <strong>MG Road Junction, Sector 14</strong> to trigger live duplicate cluster
              detection.
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
