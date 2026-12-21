import { AlertCircle, Inbox, Info, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'

export function LoadingState({ message = 'Loading operational data...', className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-white py-12 px-6 text-center',
        className
      )}
    >
      <Loader2 className="h-7 w-7 animate-spin text-[#11796E]" />
      <p className="mt-3 text-sm font-medium text-gray-700">{message}</p>
    </div>
  )
}

export function EmptyState({ title = 'No records found', description, actionLabel, onAction, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white py-12 px-6 text-center',
        className
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E8F5F2] text-[#11796E]">
        <Inbox className="h-5 w-5" />
      </div>
      <h4 className="mt-3 text-sm font-semibold text-gray-900">{title}</h4>
      {description && <p className="mt-1 max-w-md text-sm text-gray-500">{description}</p>}
      {actionLabel && onAction && (
        <Button variant="mint" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  )
}

export function ErrorState({ title = 'Unable to load data', description, onRetry, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2]/60 py-10 px-6 text-center',
        className
      )}
    >
      <AlertCircle className="h-7 w-7 text-[#DC2626]" />
      <h4 className="mt-2.5 text-sm font-semibold text-gray-900">{title}</h4>
      {description && <p className="mt-1 max-w-md text-sm text-gray-600">{description}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Retry Request
        </Button>
      )}
    </div>
  )
}

export function DemoNoticeBanner({ text, className }) {
  return (
    <div
      className={cn(
        'flex items-start sm:items-center gap-2.5 rounded-lg border border-[#11796E]/20 bg-[#E8F5F2] px-3.5 py-2.5 text-xs text-[#0D5F56]',
        className
      )}
    >
      <Info className="h-4 w-4 shrink-0 text-[#11796E] mt-0.5 sm:mt-0" />
      <span>{text}</span>
    </div>
  )
}
