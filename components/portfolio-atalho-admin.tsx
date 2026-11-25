'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { LayoutGrid } from 'lucide-react'
import { buscarSessao } from '@/lib/auth-client'

/** Alternância rápida no dashboard de notas: fazenda ativa ↔ portfólio ADMIN. */
export function PortfolioAtalhoAdmin() {
  const [mostrar, setMostrar] = useState(false)

  useEffect(() => {
    let ativo = true
    void buscarSessao().then((u) => {
      if (ativo) setMostrar(u?.funcao === 'ADMIN')
    })
    return () => {
      ativo = false
    }
  }, [])

  if (!mostrar) return null

  return (
    <Link
      href="/admin/portfolio"
      className="inline-flex items-center gap-2 rounded-lg border border-[#d7dbd8] bg-white px-3 py-2 text-sm font-bold text-[#3c4240] hover:bg-[#f5f7f6]"
    >
      <LayoutGrid className="size-4 text-[#1fa34a]" aria-hidden />
      Portfólio multi-fazenda
    </Link>
  )
}
