import { useEffect, useMemo, useState } from 'react'
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react'
import { ArrowLeft, ArrowRight, ArrowDown, Network, GitFork, Droplets, Car, ClipboardList, Info, MapPin, X } from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { DependencyNode } from '@/components/dashboard/DependencyNode'
import { Badge } from '@/components/ui/Badge'

const nodeTypes = {
  cascadeNode: DependencyNode,
}

export function DependencyGraph({
  graphData,
  recommendations,
  previewMitigated,
  onSelectCluster,
}) {
  const [overview, setOverview] = useState(false)
  const [trail, setTrail] = useState([])
  const [selectedNode, setSelectedNode] = useState(null)
  const [selectedEdge, setSelectedEdge] = useState(null)

  // Compute approved edge IDs from Coordinator Agentic AI official decisions
  const approvedEdgeIds = useMemo(() => {
    const ids = new Set()
    recommendations.forEach((rec) => {
      if (rec.status === 'Approved Action') {
        rec.linkedEdgeIds?.forEach((edgeId) => ids.add(edgeId))
      }
    })
    return ids
  }, [recommendations])

  const computedNodes = useMemo(() => {
    return graphData.nodes.map((node) => {
      // Determine whether this node's risk is mitigated either by official approval or preview toggle
      const connectedEdges = graphData.edges.filter(
        (e) => e.source === node.id || e.target === node.id
      )
      const allConnectedMitigated =
        previewMitigated ||
        (connectedEdges.length > 0 &&
          connectedEdges.every(
            (e) => e.severity === 'Normal Dependency' || approvedEdgeIds.has(e.id)
          ))

      const effectiveSeverity =
        allConnectedMitigated && node.data.severity !== 'Normal Dependency'
          ? 'Mitigated'
          : node.data.severity

      return {
        ...node,
        data: {
          ...node.data,
          title: node.data.title.replace(/^./, c => c.toUpperCase()),
          effectiveSeverity,
        },
      }
    })
  }, [graphData, previewMitigated, approvedEdgeIds])

  const computedEdges = useMemo(() => {
    return graphData.edges.map((edge) => {
      const isMitigated = previewMitigated || approvedEdgeIds.has(edge.id)
      const currentSeverity = isMitigated ? edge.mitigatedSeverity : edge.severity

      const isCritical = currentSeverity === 'Critical Impact'
      const isPredicted = currentSeverity === 'Predicted Risk'
      const isTeal = currentSeverity === 'Mitigated'

      const strokeColor = isCritical ? '#be123c' : isPredicted ? '#b45309' : isTeal ? '#11796E' : '#6B7280'

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: selectedEdge?.id === edge.id ? edge.label : undefined,
        type: 'smoothstep',
        animated: isCritical || isPredicted,
        data: {
          ...edge,
          currentSeverity,
        },
        style: {
          stroke: strokeColor,
          strokeWidth: isCritical ? 2.6 : 2,
          strokeDasharray: isPredicted ? '6 4' : undefined,
        },
        labelStyle: {
          fill: isCritical || isPredicted ? '#DC2626' : isTeal ? '#11796E' : '#374151',
          fontSize: 11,
          fontWeight: 600,
        },
        labelBgStyle: {
          fill: isCritical || isPredicted ? '#FEF2F2' : isTeal ? '#E8F5F2' : '#FFFFFF',
          fillOpacity: 0.95,
          stroke: isCritical || isPredicted ? '#FECACA' : '#E5E7EB',
        },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 18,
          height: 18,
        },
      }
    })
  }, [graphData, previewMitigated, approvedEdgeIds, selectedEdge?.id])

  const [nodes, setNodes, onNodesChange] = useNodesState(computedNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(computedEdges)

  useEffect(() => {
    setNodes(computedNodes)
  }, [computedNodes, setNodes])

  useEffect(() => {
    setEdges(computedEdges)
  }, [computedEdges, setEdges])

  const byId = new Map(computedNodes.map(n => [n.id,n]))
  const start = computedNodes.find(n=>n.data.nodeKind==='Main Service') ||
    byId.get(computedEdges.find(e=>e.data.currentSeverity==='Critical Impact')?.source) ||
    computedNodes.find(n=>n.id==='pipe_repair') || computedNodes[0]
  const focus = byId.get(trail.at(-1)) || start
  if (!focus) return <p role="status" className="p-6">No service connections available yet.</p>
  const downstream = computedEdges.filter(e=>e.source===focus.id && byId.has(e.target))
  const upstream = computedEdges.filter(e=>e.target===focus.id && byId.has(e.source))
  function visit(id) {
    setSelectedNode(null)
    setSelectedEdge(null)
    setOverview(false)
    setTrail(prev=>[...prev.slice(-24),id])
  }
  const levels = {
    'Normal Dependency': ['Normal','bg-slate-100 text-slate-700'],
    'Critical Impact': ['Critical impact','bg-rose-100 text-rose-900'],
    'Predicted Risk': ['Predicted risk','bg-amber-100 text-amber-900'],
    Mitigated: ['Mitigated','bg-teal-100 text-teal-900'],
  }
  function badge(level) {
    const [label,color] = levels[level] || levels['Normal Dependency']
    return <span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold '+color}>{label}</span>
  }
  function icon(node) {
    const text = node.data.title+' '+node.data.subtitle
    const Icon = /water|pipe|supply|pressure/i.test(text) ? Droplets :
      /road|traffic|bus|rerout/i.test(text) ? Car : ClipboardList
    return <Icon size={20} aria-hidden="true"/>
  }
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
          {['Follow impact','Full network'].map((label,i)=>
            <button key={label} type="button" aria-pressed={overview===!!i}
              onClick={()=>setOverview(!!i)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-slate-600 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm">
              {i?<Network size={16}/>:<GitFork size={16}/>}{label}
            </button>)}
        </div>
        {overview ? <span className="text-xs text-slate-600">{computedNodes.length} services · {computedEdges.length} links</span> :
          <select aria-label="Explore a service" value={focus.id} onChange={e=>visit(e.target.value)}
            className="min-w-0 max-w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium">
            {computedNodes.map(n=><option key={n.id} value={n.id}>{n.data.title}</option>)}
          </select>}
      </div>
      {!overview ? <>
        <div className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm text-teal-800">
          {trail.length>0 && <button className="flex items-center gap-1 font-semibold" onClick={()=>setTrail(t=>t.slice(0,-1))}><ArrowLeft size={15}/>Back</button>}
          <span className="text-slate-600">{downstream.length ? 'Choose an effect to follow the chain.' : 'Choose another service to explore its effects.'}</span>
          {trail.length>0 && <button className="ml-auto underline" onClick={()=>setTrail([])}>Reset</button>}
        </div>
        <div className="px-4 py-6 sm:px-6" style={{background:'radial-gradient(#cbdedb 0.8px, transparent 1px) 0 0 / 16px 16px, #f6faf9'}}>
          {upstream.length>0 && <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Possible causes</span>
            {upstream.map(e=><button key={e.id} onClick={()=>visit(e.source)} className="rounded-full border border-teal-200 bg-white px-3 py-1.5 text-teal-800 hover:bg-teal-50">{byId.get(e.source).data.title}</button>)}
          </div>}
          <div aria-live="polite" className="mx-auto max-w-md rounded-2xl bg-gradient-to-br from-teal-800 to-teal-950 p-5 text-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-teal-50">{icon(focus)} {focus.data.subtitle}</span>
              {badge(focus.data.effectiveSeverity)}
            </div>
            <div className="mt-3 text-xl font-bold">{focus.data.title}</div>
            <div className="mt-1 text-sm text-teal-50">{focus.data.corridor}</div>
            {focus.data.clusterRef && onSelectCluster && <button onClick={()=>onSelectCluster(focus.data.clusterRef)} className="mt-3 text-sm font-semibold underline underline-offset-4">View complaints · {focus.data.clusterRef}</button>}
          </div>
          <div className="flex flex-col items-center">
            <ArrowDown className="text-teal-700" size={26}/>
            <div className="rounded-full border border-teal-200 bg-white px-4 py-1.5 text-sm font-semibold text-teal-900">
              {downstream.length ? 'What could happen next?' : 'No further effects mapped'}
            </div>
          </div>
          <div className={'mx-auto grid gap-3 mt-4 '+(downstream.length>1?'sm:grid-cols-2':'max-w-md')}>
            {downstream.map(e=>{
              const node=byId.get(e.target)
              return <div key={e.id} className="flex min-w-0 flex-col items-center">

                <button onClick={()=>visit(node.id)} className="group flex w-full flex-1 cursor-pointer flex-col items-start gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-500 hover:shadow-md">
                  <span className="flex w-full items-center justify-between gap-2 text-teal-800">{icon(node)}{badge(e.data.currentSeverity)}</span>
                  <span className="flex w-full items-center justify-between gap-2 font-semibold text-slate-900">{node.data.title}<ArrowRight className="shrink-0 text-teal-700" size={17}/></span>
                  <span className="text-sm leading-relaxed text-slate-600">{e.data.description?.split(' Weight:')[0]}</span>
                </button>
              </div>
            })}
          </div>
        </div>
        {focus.data.description && <details className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600">
          <summary className="cursor-pointer font-semibold text-teal-800">About {focus.data.title}</summary>
          <p className="mt-2">{focus.data.description}</p>
        </details>}
      </> : <>
      <div className="flex flex-wrap gap-2 p-3">{Object.keys(levels).map(k=><span key={k}>{badge(k)}</span>)}</div>
    <div className="relative h-[540px] sm:h-[600px] w-full rounded-xl border border-gray-200 bg-white overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        nodesConnectable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        minZoom={0.15}
        maxZoom={1.5}
        onNodeClick={(_, node) => {
          setSelectedEdge(null)
          setSelectedNode(node)
        }}
        onEdgeClick={(_, edge) => {
          setSelectedNode(null)
          setSelectedEdge(edge)
        }}
        onPaneClick={() => {
          setSelectedNode(null)
          setSelectedEdge(null)
        }}
      >
        <Background color="#E5E7EB" gap={18} size={1} />
        <Controls position="bottom-left" />
        <MiniMap
          position="bottom-right"
          nodeColor={(n) =>
            n.data?.effectiveSeverity === 'Critical Impact'
              ? '#DC2626'
              : n.data?.nodeKind === 'Main Service'
                ? '#11796E'
                : '#9CA3AF'
          }
          maskColor="rgba(243, 244, 246, 0.7)"
          className="!hidden sm:!block !border !border-gray-200 !rounded-lg"
        />
      </ReactFlow>

      {/* Node / Dependency Information Popup */}
      {(selectedNode || selectedEdge) && (
        <div className="absolute left-3 top-3 z-20 max-h-[90%] overflow-auto w-[calc(100%-1.5rem)] sm:w-80 rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Badge variant="teal" className="mb-1.5">
                {selectedNode ? selectedNode.data.nodeKind : 'Dependency Relationship'}
              </Badge>
              <h4 className="text-sm font-bold text-gray-900">
                {selectedNode ? selectedNode.data.title : selectedEdge.data.relationship}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedNode(null)
                setSelectedEdge(null)
              }}
              aria-label="Close inspector"
              className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Severity Status</span>
              <StatusBadge
                status={
                  selectedNode
                    ? selectedNode.data.effectiveSeverity
                    : selectedEdge.data.currentSeverity
                }
              />
            </div>

            {selectedNode && (
              <>
                <div className="flex items-center gap-1.5 text-gray-700">
                  <MapPin className="h-3.5 w-3.5 text-[#11796E]" />
                  <span>Corridor: {selectedNode.data.corridor}</span>
                </div>
                <button className="font-semibold text-teal-800 underline" onClick={()=>visit(selectedNode.id)}>Follow impact →</button>
                <p className="text-gray-600 leading-relaxed">{selectedNode.data.description}</p>
                {selectedNode.data.clusterRef && onSelectCluster && (
                  <button
                    type="button"
                    onClick={() => onSelectCluster(selectedNode.data.clusterRef)}
                    className="font-semibold text-[#11796E] hover:underline cursor-pointer"
                  >
                    Inspect Cluster {selectedNode.data.clusterRef} →
                  </button>
                )}
              </>
            )}

            {selectedEdge && (
              <p className="text-gray-600 leading-relaxed">{selectedEdge.data.description}</p>
            )}
          </div>
        </div>
      )}

      {/* Subtle interaction hint */}
      {!selectedNode && !selectedEdge && (
        <div className="pointer-events-none absolute left-3 top-3 z-10 hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white/95 px-3 py-1.5 text-xs text-gray-600 shadow-xs">
          <Info className="h-3.5 w-3.5 text-[#11796E]" />
          Select a service or arrow to see details
        </div>
      )}
    </div>
      </>}
    </section>
  )
}
