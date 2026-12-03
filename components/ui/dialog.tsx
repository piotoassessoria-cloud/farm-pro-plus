'use client'

import * as React from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

type DialogContextType = {
  open: boolean
  setOpen: (open: boolean) => void
}

const DialogContext = React.createContext<DialogContextType>({
  open: false,
  setOpen: () => {},
})

export function Dialog({
  open: controlledOpen,
  onOpenChange,
  children,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false)
  const isOpen = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen

  const setOpen = React.useCallback(
    (value: boolean) => {
      if (onOpenChange) onOpenChange(value)
      setUncontrolledOpen(value)
    },
    [onOpenChange]
  )

  return (
    <DialogContext.Provider value={{ open: isOpen, setOpen }}>
      {children}
    </DialogContext.Provider>
  )
}

export function DialogTrigger({
  children,
  render,
  asChild,
  ...props
}: any) {
  const { setOpen } = React.useContext(DialogContext)

  if (render && React.isValidElement(render)) {
    return React.cloneElement(render as React.ReactElement<any>, {
      onClick: (e: any) => {
        (render.props as any)?.onClick?.(e)
        setOpen(true)
      },
      children: (render.props as any)?.children || children,
    })
  }

  if (asChild && React.isValidElement(children)) {
    return React.cloneElement(children as React.ReactElement<any>, {
      onClick: (e: any) => {
        (children.props as any)?.onClick?.(e)
        setOpen(true)
      },
    })
  }

  return (
    <button type="button" onClick={() => setOpen(true)} {...props}>
      {children}
    </button>
  )
}

export function DialogClose({
  children,
  render,
  asChild,
  ...props
}: any) {
  const { setOpen } = React.useContext(DialogContext)

  if (render && React.isValidElement(render)) {
    return React.cloneElement(render as React.ReactElement<any>, {
      onClick: (e: any) => {
        (render.props as any)?.onClick?.(e)
        setOpen(false)
      },
      children: (render.props as any)?.children || children,
    })
  }

  if (asChild && React.isValidElement(children)) {
    return React.cloneElement(children as React.ReactElement<any>, {
      onClick: (e: any) => {
        (children.props as any)?.onClick?.(e)
        setOpen(false)
      },
    })
  }

  return (
    <button type="button" onClick={() => setOpen(false)} {...props}>
      {children}
    </button>
  )
}

export function DialogContent({
  className,
  children,
  mobileChrome = 'close',
  contentClassName,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  /** close = barra verde só com X; none = sem chrome mobile (dialogs com header próprio) */
  mobileChrome?: 'close' | 'none'
  contentClassName?: string
}) {
  const { open, setOpen } = React.useContext(DialogContext)

  if (!open) return null

  const temLarguraCustom = typeof className === 'string' && /(?:^|\s)(?:sm:)?max-w-/.test(className)
  const flush = typeof className === 'string' && /(?:^|\s)p-0(?:\s|$)/.test(className)

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center overflow-x-hidden overflow-y-auto bg-black/45 sm:items-center sm:p-4">
      <div
        className={cn(
          'relative flex w-full max-w-full min-h-0 flex-col overflow-hidden bg-card text-card-foreground shadow-2xl',
          'my-0 h-full max-h-full rounded-none p-0',
          'sm:my-auto sm:h-auto sm:max-h-[min(92dvh,920px)] sm:rounded-2xl sm:p-6',
          !temLarguraCustom && 'sm:max-w-lg',
          className,
        )}
        {...props}
        style={{
          ...(typeof props.style === 'object' && props.style ? props.style : {}),
        }}
      >
        {mobileChrome === 'close' ? (
          <header
            className="flex shrink-0 items-center justify-end bg-primary px-3 text-white sm:hidden"
            style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: '0.75rem' }}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-2 hover:bg-white/10"
              aria-label="Fechar"
            >
              <X className="size-5" />
            </button>
          </header>
        ) : null}

        <div
          className={cn(
            'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain',
            flush ? 'bg-card p-0' : 'bg-[#f4f6f5] p-4 sm:bg-transparent sm:p-0',
            contentClassName,
          )}
          style={flush ? undefined : { paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          {children}
        </div>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute top-4 right-4 z-10 hidden rounded-sm p-1 opacity-70 transition-opacity hover:opacity-100 focus:outline-none sm:block"
        >
          <X className="h-4 w-4" />
          <span className="sr-only">Fechar</span>
        </button>
      </div>
    </div>
  )
}

export function DialogPortal({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}

export function DialogOverlay({ className, ...props }: any) {
  return <div className={cn("fixed inset-0 z-50 bg-black/80", className)} {...props} />
}

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)}
      {...props}
    />
  )
}

export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'mt-4 flex flex-col-reverse flex-wrap gap-2 border-t border-[#e3e6e4] bg-white px-0 pt-3 [&>*]:w-full sm:mt-4 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-2 sm:space-x-0 sm:border-0 sm:bg-transparent sm:pt-0 sm:[&>*]:w-auto',
        className,
      )}
      {...props}
    />
  )
}

export function DialogTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn(
        'text-base font-bold tracking-tight text-[#1d201f] sm:text-xl sm:text-foreground',
        className,
      )}
      {...props}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}
