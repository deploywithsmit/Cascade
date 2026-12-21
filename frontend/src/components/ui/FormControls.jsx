import * as React from 'react'
import { cn } from '@/utils/cn'

const Input = React.forwardRef(({ className, type = 'text', ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 transition-colors focus:border-[#11796E] focus:outline-none focus:ring-2 focus:ring-[#11796E]/20 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500',
      className
    )}
    {...props}
  />
))
Input.displayName = 'Input'

const Textarea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[104px] w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-colors focus:border-[#11796E] focus:outline-none focus:ring-2 focus:ring-[#11796E]/20 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500',
      className
    )}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

const Select = React.forwardRef(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 transition-colors focus:border-[#11796E] focus:outline-none focus:ring-2 focus:ring-[#11796E]/20 disabled:cursor-not-allowed disabled:bg-gray-50',
      className
    )}
    {...props}
  >
    {children}
  </select>
))
Select.displayName = 'Select'

export { Input, Textarea, Select }
