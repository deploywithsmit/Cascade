import { cn } from '@/utils/cn'

export function CascadeLogo({ size = 'md', showSubtitle = false, inverted = false, className }) {
  const iconSizes = {
    sm: 'h-8 w-8',
    md: 'h-9 w-9',
    lg: 'h-11 w-11',
  }

  const titleSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-2xl',
  }

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSizes[size], 'shrink-0')}
        aria-hidden="true"
      >
        <rect
          width="36"
          height="36"
          rx="9"
          fill={inverted ? '#FFFFFF' : '#11796E'}
        />
        <path
          d="M12.5 13L23.5 13M12 13.8L18 24M24 13.8L18 24"
          stroke={inverted ? '#11796E' : '#E8F5F2'}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="12" cy="13" r="3.2" fill={inverted ? '#11796E' : '#FFFFFF'} />
        <circle cx="24" cy="13" r="3.2" fill={inverted ? '#11796E' : '#E8F5F2'} />
        <circle cx="18" cy="24" r="3.4" fill={inverted ? '#11796E' : '#FFFFFF'} />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={cn(
            'font-bold tracking-tight font-heading',
            titleSizes[size],
            inverted ? 'text-white' : 'text-gray-900'
          )}
        >
          CASCADE
        </span>
        {showSubtitle && (
          <span
            className={cn(
              'mt-0.5 text-[11px] font-medium tracking-wide uppercase',
              inverted ? 'text-[#E8F5F2]' : 'text-[#11796E]'
            )}
          >
            Urban Dependency Engine
          </span>
        )}
      </div>
    </div>
  )
}
