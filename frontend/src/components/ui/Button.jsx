import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '@/utils/cn'

const buttonVariants = cva(
  'studio-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#11796E] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#11796E] text-white hover:bg-[#0D5F56] shadow-xs',
        mint: 'bg-[#E8F5F2] text-[#11796E] hover:bg-[#D5ECE6] border border-[#11796E]/15',
        outline: 'border border-gray-200 bg-white text-gray-800 hover:bg-gray-50 hover:border-gray-300',
        ghost: 'text-gray-700 hover:bg-[#E8F5F2]/70 hover:text-[#11796E]',
        danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs',
        dangerOutline: 'border border-[#DC2626]/30 bg-white text-[#DC2626] hover:bg-[#FEF2F2]',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-11 rounded-lg px-6 text-base',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button'
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
})
Button.displayName = 'Button'

export { Button }
