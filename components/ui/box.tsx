import * as React from 'react'
import { cn } from '@/lib/utils'

const Box = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <section
      ref={ref}
      className={cn('rounded-xl bg-card text-card-foreground shadow-sm ring-1 ring-black/5', className)}
      {...props}
    />
  ),
)
Box.displayName = 'Box'

export { Box }
