import { apiClient } from '@/services/api'
import { mapComplaint } from '@/services/dashboard'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Clock, Layers, MapPin, Search, Sparkles } from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/common/StateFeedback'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/FormControls'
import { useCascade } from '@/context/useCascade'
import { formatDateTime } from '@/utils/formatters'

export function TrackComplaintPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { backendMode, complaints, clusters, recommendations } = useCascade()
  const live = backendMode === 'fastapi'
  const initialQuery = searchParams.get('id') || (live ? '' : 'CMP-2026-4812')
  const [query, setQuery] = useState(initialQuery)
  const sampleReport = live ? localStorage.getItem('last_report') : 'CMP-2026-4812'
  const sampleCluster = live ? localStorage.getItem('last_cluster') : 'CLU-WTR-104'

  const trimmed = query.trim().toLowerCase()

  const [lookup, setLookup] = useState(null)
  useEffect(() => {
    if (!live || !/^(cmp|clu)-[0-9]+$/.test(trimmed)) return
    let active = true
    const timer = setTimeout(async () => {
      try {
        const id = trimmed.slice(4)
        const report = trimmed.startsWith('cmp-') ? mapComplaint(await apiClient.get('/civic/complaints/' + id)) : null
        const cid = report ? report.clusterId?.slice(4) : id
        const group = cid && await apiClient.get('/civic/clusters/' + cid)
        const cluster = group && {id:'CLU-'+group.id,location:group.area,summary:group.category,reportCount:group.report_count,riskStatus:'Clustered'}
        const approved = cid && await apiClient.get('/api/clusters/'+cid+'/plan').catch(() => null)
        const plan = approved && {status:'Approved Action',reason:approved.explanation,recommendedAction:approved.combined_plan.map(s=>s.action.replaceAll('_',' ')).join(' · ')}
        if (active) setLookup({query:trimmed,report,cluster,plan})
      } catch(err) {
        if (active) setLookup({query:trimmed,error:err.message})
      }
    }, 250)
    return () => {active=false;clearTimeout(timer)}
  },[live,trimmed])
  const current = lookup?.query === trimmed ? lookup : null
  const matchedComplaint = live ? current?.report : complaints.find(c=>c.id.toLowerCase()===trimmed)
  const matchedCluster = live ? current?.cluster : clusters.find(c=>matchedComplaint ? c.id === matchedComplaint.clusterId : c.id.toLowerCase()===trimmed)
  const linkedPlan = live ? current?.plan : recommendations.find(r=>r.clusterId===matchedCluster?.id)
  const loadError = current?.error

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#11796E] hover:underline mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Track Complaint or Cluster</h1>
        <p className="mt-1 text-sm text-gray-600">
          Enter your Complaint ID (e.g. <span className="font-mono">{sampleReport || 'CMP-1'}</span>) or Cluster ID (e.g.{' '}
          <span className="font-mono">{sampleCluster || 'CLU-1'}</span>).
        </p>
      </div>

      <Card>
        <CardContent className="p-5">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter Reference ID or Cluster ID..."
                className="pl-9 font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="mint" size="sm" disabled={!sampleReport} onClick={() => setQuery(sampleReport || '')}>
                {sampleReport || 'No recent ID'}
              </Button>
              <Button type="button" variant="mint" size="sm" disabled={!sampleCluster} onClick={() => setQuery(sampleCluster || '')}>
                {sampleCluster || 'No recent cluster'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {!matchedComplaint && !matchedCluster ? (
        <EmptyState
          title={loadError || "No matching complaint or cluster found"}
          description="Check the Reference ID from your submission confirmation screen, or try one of the sample IDs above."
          actionLabel="Submit a New Complaint"
          onAction={() => navigate('/report')}
        />
      ) : (
        <Card>
          <CardHeader className="border-b border-gray-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono font-semibold text-[#11796E]">
                  {matchedComplaint ? matchedComplaint.id : matchedCluster.id}
                </p>
                <CardTitle className="mt-1">
                  {matchedComplaint ? matchedComplaint.location : matchedCluster.location}
                </CardTitle>
              </div>
              <StatusBadge
                status={matchedComplaint ? matchedComplaint.status : matchedCluster.riskStatus}
              />
            </div>
          </CardHeader>

          <CardContent className="p-6 space-y-5">
            {matchedComplaint && (
              <div className="space-y-3">
                <p className="text-sm text-gray-700 leading-relaxed">{matchedComplaint.description}</p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Submitted {formatDateTime(matchedComplaint.submittedAt)}
                  </span>
                  <StatusBadge status={matchedComplaint.category} showIcon={false} />
                </div>
              </div>
            )}

            {matchedCluster && (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-900">
                    <Layers className="h-4 w-4 text-[#11796E]" />
                    Cluster {matchedCluster.id}
                  </span>
                  <span className="text-xs font-bold text-[#11796E] tabular-nums">
                    {matchedCluster.reportCount} citizen reports merged
                  </span>
                </div>
                <p className="text-sm font-medium text-gray-800">{matchedCluster.summary}</p>
                <p className="flex items-center gap-1.5 text-xs text-gray-500">
                  <MapPin className="h-3.5 w-3.5 text-[#11796E]" />
                  {matchedCluster.location}
                </p>
              </div>
            )}

            {linkedPlan && (
              <div className="rounded-xl border border-[#11796E]/20 bg-[#E8F5F2]/70 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11796E]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Coordinated Resolution Status
                  </span>
                  <StatusBadge status={linkedPlan.status} />
                </div>
                <p className="text-sm font-medium text-gray-900">{linkedPlan.recommendedAction}</p>
                <p className="text-xs text-gray-600">{linkedPlan.reason}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
