'use client'

import { useEffect, useRef, useState } from 'react'
import { lerContigencia, tpEmisDoModo } from '@/lib/contigencia'
import { montarChaveAcesso } from '@/lib/danfe-pdf'
import { textoComplementoReferenciada } from '@/lib/nfe/valor-nota-referenciada'
import { reservarNumeroNfe } from '@/lib/numeracao'
import { PdfPreview } from '@/components/pdf-preview'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { pdfDaNota } from './pdf-da-nota'
import { aplicarRetorno, gravarNota, lerNotasEmitidas, mensagemSefaz, prepararNota, transmitirNota } from './transmitir'
import {
  CAD_PRODUTORES_KEY,
  formatCurrency,
  loadCadastro,
  produtoresIniciais,
  type NotaFiscalEmitida,
  type Produto,
  type ProdutorCadastro,
} from './types'

type Campo = 'quantidade' | 'valor' | 'impostos'

type Linha = {
  id: string
  selecionado: boolean
  descricao: string
  unidade: string
  ncm: string
  cfop: string
  cst: string
  ibsCbs?: string
  quantidade: string
  valorUnitario: string
}

export function ComplementarDialog({
  nota,
  onOpenChange,
  onConcluido,
}: {
  nota: NotaFiscalEmitida | null
  onOpenChange: (aberto: boolean) => void
  onConcluido: (texto: string, erro: boolean) => void
}) {
  return (
    <Dialog open={nota !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        {nota && (
          <Formulario
            key={nota.id}
            nota={nota}
            onCancel={() => onOpenChange(false)}
            onConcluido={(texto, erro) => {
              onConcluido(texto, erro)
              if (!erro) onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Formulario({
  nota,
  onCancel,
  onConcluido,
}: {
  nota: NotaFiscalEmitida
  onCancel: () => void
  onConcluido: (texto: string, erro: boolean) => void
}) {
  const [etapa, setEtapa] = useState<'escolha' | 'produtos' | 'resumo'>('escolha')
  const [campos, setCampos] = useState<Record<Campo, boolean>>({ quantidade: false, valor: false, impostos: false })
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [texto, setTexto] = useState('')
  const [editandoTexto, setEditandoTexto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [rascunho, setRascunho] = useState<NotaFiscalEmitida | null>(null)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const pdfUrlRef = useRef<string | null>(null)
  const algumCampo = campos.quantidade || campos.valor || campos.impostos
  const quantidadeEditavel = campos.quantidade || (campos.impostos && !campos.valor)
  const valorEditavel = campos.valor || campos.impostos
  const escolhidas = linhas.filter((item) => item.selecionado && numero(item.quantidade) > 0 && numero(item.valorUnitario) > 0)
  const total = escolhidas.reduce((acc, item) => acc + numero(item.quantidade) * numero(item.valorUnitario), 0)

  useEffect(() => {
    return () => {
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current)
    }
  }, [])

  async function abrirPdf(previa: NotaFiscalEmitida) {
    try {
      // Mesmo gerador do emissor principal (lib/danfe-pdf via pdfDaNota), com SEM VALOR FISCAL até autorizar
      const arquivo = await pdfDaNota({ ...previa, protocolo: undefined, dhAutorizacao: undefined })
      const url = URL.createObjectURL(arquivo)
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current)
      pdfUrlRef.current = url
      setPdfUrl(url)
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível abrir o DANFE em PDF.')
    }
  }

  function avancarProdutos() {
    setLinhas(nota.produtos.map((item) => ({
      id: item.id,
      selecionado: true,
      descricao: item.descricao,
      unidade: item.unidade,
      ncm: item.ncm,
      cfop: item.cfop || nota.naturezaId,
      cst: item.cst || '41',
      ibsCbs: item.ibsCbs,
      quantidade: quantidadeEditavel ? '0' : '1',
      valorUnitario: valorEditavel ? '0' : entrada(item.valorUnitario),
    })))
    setErro('')
    setEtapa('produtos')
  }

  async function avancarResumo() {
    if (escolhidas.length === 0) {
      setErro('Informe quantidade e valor maiores que zero em pelo menos um produto.')
      return
    }
    const observacoes = textoComplemento(nota, total)
    const previa = await montarNota(nota, escolhidas, observacoes, total, rascunho)
    // Grava na hora da reserva — senão o número é queimado se o usuário fechar o preview.
    gravarNota(previa)
    setTexto(observacoes)
    setRascunho(previa)
    setEditandoTexto(false)
    setErro('')
    setEtapa('resumo')
    void abrirPdf(previa)
  }

  function alternarTodos(marcado: boolean) {
    setLinhas((atuais) => atuais.map((item) => ({ ...item, selecionado: marcado })))
  }

  function atualizar(id: string, campo: 'quantidade' | 'valorUnitario' | 'selecionado', valor: string | boolean) {
    setLinhas((atuais) => atuais.map((item) => item.id === id ? { ...item, [campo]: valor } : item))
  }

  async function emitir() {
    if (escolhidas.length === 0 || enviando) return
    setEnviando(true)
    setErro('')
    const nova = prepararNota(await montarNota(nota, escolhidas, texto, total, rascunho))
    setRascunho(nova)
    gravarNota(nova)
    const retorno = await transmitirNota(nova)
    const atualizada = aplicarRetorno(nova, retorno)
    gravarNota(atualizada)
    setRascunho(atualizada.status === 'AUTORIZADA' ? null : atualizada)
    setEnviando(false)
    if (!retorno.autorizado) {
      setErro(mensagemSefaz(nova.numeroNota, retorno, atualizada.ambiente ?? 'homologacao'))
      return
    }
    onConcluido(mensagemSefaz(nova.numeroNota, retorno, atualizada.ambiente ?? 'homologacao'), false)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {etapa === 'escolha' && 'Quais informações gostaria de complementar?'}
          {etapa === 'produtos' && 'Selecione os produtos que deseja complementar'}
          {etapa === 'resumo' && 'Resumo da nota complementar'}
        </DialogTitle>
      </DialogHeader>
      {etapa === 'escolha' && (
        <div className="mt-5 flex flex-col gap-3">
          <p className="text-sm text-[#5b625f]">Nota {nota.serie} / {nota.numeroNota}. A complementar registra o que faltou na nota autorizada e não substitui a original.</p>
          <Opcao marcado={campos.quantidade} rotulo="Quantidade dos produtos" onChange={(marcado) => setCampos({ ...campos, quantidade: marcado })} />
          <Opcao marcado={campos.valor} rotulo="Valor dos produtos" onChange={(marcado) => setCampos({ ...campos, valor: marcado })} />
          <Opcao marcado={campos.impostos} rotulo="Impostos dos produtos" onChange={(marcado) => setCampos({ ...campos, impostos: marcado })} />
          {campos.impostos && <p className="text-sm text-[#5b625f]">Esta nota rural segue sem destaque de ICMS. O imposto complementar entra no valor do produto.</p>}
        </div>
      )}
      {etapa === 'produtos' && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e4e6e4] text-left text-[#5b625f]">
                <th className="w-10 py-3"><input type="checkbox" aria-label="Selecionar todos os produtos" checked={linhas.length > 0 && linhas.every((item) => item.selecionado)} onChange={(event) => alternarTodos(event.target.checked)} className="size-5 accent-[#1fa34a]" /></th>
                <th className="py-3 font-semibold">Produtos</th>
                <th className="py-3 font-semibold">Quantidade</th>
                <th className="py-3 font-semibold">Valor unitário</th>
                <th className="py-3 text-right font-semibold">Valor total</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((item) => {
                const parcial = numero(item.quantidade) * numero(item.valorUnitario)
                return (
                  <tr key={item.id} className="border-b border-[#f0f2f1]">
                    <td className="py-3"><input type="checkbox" aria-label={`Complementar ${item.descricao}`} checked={item.selecionado} onChange={(event) => atualizar(item.id, 'selecionado', event.target.checked)} className="size-5 accent-[#1fa34a]" /></td>
                    <td className="py-3 pr-3"><input value={item.descricao} readOnly className="h-11 w-full rounded-lg border border-[#e4e6e4] bg-[#f7f8f7] px-3" /></td>
                    <td className="py-3 pr-3">
                      <div className="flex h-11 items-center rounded-lg border border-[#e4e6e4] bg-white">
                        <input aria-label={`Quantidade de ${item.descricao}`} value={item.quantidade} disabled={!quantidadeEditavel} onChange={(event) => atualizar(item.id, 'quantidade', event.target.value)} className="h-full w-24 bg-transparent px-3 outline-none disabled:text-[#8b928f]" />
                        <span className="pr-3 text-[#5b625f]">{item.unidade}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-3"><input aria-label={`Valor unitário de ${item.descricao}`} value={item.valorUnitario} disabled={!valorEditavel} onChange={(event) => atualizar(item.id, 'valorUnitario', event.target.value)} className="h-11 w-full rounded-lg border border-[#e4e6e4] px-3 outline-none disabled:bg-[#f7f8f7] disabled:text-[#8b928f]" /></td>
                    <td className="py-3 text-right font-semibold tabular-nums">{formatCurrency(parcial)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {etapa === 'resumo' && (
        <div className="mt-4 flex flex-col gap-3">
          {pdfUrl ? (
            <PdfPreview url={pdfUrl} title="DANFE da nota complementar" className="h-[min(62vh,640px)]" />
          ) : (
            <div className="flex h-[min(62vh,640px)] items-center justify-center rounded-md bg-[#e8eae9] text-sm text-[#5b625f]">
              Montando o DANFE...
            </div>
          )}
          {editandoTexto ? (
            <textarea value={texto} onChange={(event) => setTexto(event.target.value)} rows={4} className="w-full rounded-lg border border-[#e4e6e4] px-3 py-2 text-sm outline-none focus:border-[#1fa34a]" />
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (!editandoTexto) {
                setEditandoTexto(true)
                return
              }
              void (async () => {
                const previa = await montarNota(nota, escolhidas, texto, total, rascunho)
                gravarNota(previa)
                setRascunho(previa)
                setEditandoTexto(false)
                await abrirPdf(previa)
              })()
            }}
            className="self-start text-sm font-semibold text-[#1f6fbf] underline"
          >
            {editandoTexto ? 'Atualizar DANFE' : 'Editar informações complementares'}
          </button>
        </div>
      )}
      {erro && <p className="mt-4 rounded-lg bg-[#fdeceb] px-3 py-2 text-sm font-medium text-[#8a1f15]">{erro}</p>}
      <div className="mt-6 flex justify-end gap-3">
        {etapa === 'escolha' ? (
          <button type="button" onClick={onCancel} className="h-11 rounded-lg bg-[#eceeed] px-5 text-sm font-bold text-[#2b2f2d]">Cancelar</button>
        ) : (
          <button type="button" onClick={() => { setErro(''); setEtapa(etapa === 'resumo' ? 'produtos' : 'escolha') }} disabled={enviando} className="h-11 rounded-lg bg-[#eceeed] px-5 text-sm font-bold text-[#2b2f2d] disabled:opacity-50">Voltar</button>
        )}
        {etapa === 'resumo' ? (
          <button type="button" onClick={() => void emitir()} disabled={enviando || escolhidas.length === 0} className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-white disabled:opacity-50">{enviando ? 'Emitindo...' : 'Emitir'}</button>
        ) : (
          <button type="button" onClick={() => { if (etapa === 'escolha') avancarProdutos(); else void avancarResumo() }} disabled={etapa === 'escolha' ? !algumCampo : false} className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-white disabled:opacity-50">Próximo</button>
        )}
      </div>
    </>
  )
}

function Opcao({ marcado, rotulo, onChange }: { marcado: boolean; rotulo: string; onChange: (marcado: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#e4e6e4] px-4 py-4 text-sm font-medium">
      <input type="checkbox" checked={marcado} onChange={(event) => onChange(event.target.checked)} className="size-5 accent-[#1fa34a]" />
      {rotulo}
    </label>
  )
}

async function montarNota(origem: NotaFiscalEmitida, linhas: Linha[], observacoes: string, total: number, rascunho: NotaFiscalEmitida | null): Promise<NotaFiscalEmitida> {
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const produtor = produtores.find((item) => item.id === origem.produtorId)
  const agora = new Date()
  const serieBase = origem.serie || 920
  const reservado = rascunho ? null : await reservarNumeroNfe(produtor?.documento || '', serieBase)
  const numeroNota = rascunho?.numeroNota ?? reservado!.numero
  const serie = rascunho?.serie ?? serieBase
  const produtos: Produto[] = linhas.map((item) => ({
    id: item.id,
    descricao: item.descricao,
    ncm: item.ncm,
    unidade: item.unidade,
    quantidade: numero(item.quantidade),
    valorUnitario: numero(item.valorUnitario),
    cfop: item.cfop,
    cst: item.cst,
    ibsCbs: item.ibsCbs,
  }))
  return {
    id: rascunho?.id ?? crypto.randomUUID(),
    numeroNota,
    serie,
    chaveAcesso: rascunho?.chaveAcesso ?? montarChaveAcesso({
      uf: produtor?.uf || 'PA',
      data: agora,
      documento: produtor?.documento || '',
      serie,
      numero: numeroNota,
      codigo: String(Math.floor(Math.random() * 100_000_000)).padStart(8, '0'),
      tpEmis: tpEmisDoModo(lerContigencia().modo),
    }),
    dataEmissao: rascunho?.dataEmissao ?? agora.toISOString(),
    propriedadeId: origem.propriedadeId,
    produtorId: origem.produtorId,
    ieEmitente: origem.ieEmitente,
    tipo: origem.tipo,
    tipoDocumento: origem.tipoDocumento,
    naturezaId: origem.naturezaId,
    clienteId: origem.clienteId,
    produtos,
    subtotal: total,
    desconto: 0,
    total,
    observacoes,
    frete: origem.frete || '9',
    pagamento: '90',
    status: 'RASCUNHO',
    finalidade: 'complementar',
    chaveReferenciada: origem.chaveAcesso.replace(/\D/g, ''),
  }
}

/** Valor da NF referenciada vem do vNF/XML (nunca qty × preço). Funrural/Senar sobre o valor complementar. */
function textoComplemento(nota: NotaFiscalEmitida, totalComplementar: number): string {
  const completa = nota.xmlAutorizado
    ? nota
    : lerNotasEmitidas().find((item) => item.id === nota.id) || nota
  return textoComplementoReferenciada(completa, totalComplementar)
}

function numero(valor: string): number {
  const limpo = valor.trim().replace(/\s/g, '')
  if (!limpo) return 0
  const normal = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const resultado = Number(normal)
  return Number.isFinite(resultado) ? resultado : 0
}

function entrada(valor: number): string {
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: 10 })
}
