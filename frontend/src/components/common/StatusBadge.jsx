import { AlertTriangle, CheckCircle2, Clock, Loader2, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/utils/cn'

const STATUS_CONFIG = {
  // Agent statuses
  Running: { variant: 'teal', icon: Loader2, spin: true },
  Completed: { variant: 'solidTeal', icon: CheckCircle2 },
  Waiting: { variant: 'neutral', icon: Clock },
  'Requires Attention': { variant: 'red', icon: AlertTriangle },

  // Dependency / risk levels
  'Critical Impact': { variant: 'solidRed', icon: ShieldAlert },
  'Predicted Risk': { variant: 'red', icon: AlertTriangle },
  'High Risk': { variant: 'red', icon: AlertTriangle },
  'Moderate Risk': { variant: 'neutral', icon: Clock },
  'Normal Dependency': { variant: 'neutral', icon: null },
  'Mitigated': { variant: 'teal', icon: CheckCircle2 },
  Low: { variant: 'teal', icon: CheckCircle2 },

  // Complaint statuses
  Open: { variant: 'neutral', icon: Clock },
  'Under Review': { variant: 'teal', icon: Loader2, spin: false },
  'Clustered': { variant: 'teal', icon: CheckCircle2 },
  'Cascade Flagged': { variant: 'red', icon: AlertTriangle },
  Resolved: { variant: 'solidTeal', icon: CheckCircle2 },

  // AI Plan states (strictly distinguishing AI Proposals vs Approved Actions)
  'AI Proposed': { variant: 'teal', icon: Clock },
  'Approved Action': { variant: 'solidTeal', icon: CheckCircle2 },
  'Rejected': { variant: 'red', icon: AlertTriangle },

  // Categories
  Traffic: { variant: 'outline', icon: null },
  Water: { variant: 'teal', icon: null },
  'Civic Complaints': { variant: 'neutral', icon: null },
  Civic: { variant: 'neutral', icon: null },
}

export function StatusBadge({ status, showIcon = true, className }) {
  const cfg = STATUS_CONFIG[status] || { variant: 'neutral', icon: null }
  const Icon = cfg.icon

  return (
    <Badge variant={cfg.variant} className={cn('whitespace-nowrap', className)}>
      {showIcon && Icon && (
        <Icon className={cn('h-3 w-3 shrink-0', cfg.spin && 'animate-spin')} />
      )}
      <span>{status}</span>
    </Badge>
  )
}
