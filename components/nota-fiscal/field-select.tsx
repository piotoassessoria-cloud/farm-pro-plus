'use client'

import { Plus } from 'lucide-react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { Option } from './types'

type FieldSelectProps = {
  id: string
  label: string
  placeholder: string
  options: Option[]
  value: string | null
  onChange: (value: string | null) => void
  className?: string
  required?: boolean
  onNovo?: () => void
  novoLabel?: string
}

export function FieldSelect({
  id,
  label,
  placeholder,
  options,
  value,
  onChange,
  required,
  className,
  onNovo,
  novoLabel = 'Cadastrar',
}: FieldSelectProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="w-fit gap-1 text-sm font-semibold text-foreground">
        <span>{label}</span>
        {required ? <span className="text-destructive">*</span> : null}
      </Label>
      <div className="flex w-full items-center gap-2">
        <div className="min-w-0 flex-1">
          <Select items={options} value={value} onValueChange={(v) => onChange(v as string | null)}>
            <SelectTrigger id={id} className={cn('w-full border-[#e4e6e4] bg-[#f4f5f4]', className)}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {onNovo ? (
          <button
            type="button"
            aria-label={novoLabel}
            title={novoLabel}
            onClick={onNovo}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-[#e4e6e4] bg-[#f4f5f4] text-foreground hover:bg-muted"
          >
            <Plus className="size-4" />
          </button>
        ) : null}
      </div>
      {options.length === 0 ? (
        <p className="text-xs font-medium text-[#8a1f15]">
          Nenhuma opção nesta fazenda. Cadastre o item antes de emitir.
        </p>
      ) : null}
    </div>
  )
}
