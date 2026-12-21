import * as React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/utils/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        teal: 'border-[#11796E]/20 bg-[#E8F5F2] text-[#11796E]',
        solidTeal: 'border-transparent bg-[#11796E] text-white',
        neutral: 'border-gray-200 bg-gray-100 text-gray-700',
        outline: 'border-gray-300 bg-white text-gray-700',
        red: 'border-[#DC2626]/25 bg-[#FEF2F2] text-[#DC2626]',
        solidRed: 'border-transparent bg-[#DC2626] text-white',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  }
)

export function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
