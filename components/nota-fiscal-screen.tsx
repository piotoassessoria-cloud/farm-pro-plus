'use client'

import { useEffect, useState } from 'react'
import { PageTitle, Panel } from '@/components/cadastro-ui'
import { carregarAmbiente, gravarAmbiente, type Ambiente } from '@/lib/ambiente'
import { gravarContigencia, lerContigencia, type ModoEmissao } from '@/lib/contigencia'

export function NotaFiscalScreen() {
  const [ambiente, setAmbiente] = useState<Ambiente>('homologacao')
  const [ciente, setCiente] = useState(false)
  const [modo, setModo] = useState<ModoEmissao>('normal')
  const [justificativa, setJustificativa] = useState('')
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState(false)

  useEffect(() => {
    void carregarAmbiente().then((atual) => {
      setAmbiente(atual)
      setCiente(atual === 'producao')
    })
    const contig = lerContigencia()
    setModo(contig.modo)
    setJustificativa(contig.justificativa)
  }, [])

  function escolher(valor: Ambiente) {
    setAmbiente(valor)
    setAviso('')
    setErro(false)
    if (valor === 'homologacao') setCiente(false)
  }

  async function salvar() {
    if (ambiente === 'producao' && !ciente) {
      setErro(true)
      setAviso('Confirme que a nota de produção tem valor fiscal.')
      return
    }
    const just = justificativa.replace(/\s+/g, ' ').trim()
    if (modo === 'svc-an' && just.length < 15) {
      setErro(true)
      setAviso('Na contingência SVC-AN, a justificativa precisa ter pelo menos 15 caracteres.')
      return
    }
    try {
      await gravarAmbiente(ambiente)
      gravarContigencia({ modo, justificativa: just })
      setErro(false)
      const partes = [
        ambiente === 'producao'
          ? 'Produção guardada no banco local. A próxima nota nova sai com valor fiscal.'
          : 'Homologação guardada no banco local. A nota sai sem valor fiscal.',
        modo === 'svc-an'
          ? 'Contingência SVC-AN ativa: a autorização vai para o Ambiente Nacional enquanto a SVRS estiver indisponível.'
          : 'Emissão normal pela SVRS.',
      ]
      setAviso(partes.join(' '))
    } catch (error) {
      setErro(true)
      setAviso(error instanceof Error ? error.message : 'Não foi possível salvar o ambiente.')
    }
  }

  return (
    <main className="p-4 md:p-6">
      <PageTitle>Nota fiscal</PageTitle>
      <Panel>
        <p className="max-w-2xl text-sm text-[#5b625f]">
          O ambiente vale para a próxima NF-e e para o MDF-e dessa nota. Cancelamento, carta de correção e encerramento
          seguem o ambiente em que o documento foi autorizado. A série e o próximo número ficam em Numeração das notas.
        </p>
        <fieldset className="mt-5 grid gap-3">
          <legend className="text-sm font-semibold">Ambiente de emissão</legend>
          <Opcao valor="homologacao" atual={ambiente} onChange={escolher} titulo="Homologação" detalhe="SEFAZ de teste. A nota não tem valor fiscal e o destinatário sai com o nome de homologação." />
          <Opcao valor="producao" atual={ambiente} onChange={escolher} titulo="Produção" detalhe="SEFAZ real do Pará, pela SVRS. A nota autorizada tem valor fiscal." />
        </fieldset>
        {ambiente === 'producao' && (
          <div className="mt-5 rounded-xl border border-[#e7b2ac] bg-[#fdeceb] px-4 py-4 text-sm text-[#8a1f15]">
            <p className="font-semibold">Antes da primeira nota de produção, confira o certificado A1 do produtor, a série e o próximo número.</p>
            <label className="mt-3 flex items-start gap-3 font-semibold">
              <input type="checkbox" checked={ciente} onChange={(event) => { setCiente(event.target.checked); setAviso('') }} className="mt-1 size-4 accent-[#1fa34a]" />
              A nota emitida em produção tem valor fiscal.
            </label>
          </div>
        )}

        <fieldset className="mt-8 grid gap-3">
          <legend className="text-sm font-semibold">Contingência</legend>
          <p className="text-sm text-[#5b625f]">
            Use só se a SVRS estiver fora do ar. A nota sai com tpEmis 6 e é autorizada no SVC-AN. Volte ao modo normal
            assim que a SEFAZ estadual voltar.
          </p>
          <label className={`block cursor-pointer rounded-xl border px-4 py-3 ${modo === 'normal' ? 'border-[#1fa34a] bg-[#f0f8f2]' : 'border-[#e4e6e4]'}`}>
            <span className="flex items-start gap-3">
              <input type="radio" name="contigencia" checked={modo === 'normal'} onChange={() => { setModo('normal'); setAviso('') }} className="mt-1 accent-[#1fa34a]" />
              <span>
                <span className="block text-sm font-semibold">Emissão normal (SVRS)</span>
                <span className="mt-1 block text-sm font-normal text-[#5b625f]">Autorização no webservice estadual padrão.</span>
              </span>
            </span>
          </label>
          <label className={`block cursor-pointer rounded-xl border px-4 py-3 ${modo === 'svc-an' ? 'border-[#1fa34a] bg-[#f0f8f2]' : 'border-[#e4e6e4]'}`}>
            <span className="flex items-start gap-3">
              <input type="radio" name="contigencia" checked={modo === 'svc-an'} onChange={() => { setModo('svc-an'); setAviso('') }} className="mt-1 accent-[#1fa34a]" />
              <span>
                <span className="block text-sm font-semibold">Contingência SVC-AN</span>
                <span className="mt-1 block text-sm font-normal text-[#5b625f]">Autorização no Ambiente Nacional enquanto a SVRS estiver indisponível.</span>
              </span>
            </span>
          </label>
          {modo === 'svc-an' && (
            <label className="mt-1 block text-sm font-semibold">
              Justificativa da contingência <span className="text-[#d93025]">*</span>
              <textarea
                value={justificativa}
                onChange={(event) => setJustificativa(event.target.value)}
                rows={3}
                placeholder="Ex.: Indisponibilidade do webservice da SVRS no momento da emissão."
                className="mt-1.5 w-full rounded-lg border border-[#e4e6e4] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#1fa34a]"
              />
              <span className="mt-1 block text-xs font-normal text-[#5b625f]">Mínimo 15 caracteres. Vai no XML da NF-e.</span>
            </label>
          )}
        </fieldset>

        <button type="button" onClick={() => void salvar()} className="mt-5 rounded-lg bg-[#1fa34a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a8f40]">Salvar</button>
        {aviso && <p className={`mt-4 text-sm font-semibold ${erro ? 'text-[#8a1f15]' : 'text-[#1a8f40]'}`}>{aviso}</p>}
      </Panel>
    </main>
  )
}

function Opcao({ valor, atual, onChange, titulo, detalhe }: { valor: Ambiente; atual: Ambiente; onChange: (valor: Ambiente) => void; titulo: string; detalhe: string }) {
  return (
    <label className={`block cursor-pointer rounded-xl border px-4 py-3 ${atual === valor ? 'border-[#1fa34a] bg-[#f0f8f2]' : 'border-[#e4e6e4]'}`}>
      <span className="flex items-start gap-3">
        <input type="radio" name="ambiente" checked={atual === valor} onChange={() => onChange(valor)} className="mt-1 accent-[#1fa34a]" />
        <span>
          <span className="block text-sm font-semibold">{titulo}</span>
          <span className="mt-1 block text-sm font-normal text-[#5b625f]">{detalhe}</span>
        </span>
      </span>
    </label>
  )
}
