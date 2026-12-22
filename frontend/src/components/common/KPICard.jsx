import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { cn } from '@/utils/cn'

export function KPICard({
  title,
  value,
  label,
  icon: Icon,
  trend,
  trendDirection = 'neutral',
  alert = false,
  className,
  onClick,
}) {
  const InteractiveTag = onClick ? 'button' : 'div'

  return (
    <Card
      className={cn(
        'transition-all duration-150',
        alert ? 'border-[#DC2626]/30 bg-white' : 'hover:border-[#11796E]/35',
        onClick && 'cursor-pointer hover:shadow-sm',
        className
      )}
    >
      <InteractiveTag
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        aria-label={onClick ? [title, value, label].join(', ') : undefined}
        className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#11796E] rounded-xl"
      >
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 truncate">
                {title}
              </p>
              <p
                className={cn(
                  'text-2xl sm:text-3xl font-bold tracking-tight tabular-nums',
                  alert ? 'text-[#DC2626]' : 'text-gray-900'
                )}
              >
                {value}
              </p>
            </div>
            {Icon && (
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
                  alert
                    ? 'border-[#DC2626]/20 bg-[#FEF2F2] text-[#DC2626]'
                    : 'border-[#11796E]/15 bg-[#E8F5F2] text-[#11796E]'
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
            )}
          </div>

          <div className="mt-3 flex items-start justify-between gap-2 pt-2.5 border-t border-gray-100">
            <span className="text-xs text-gray-600 leading-snug">{label}</span>
            {trend && (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 text-xs font-medium shrink-0 tabular-nums',
                  trendDirection === 'alert'
                    ? 'text-[#DC2626]'
                    : trendDirection === 'positive'
                      ? 'text-[#11796E]'
                      : 'text-gray-500'
                )}
              >
                {trendDirection === 'positive' && <ArrowUpRight className="h-3.5 w-3.5" />}
                {trendDirection === 'alert' && <ArrowDownRight className="h-3.5 w-3.5" />}
                {trend}
              </span>
            )}
          </div>
        </CardContent>
      </InteractiveTag>
    </Card>
  )
}
