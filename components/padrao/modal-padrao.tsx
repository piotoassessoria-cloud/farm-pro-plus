'use client'

import { useEffect, type ReactNode } from 'react'
import { ModalContainer } from '@/components/ui/modal-container'
import { BtnOutline, BtnPrimary } from '@/components/padrao/page-header'

export function ModalPadrao({
  open,
  title,
  onClose,
  onSave,
  children,
  saveLabel = 'Salvar',
  cancelLabel = 'Cancelar',
  saving,
  size = 'md',
  footerExtra,
}: {
  open: boolean
  title: string
  onClose: () => void
  onSave?: () => void
  children: ReactNode
  saveLabel?: string
  cancelLabel?: string
  saving?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl'
  footerExtra?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <ModalContainer
      title={title}
      onClose={onClose}
      size={size}
      footer={
        <>
          {footerExtra}
          <BtnOutline onClick={onClose} disabled={saving}>
            {cancelLabel}
          </BtnOutline>
          {onSave ? (
            <BtnPrimary onClick={onSave} disabled={saving}>
              {saving ? 'Salvando…' : saveLabel}
            </BtnPrimary>
          ) : null}
        </>
      }
    >
      <div className="max-h-[80vh] overflow-y-auto">{children}</div>
    </ModalContainer>
  )
}
