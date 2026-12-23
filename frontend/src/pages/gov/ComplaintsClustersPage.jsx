import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Calendar, CheckCircle2, Layers, MapPin, ShieldCheck } from 'lucide-react'
import { FilterDropdown } from '@/components/common/FilterDropdown'
import { PlanForm } from '@/components/dashboard/PlanForm'
function PinLink({ pin }) {
  return <a className="text-teal-800 underline" target="_blank" rel="noreferrer"
    href={`https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}`}>Open issue pin in Google Maps</a>
}
import { apiClient } from '@/services/api'
import { Modal } from '@/components/common/Modal'
import { SearchBar } from '@/components/common/SearchBar'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ClusterTable } from '@/components/dashboard/ClusterTable'
import { ComplaintTable } from '@/components/dashboard/ComplaintTable'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs'
import { useCascade } from '@/context/useCascade'
import { formatDateTime } from '@/utils/formatters'

const CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'Traffic', label: 'Traffic' },
  { value: 'Water', label: 'Water' },
  { value: 'Civic', label: 'Civic Complaints' },
]

const DATE_OPTIONS = [
  { value: 'ALL', label: 'All Dates' },
  { value: 'TODAY', label: 'Today' },
  { value: 'LAST_7', label: 'Last 7 Days' },
  { value: 'LAST_30', label: 'Last 30 Days' },
]

