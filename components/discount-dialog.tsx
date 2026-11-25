'use client'

import { useState } from 'react'
import { Percent } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCurrency, parseDecimal } from '@/components/nota-fiscal/types'

type DiscountDialogProps = {
  subtotal: number
  desconto: number
  onApply: (value: number) => void
}

export function DiscountDialog({ subtotal, desconto, onApply }: DiscountDialogProps) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')

  const parsed = parseDecimal(value)
  const isValid = parsed >= 0 && parsed <= subtotal

  function handleOpenChange(next: boolean) {
    if (next) setValue(desconto > 0 ? desconto.toFixed(2).replace('.', ',') : '')
    setOpen(next)
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isValid) return
    onApply(parsed)
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={<Button variant="outline" className="h-10 bg-card" disabled={subtotal === 0} />}
      >
        <Percent data-icon="inline-start" />
        {desconto > 0 ? 'Editar desconto' : 'Adicionar desconto'}
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Desconto na nota</DialogTitle>
            <DialogDescription>
              Subtotal dos produtos: {formatCurrency(subtotal)}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="valor-desconto">Valor do desconto (R$)</Label>
            <Input
              id="valor-desconto"
              className="h-10 tabular-nums"
              inputMode="decimal"
              placeholder="0,00"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-invalid={!isValid}
              autoFocus
            />
            {!isValid && (
              <p className="text-xs text-destructive">
                O desconto não pode ser maior que o subtotal.
              </p>
            )}
          </div>
          <DialogFooter>
            {desconto > 0 && (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-destructive hover:text-destructive"
                onClick={() => {
                  onApply(0)
                  setOpen(false)
                }}
              >
                Remover
              </Button>
            )}
            <Button type="submit" disabled={!isValid}>
              Aplicar desconto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
