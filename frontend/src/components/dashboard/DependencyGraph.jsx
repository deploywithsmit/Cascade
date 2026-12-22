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
import { Info, MapPin, X } from 'lucide-react'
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

      const strokeColor = isCritical || isPredicted ? '#DC2626' : isTeal ? '#11796E' : '#6B7280'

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

  return (
    <div className="relative h-[540px] sm:h-[600px] w-full rounded-xl border border-gray-200 bg-white overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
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
        <div className="absolute left-3 top-3 z-20 w-[calc(100%-1.5rem)] sm:w-80 rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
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
          Click any service node or red dependency edge to inspect cascade details
        </div>
      )}
    </div>
  )
}
