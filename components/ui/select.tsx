'use client'

import * as React from "react"
import { cn } from "@/lib/utils"
import { ChevronDown } from "lucide-react"

type SelectProps = {
  children?: React.ReactNode
  value?: string | null
  onValueChange?: (value: string) => void
  items?: Array<{ value: string; label: string }>
}

const SelectContext = React.createContext<{
  value?: string | null
  onValueChange?: (value: string) => void
  items?: Array<{ value: string; label: string }>
  selectedLabel?: string
}>({})

export function Select({ children, value, onValueChange, items }: SelectProps) {
  let selectedLabel = ""

  if (items && value) {
    const found = items.find((i) => i.value === value)
    if (found) selectedLabel = found.label
  }

  if (!selectedLabel && value && children) {
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && (child.props as any).children) {
        React.Children.forEach((child.props as any).children, (item) => {
          if (React.isValidElement(item) && (item.props as any).value === value) {
            selectedLabel = String((item.props as any).children || "")
          }
        })
      }
    })
  }

  return (
    <SelectContext.Provider value={{ value, onValueChange, items, selectedLabel }}>
      <div className="relative w-full">{children}</div>
    </SelectContext.Provider>
  )
}

export function SelectTrigger({ className, children, id }: any) {
  return (
    <div
      id={id}
      className={cn(
        "relative flex h-11 w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20",
        className
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ChevronDown className="h-4 w-4 shrink-0 opacity-50 pointer-events-none" />
    </div>
  )
}

export function SelectValue({ placeholder }: { placeholder?: string }) {
  const { selectedLabel, value } = React.useContext(SelectContext)

  if (value && selectedLabel) {
    return <span className="truncate pr-2 text-sm font-medium text-foreground">{selectedLabel}</span>
  }

  return <span className="truncate pr-2 text-sm font-normal text-muted-foreground">{placeholder}</span>
}

export function SelectContent({ children }: { children?: React.ReactNode }) {
  const { value, onValueChange } = React.useContext(SelectContext)

  return (
    <select
      value={value || ""}
      onChange={(e) => onValueChange && onValueChange(e.target.value)}
      className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
    >
      <option value="" disabled hidden className="bg-zinc-900 text-zinc-100">
        Selecione...
      </option>
      {children}
    </select>
  )
}

export function SelectItem({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <option value={value} className="bg-zinc-900 text-zinc-100 dark:bg-zinc-900 dark:text-zinc-100 py-1">
      {children}
    </option>
  )
}