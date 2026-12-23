import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  IndianRupee,
  Layers,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/FormControls'
import { cn } from '@/utils/cn'
import { formatINR } from '@/utils/formatters'

export function RecommendationCard({ recommendation, onDecision }) {
  const [note, setNote] = useState('')
  const [showRejectNote, setShowRejectNote] = useState(false)

  const [reviewError,setReviewError] = useState('')
  const [saving,setSaving] = useState(false)
  async function save(decision){
    setSaving(true)
    setReviewError('')
    try { await onDecision(recommendation.id,decision,note) }
    catch(error){setReviewError(error.message)}
    finally {setSaving(false)}
  }
  if (!recommendation) return <p className="text-sm text-gray-600">Open an active cluster in Complaints &amp; Clusters and choose Plan response to request a recommendation.</p>

  const isProposed = recommendation.status === 'AI Proposed'
  const isApproved = recommendation.status === 'Approved Action'
  const isRejected = recommendation.status === 'Rejected'

  return (
    <div className="space-y-5">
      {/* Clear distinction between AI Recommendation vs Approved Action */}
      <div
        className={cn(
          'rounded-xl border p-3.5 flex items-start justify-between gap-3',
          isApproved
            ? 'border-[#11796E] bg-[#11796E] text-white'
            : isRejected
              ? 'border-[#DC2626]/30 bg-[#FEF2F2] text-gray-900'
              : 'border-[#11796E]/25 bg-[#E8F5F2] text-gray-900'
        )}
      >
        <div className="flex items-start gap-2.5">
          {isApproved ? (
            <ShieldCheck className="h-5 w-5 shrink-0 text-white mt-0.5" />
          ) : isRejected ? (
            <XCircle className="h-5 w-5 shrink-0 text-[#DC2626] mt-0.5" />
          ) : (
            <Sparkles className="h-5 w-5 shrink-0 text-[#11796E] mt-0.5" />
          )}
          <div>
            <p
              className={cn(
                'text-[11px] font-bold uppercase tracking-wider',
                isApproved ? 'text-[#E8F5F2]' : isRejected ? 'text-[#DC2626]' : 'text-[#11796E]'
              )}
            >
              {isApproved
                ? 'Official approval recorded'
                : isRejected
                  ? 'Rejected Proposal (Awaiting Re-Plan)'
                  : 'AI Recommendation — Pending Official Sign-Off'}
            </p>
            <p className={cn('text-sm font-semibold mt-0.5', isApproved ? 'text-white' : 'text-gray-900')}>
              {recommendation.title}
            </p>
          </div>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0',
            isApproved
              ? 'bg-white text-[#11796E]'
              : isRejected
                ? 'bg-[#DC2626] text-white'
                : 'bg-white text-[#11796E] border border-[#11796E]/20'
          )}
        >
          {recommendation.shortId || recommendation.id}
        </span>
      </div>

      {/* Recommended Action */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            Recommended Action
          </span>
          <StatusBadge status={isApproved ? 'Mitigated' : recommendation.riskLevel} />
        </div>
        <p className="text-sm font-semibold text-gray-900 leading-snug">
          {recommendation.recommendedAction}
        </p>
        {recommendation.scopeWarning && <p role="alert" className="font-semibold text-amber-800">{recommendation.scopeWarning}</p>}
        <p className="text-xs text-gray-600 leading-relaxed">{recommendation.reason}</p>
        {recommendation.mailStatus && <p role="status">Department email · {recommendation.mailStatus}</p>}
        {!isApproved && !isRejected && !recommendation.scopeWarning && recommendation.emailDepartments?.length > 0 &&
          <p className="text-sm font-semibold text-teal-800">Approval will email {recommendation.emailDepartments.join(' and ')}.</p>}

        {/* Affected Services */}
        <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-gray-500 mr-1">Affected Services:</span>
          {recommendation.affectedServices.map((svc) => (
            <Badge key={svc} variant="teal">
              {svc}
            </Badge>
          ))}
        </div>
      </div>

      {/* Predicted Impact Summary */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-700">
          Predicted Impact Summary
        </h4>
        <div className="grid grid-cols-1 gap-2 text-xs">
          <div className="flex items-start gap-2 rounded-lg bg-white border border-gray-200 p-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#11796E] mt-0.5" />
            <div>
              <span className="font-semibold text-gray-900">Traffic Corridor: </span>
              <span className="text-gray-600">{recommendation.predictedImpact.trafficDelayChange}</span>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg bg-white border border-gray-200 p-2.5">
            <Layers className="h-4 w-4 shrink-0 text-[#11796E] mt-0.5" />
            <div>
              <span className="font-semibold text-gray-900">Civic SLA Protection: </span>
              <span className="text-gray-600">{recommendation.predictedImpact.civicSlaImpact}</span>
            </div>
          </div>
          {recommendation.predictedImpact.waterRestoration && <div className="flex items-start gap-2 rounded-lg bg-white border border-gray-200 p-2.5">
            <Clock className="h-4 w-4 shrink-0 text-[#11796E] mt-0.5" />
            <div>
              <span className="font-semibold text-gray-900">Water Restoration: </span>
              <span className="text-gray-600">{recommendation.predictedImpact.waterRestoration}</span>
            </div>
          </div>}
        </div>
      </div>

      {/* Alternative Time Slots Comparison */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-700">
          Alternative Time Slots &amp; Plan Comparison
        </h4>
        <div className="space-y-2">
          {recommendation.alternativeTimeSlots.map((slot) => (
            <div
              key={slot.id}
              className={cn(
                'rounded-xl border p-3 text-xs transition-colors',
                slot.recommended
                  ? 'border-[#11796E]/40 bg-[#E8F5F2]/60'
                  : 'border-gray-200 bg-white'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-gray-900">{slot.label}</p>
                <StatusBadge status={slot.risk} showIcon={false} />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-gray-600">
                <span>{slot.commuterDelay}</span>
                <span className="font-semibold text-gray-900 tabular-nums">
                  Est. Impact: {formatINR(slot.estimatedDisruptionCost)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cost Comparison */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
            <IndianRupee className="h-3.5 w-3.5 text-[#11796E]" />
            Cost Comparison (Simulated Estimate)
          </h4>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1 text-center">
          <div className="rounded-lg border border-[#DC2626]/20 bg-[#FEF2F2]/50 p-2.5">
            <p className="text-[11px] text-gray-500">Uncoordinated</p>
            <p className="mt-0.5 text-sm font-bold text-[#DC2626] tabular-nums">
              {formatINR(recommendation.costComparison.uncoordinatedCost)}
            </p>
          </div>
          <div className="rounded-lg border border-[#11796E]/25 bg-[#E8F5F2]/60 p-2.5">
            <p className="text-[11px] text-gray-500">Planned disruption</p>
            <p className="mt-0.5 text-sm font-bold text-[#11796E] tabular-nums">
              {formatINR(recommendation.costComparison.recommendedCost)}
            </p>
          </div>
        </div>
      </div>

      {/* Why This Recommendation */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-700">
          Why This Recommendation
        </h4>
        <ul className="space-y-1.5 text-xs text-gray-600 list-disc pl-4 leading-relaxed">
          {recommendation.whyExplanation.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </div>

      {/* Official Action Controls */}
      {isProposed ? (
        <div className="space-y-3 pt-1">
          {showRejectNote && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-700">
                Optional Rejection Reason (sent back to Coordinator Agentic AI)
              </label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Crew overtime unavailable Thursday night; propose Saturday dawn..."
                className="min-h-[72px] text-xs"
              />
            </div>
          )}

          {reviewError && <p role="alert" className="text-red-600">{reviewError}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              disabled={saving || !!recommendation.scopeWarning} onClick={() => save('approve')}
              className="w-full"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve Plan
            </Button>
            {!showRejectNote ? (
              <Button
                type="button"
                variant="dangerOutline"
                onClick={() => setShowRejectNote(true)}
                className="w-full"
              >
                <AlertTriangle className="h-4 w-4" />
                Reject Plan
              </Button>
            ) : (
              <Button
                type="button"
                variant="danger" disabled={saving}
                onClick={() => {
                  save('reject')
                  setShowRejectNote(false)
                }}
                className="w-full"
              >
                Confirm Reject
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600 flex items-center justify-between gap-2">
          <span>
            Decision recorded as <strong>{recommendation.status}</strong>.
            {recommendation.decisionNote ? ` Note: "${recommendation.decisionNote}"` : ''}
          </span>
        </div>
      )}
    </div>
  )
}
