'use client'

import { useEffect, useState } from 'react'
import { carregarAmbiente } from '@/lib/ambiente'

export function AvisoProducao() {
  const [producao, setProducao] = useState(false)

  useEffect(() => {
    void carregarAmbiente().then((ambiente) => setProducao(ambiente === 'producao'))
  }, [])

  if (!producao) return null
  return (
    <p className="rounded-xl border border-[#e7b2ac] bg-[#fdeceb] px-4 py-3 text-sm font-semibold text-[#8a1f15]">
      Ambiente de produção. A nota emitida tem valor fiscal.
    </p>
  )
}
