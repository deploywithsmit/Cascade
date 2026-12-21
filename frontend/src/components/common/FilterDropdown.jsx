import { Filter } from 'lucide-react'
import { Select } from '@/components/ui/FormControls'
import { cn } from '@/utils/cn'

export function FilterDropdown({ label, value, onChange, options, className }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      {label && (
        <label className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-gray-500 whitespace-nowrap">
          <Filter className="h-3.5 w-3.5 text-gray-400" />
          {label}
        </label>
      )}
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label || 'Filter'}
        className="min-w-[140px]"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
    </div>
  )
}
