'use client'

import { useEffect, useState } from 'react'
import { PageTitle, Panel } from '@/components/cadastro-ui'
import { aliquotasFunrural, carregarFunrural, gravarFunrural, textoFunrural, type FormaFunrural, type PerfilFunrural } from '@/lib/funrural'

export function FunruralScreen() {
  const [forma, setForma] = useState<FormaFunrural>('folha')
  const [perfil, setPerfil] = useState<PerfilFunrural>('empregador')
  const [salvo, setSalvo] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    void carregarFunrural().then((config) => {
      setForma(config.forma)
      setPerfil(config.perfil)
    })
  }, [])

  const config = { forma, perfil }
  const aliquotas = aliquotasFunrural(config)

  async function salvar() {
    try {
      await gravarFunrural(config)
      setErro('')
      setSalvo(true)
    } catch (error) {
      setSalvo(false)
      setErro(error instanceof Error ? error.message : 'Não foi possível salvar o Funrural.')
    }
  }

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Funrural</PageTitle>
      <Panel>
        <p className="max-w-2xl text-sm text-[#5b625f]">A frase entra nas notas de saída e na nota complementar. O Senar permanece em 0,20% sobre o valor da nota.</p>
        <fieldset className="mt-5 grid gap-3">
          <legend className="text-sm font-semibold">Forma de recolhimento</legend>
          <Opcao nome="forma" valor="folha" atual={forma} onChange={(valor) => { setForma(valor); setSalvo(false) }} titulo="Folha de pagamento" detalhe="Art. 14 da Lei 13.606/2018. A previdência e o RAT não saem na nota. O comprador retém o Senar." />
          <Opcao nome="forma" valor="comercializacao" atual={forma} onChange={(valor) => { setForma(valor); setSalvo(false) }} titulo="Comercialização da produção" detalhe="O adquirente retém a previdência, o RAT e o Senar sobre o valor da nota." />
        </fieldset>
        {forma === 'comercializacao' && (
          <fieldset className="mt-5 grid gap-3">
            <legend className="text-sm font-semibold">Perfil a partir de abril de 2026</legend>
            <Opcao nome="perfil" valor="empregador" atual={perfil} onChange={(valor) => { setPerfil(valor); setSalvo(false) }} titulo="Empregador rural pessoa física" detalhe="Previdência 1,32%, RAT 0,11% e Senar 0,20%. Total 1,63%, LC 224/2025." />
            <Opcao nome="perfil" valor="segurado" atual={perfil} onChange={(valor) => { setPerfil(valor); setSalvo(false) }} titulo="Segurado especial" detalhe="Previdência 1,20%, RAT 0,10% e Senar 0,20%. Total 1,50%." />
          </fieldset>
        )}
        <p className="mt-5 text-sm text-[#5b625f]">
          {forma === 'folha' ? 'Senar 0,20%.' : `Previdência ${percentual(aliquotas.previdencia)}, RAT ${percentual(aliquotas.rat)} e Senar 0,20%.`}
        </p>
        <p className="mt-3 rounded-lg bg-[#f4f5f4] px-3 py-3 text-sm text-[#3c4240]">{textoFunrural(1000, config)}</p>
        <button type="button" onClick={() => void salvar()} className="mt-5 rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40]">Salvar</button>
        {salvo && <p className="mt-3 text-sm font-semibold text-[#1a8f40]">Forma de recolhimento guardada no banco local.</p>}
        {erro ? <p className="mt-3 text-sm font-semibold text-[#8a1f15]">{erro}</p> : null}
      </Panel>
    </main>
  )
}

function percentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

function Opcao<T extends string>({ nome, valor, atual, onChange, titulo, detalhe }: { nome: string; valor: T; atual: T; onChange: (valor: T) => void; titulo: string; detalhe: string }) {
  return (
    <label className={`block cursor-pointer rounded-xl border px-4 py-3 ${atual === valor ? 'border-[#1fa34a] bg-[#f0f8f2]' : 'border-[#e4e6e4]'}`}>
      <span className="flex items-start gap-3">
        <input type="radio" name={nome} checked={atual === valor} onChange={() => onChange(valor)} className="mt-1 accent-[#1fa34a]" />
        <span>
          <span className="block text-sm font-semibold">{titulo}</span>
          <span className="mt-1 block text-sm font-normal text-[#5b625f]">{detalhe}</span>
        </span>
      </span>
    </label>
  )
}
