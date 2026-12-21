import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { OtpVerificationCard } from '@/components/public/OtpVerificationCard'
import { useCascade } from '@/context/useCascade'
import { cascadeService } from '@/services/cascadeService'

export function OtpVerificationPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    clusters,
    sessionSubmissionCount,
    rateLimitThreshold,
    registerSubmittedComplaint,
  } = useCascade()

  const pendingComplaint = location.state?.pendingComplaint || null
  const [submitting, setSubmitting] = useState(false)

  const finalizeComplaint = async (verified) => {
    if (!pendingComplaint) return
    setSubmitting(true)
    try {
      const payload = { ...pendingComplaint, phoneVerified: verified }
      const result = await cascadeService.submitPublicComplaint(payload, {
        existingClusters: clusters,
        submissionCount: sessionSubmissionCount,
        rateLimitThreshold,
      })
      registerSubmittedComplaint(result)
      navigate('/report/result', { state: { result } })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div>
        <Link
          to="/report"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#11796E] hover:underline mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Complaint Form
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Phone Verification</h1>
        <p className="mt-1 text-sm text-gray-600">
          Optional verification step. Skipping verification will still submit your report normally.
        </p>
      </div>

      <OtpVerificationCard
        phoneNumber={pendingComplaint?.phone || '9876543210'}
        submittingAfterVerify={submitting}
        onVerified={() => {
          if (pendingComplaint) {
            setTimeout(() => finalizeComplaint(true), 600)
          }
        }}
        onSkip={() => {
          if (pendingComplaint) {
            finalizeComplaint(false)
          } else {
            navigate('/report')
          }
        }}
      />
    </div>
  )
}