export function ComplaintsClustersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    backendMode, complaints,
    clusters,
    updateComplaintStatus,
    globalSearchQuery,
    setGlobalSearchQuery,
  } = useCascade()

  const [detailError,setDetailError] = useState('')
  const [memberIds,setMemberIds] = useState(null)
  const live = backendMode==='fastapi'
  async function showCluster(cluster){
    setDetailError('')
    setMemberIds(null)
    setSelectedCluster(cluster)
    if(!live) return
    try {
      const response=await apiClient.get('/civic/clusters/'+cluster.number+'/complaints')
      setMemberIds({cluster:cluster.id,ids:response.complaints.map(c=>'CMP-'+c.id)})
    } catch(error){setDetailError(error.message)}
  }
  const activeTab = searchParams.get('tab') === 'clusters' ? 'clusters' : 'complaints'
  const highlightedClusterId = searchParams.get('highlight') || ''

  const [localSearch, setLocalSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [refNow] = useState(() => Date.now())
  const [dateFilter, setDateFilter] = useState('ALL')
  const [selectedComplaint, setSelectedComplaint] = useState(null)
  const [selectedCluster, setSelectedCluster] = useState(null)

  const effectiveSearch = (localSearch || globalSearchQuery).trim().toLowerCase()

  const handleTabChange = (val) => {
    setSearchParams(val === 'clusters' ? { tab: 'clusters' } : {})
  }

  const resetFilters = () => {
    setLocalSearch('')
    setGlobalSearchQuery('')
    setCategoryFilter('ALL')
    setDateFilter('ALL')
  }

  const filteredComplaints = useMemo(() => {

    return complaints.filter((c) => {
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false

      if (dateFilter !== 'ALL') {
        const subTime = new Date(c.submittedAt).getTime()
        const diffDays = (refNow - subTime) / (1000 * 60 * 60 * 24)
        if (dateFilter === 'TODAY') {
          const todayIso = new Date().toISOString().slice(0, 10)
          if (!c.submittedAt.startsWith(todayIso)) return false
        }
        if (dateFilter === 'LAST_7' && diffDays > 7) return false
        if (dateFilter === 'LAST_30' && diffDays > 30) return false
      }

      if (effectiveSearch) {
        const hay = `${c.id} ${c.location} ${c.description} ${c.clusterId || ''}`.toLowerCase()
        if (!hay.includes(effectiveSearch)) return false
      }
      return true
    })
  }, [complaints, categoryFilter, dateFilter, effectiveSearch, refNow])

  const filteredClusters = useMemo(() => {
    return clusters.filter((cl) => {
      if (categoryFilter !== 'ALL' && cl.category !== categoryFilter) return false
      if (effectiveSearch) {
        const hay = `${cl.id} ${cl.location} ${cl.summary}`.toLowerCase()
        if (!hay.includes(effectiveSearch)) return false
      }
      return true
    })
  }, [clusters, categoryFilter, effectiveSearch])

  const clusterMemberComplaints = useMemo(() => {
    if (!selectedCluster) return []
    if(memberIds?.cluster===selectedCluster.id) return complaints.filter(c=>memberIds.ids.includes(c.id))
    return complaints.filter((c) => c.clusterId === selectedCluster.id)
  }, [complaints, selectedCluster, memberIds])

  return (
    <div className="space-y-5">
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <div className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-gray-900">
                Citizen Complaints &amp; Duplicate Clusters
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Inspect incoming citizen reports and Civic Agentic AI grouped clusters.
              </p>
            </div>
            <TabsList>
              <TabsTrigger value="complaints">
                Complaints ({filteredComplaints.length})
              </TabsTrigger>
              <TabsTrigger value="clusters">
                Clusters ({filteredClusters.length})
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex flex-col md:flex-row gap-3 pt-1">
            <SearchBar
              value={localSearch || globalSearchQuery}
              onChange={(val) => {
                setLocalSearch(val)
                if (!val) setGlobalSearchQuery('')
              }}
              placeholder={
                activeTab === 'complaints'
                  ? 'Search complaint ID, location, cluster, or description...'
                  : 'Search cluster ID, location, or issue summary...'
              }
              className="flex-1"
            />
            <div className="flex flex-wrap gap-2.5">
              <FilterDropdown
                label="Category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={CATEGORY_OPTIONS}
              />
              {activeTab === 'complaints' && (
                <FilterDropdown
                  label="Date"
                  value={dateFilter}
                  onChange={setDateFilter}
                  options={DATE_OPTIONS}
                />
              )}
            </div>
          </div>
        </div>

        <TabsContent value="complaints">
          <ComplaintTable
            complaints={filteredComplaints}
            onViewDetails={c=>{setDetailError('');setSelectedComplaint(c)}}
            onResetFilters={resetFilters}
          />
        </TabsContent>

        <TabsContent value="clusters">
          <ClusterTable
            clusters={filteredClusters}
            highlightedClusterId={highlightedClusterId}
            onViewCluster={showCluster}
            onResetFilters={resetFilters}
          />
        </TabsContent>
      </Tabs>

      {/* Complaint Details Modal */}
      <Modal
        open={Boolean(selectedComplaint)}
        onOpenChange={(open) => !open && setSelectedComplaint(null)}
        title={selectedComplaint ? `Complaint ${selectedComplaint.id}` : ''}
        description={selectedComplaint?.location}
      >
        {detailError && <p role="alert">{detailError}</p>}
        {selectedComplaint && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedComplaint.category} showIcon={false} />
              <StatusBadge status={selectedComplaint.status} />
              {selectedComplaint.phoneVerified && (
                <Badge variant="teal">
                  <ShieldCheck className="h-3 w-3" />
                  OTP Verified
                </Badge>
              )}
              {selectedComplaint.clusterId && (
                <Badge variant="outline">Cluster: {selectedComplaint.clusterId}</Badge>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Citizen Description
              </p>
              <p className="text-gray-800 leading-relaxed">{selectedComplaint.description}</p>
              {selectedComplaint.pin && <PinLink pin={selectedComplaint.pin} />}
              <p className="flex items-center gap-1.5 text-xs text-gray-500 pt-1">
                <Calendar className="h-3.5 w-3.5" />
                Submitted {formatDateTime(selectedComplaint.submittedAt)}
              </p>
            </div>

            {selectedComplaint.photoUrl && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                  Attached Evidence Photo
                </p>
                <img
                  src={selectedComplaint.photoUrl}
                  alt="Citizen uploaded evidence"
                  className="max-h-56 w-full rounded-xl object-cover border border-gray-200"
                />
              </div>
            )}

            <div className="rounded-xl border border-[#11796E]/20 bg-[#E8F5F2]/70 p-4 space-y-1">
              <p className="text-xs font-semibold text-[#11796E]">Civic Agentic AI Triage Note</p>
              <p className="text-xs text-gray-700 leading-relaxed">
                {selectedComplaint.triageNote}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
              <span className="text-xs font-medium text-gray-500">Update Operational Status:</span>
              <div className="flex flex-wrap gap-2">
                {['Under Review', 'Cascade Flagged', 'Resolved'].map((st) => (
                  <Button
                    key={st}
                    size="sm"
                    variant={selectedComplaint.status === st ? 'default' : 'outline'}
                    onClick={async () => {
                      setDetailError('')
                      try {
                        await updateComplaintStatus(selectedComplaint.id, st)
                        setSelectedComplaint(prev=>prev?.id===selectedComplaint.id?{...prev,status:st}:prev)
                      } catch(error){setDetailError(error.message)}
                    }}
                  >
                    {st === 'Resolved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {st}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Cluster Details Modal */}
      <Modal
        open={Boolean(selectedCluster)}
        onOpenChange={(open) => !open && setSelectedCluster(null)}
        title={selectedCluster ? `Cluster ${selectedCluster.id}` : ''}
        description={selectedCluster?.location}
      >
        {detailError && <p role="alert">{detailError}</p>}
        {selectedCluster && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedCluster.category} showIcon={false} />
                <StatusBadge status={selectedCluster.riskStatus} />
              </div>
              <Badge variant="solidTeal">
                <Layers className="h-3 w-3" />
                {selectedCluster.reportCount} Total Reports
              </Badge>
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2">
              <p className="font-semibold text-gray-900">{selectedCluster.summary}</p>
              <p className="flex items-center gap-1.5 text-xs text-gray-600">
                <MapPin className="h-3.5 w-3.5 text-[#11796E]" />
                {selectedCluster.location}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-xs text-gray-600 border-t border-gray-200">
                <div>First Reported: {formatDateTime(selectedCluster.firstReportedAt)}</div>
                <div>Last Reported: {formatDateTime(selectedCluster.lastReportedAt)}</div>
              </div>
            </div>

            {live && <PlanForm key={selectedCluster.id} cluster={selectedCluster} onComplete={()=>setSelectedCluster(null)} />}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                Linked Citizen Reports ({clusterMemberComplaints.length} visible in queue)
              </h4>
              {clusterMemberComplaints.length === 0 ? (
                <p className="text-xs text-gray-500">
                  Historical sample reports archived in simulated cluster summary.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {clusterMemberComplaints.map((cmp) => (
                    <div
                      key={cmp.id}
                      className="rounded-lg border border-gray-200 bg-white p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#11796E]">{cmp.id}</span>
                        <span className="text-gray-400">{formatDateTime(cmp.submittedAt)}</span>
                      </div>
                      <p className="text-gray-700">{cmp.description}</p>
                      {cmp.pin && <PinLink pin={cmp.pin} />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
