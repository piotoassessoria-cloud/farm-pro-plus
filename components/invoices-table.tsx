'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import {
  Ban,
  CircleCheck,
  Copy,
  Download,
  Eye,
  FileChartColumn,
  FileOutput,
  FilePen,
  FilePlus,
  FileText,
  Flag,
  History,
  List,
  Mail,
  Pencil,
  Printer,
  ScrollText,
  Search,
  ShoppingCart,
  ThumbsUp,
  Trash,
  Truck,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { ACERVO_CFOPS } from '@/lib/acervo-agricola'
import { ambienteDaEmissao, ambienteDe, nomeAmbiente } from '@/lib/ambiente'
import {
  lerMdfeNaoEncerrado,
  manifestoInconsistente,
  manifestoPodeExcluirLocal,
} from '@/lib/mdfe/duplicidade'
import { BotaoExplicarRejeicaoIa } from '@/components/consultor-fiscal/botao-explicar-rejeicao-ia'
import { CteDetalheDialog } from '@/components/cte-detalhe-dialog'
import { baixarOuCompartilhar } from '@/lib/arquivo-cliente'
import { downloadInvoiceXml, formatBRL, situacaoDaNota, type Invoice, type InvoiceStatus } from '@/lib/invoices'
import type { CteApi } from '@/lib/cte/ui'
import { gravarConferenciaContra, gravarManifestoContra, type ManifestacaoDestinatario } from '@/lib/notas-contra'
import { rotuloManifestacao } from '@/lib/nfe/manifestacao-rotulos'
import { danfeDeXmlNfe, lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
import { gravarItem, lerItem } from '@/lib/sessao'
import { EnviarEmailDialog } from '@/components/enviar-email-dialog'
import { enviarNotaPorEmail } from '@/components/nota-fiscal/enviar-por-email'
import { pdfDaCarta } from '@/components/nota-fiscal/pdf-da-carta'
import { dispararEmailAutomaticoPosAutorizacao } from '@/components/nota-fiscal/email-automatico-pos-autorizacao'
import { pdfDaNota, pdfDeDados, pdfDoXml } from '@/components/nota-fiscal/pdf-da-nota'
import { pdfDoManifesto } from '@/components/nota-fiscal/pdf-do-manifesto'
import { enviarPacoteDominioPorEmail } from '@/components/nota-fiscal/enviar-por-email'
import { aplicarCancelamento, aplicarRetorno, cancelarNota, consultarNota, excluirNotaEmitidaLocal, gravarNota, lerNotasEmitidas, mensagemCancelamento, mensagemConsulta, mensagemSefaz, prepararNota, substituirNotasEmitidas, transmitirNotaComRetryDuplicidade } from '@/components/nota-fiscal/transmitir'
import { exportarXmlDominio } from '@/lib/exportar-xml-dominio'
import { CancelarDialog } from '@/components/nota-fiscal/cancelar-dialog'
import { EncerrarManifestoDialog } from '@/components/nota-fiscal/encerrar-manifesto-dialog'
import { CartaCorrecaoDialog } from '@/components/nota-fiscal/carta-correcao-dialog'
import { aplicarEventoManifesto, eventoManifestoConcluido, gravarManifestoNasNotas, mensagemEventoManifesto, transmitirEventoManifesto } from '@/components/nota-fiscal/evento-manifesto'
import { ComplementarDialog } from '@/components/nota-fiscal/complementar-dialog'
import { ManifestacaoDialog } from '@/components/nota-fiscal/manifestacao-dialog'
import { ManifestoDialog } from '@/components/nota-fiscal/manifesto-dialog'
import { VisualizarNotaDialog } from '@/components/nota-fiscal/visualizar-nota-dialog'
import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { BottomSheet } from '@/components/ui/mobile/bottom-sheet'

const statusStyles: Record<InvoiceStatus, string> = {
  Autorizada: 'bg-[#a3d977] text-[#1f3d12]',
  'Autorizada/CC': 'bg-[#a3d977] text-[#1f3d12]',
  Cancelada: 'bg-[#f6d0cc] text-[#8a1f15]',
  Rejeitada: 'bg-[#f6d0cc] text-[#8a1f15]',
  Pendente: 'bg-[#fbe6a6] text-[#6b4e00]',
  'Não enviada': 'bg-[#e7e9e8] text-[#5b625f]',
}

export type LinhaNota = Invoice & { notaEmitida?: NotaFiscalEmitida; manifestacao?: ManifestacaoDestinatario }

const rascunhoActions: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'view', label: 'Visualizar nota', icon: FileText },
  { id: 'edit', label: 'Editar nota', icon: Pencil },
  { id: 'emit', label: 'Emitir nota', icon: FileOutput },
  { id: 'delete', label: 'Excluir nota', icon: Trash },
  { id: 'events', label: 'Histórico de eventos', icon: ScrollText },
]

const imprimirCarta = { id: 'cce-print', label: 'Imprimir carta de correção', icon: Printer }

const headers = ['Data emissão', 'Série / Nº NFe', 'Cliente/Fornecedor', 'Emitente', 'Propriedade']

const nfeActions: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'view', label: 'Visualizar PDF da nota', icon: Eye },
  { id: 'xml', label: 'Compartilhar XML e PDF da nota', icon: Download },
  { id: 'clone', label: 'Clonar nota', icon: Copy },
  { id: 'cce', label: 'Emitir carta de correção', icon: FilePen },
  { id: 'cancel', label: 'Cancelar nota', icon: Ban },
  { id: 'return', label: 'Devolver nota', icon: Undo2 },
  { id: 'complement', label: 'Emitir NF-e complementar', icon: FilePlus },
  { id: 'email', label: 'Enviar e-mail', icon: Mail },
  { id: 'consultar', label: 'Consultar na SEFAZ', icon: Search },
  { id: 'events', label: 'Histórico de eventos', icon: ScrollText },
]

const copiarChaveAcesso = { id: 'copy-key', label: 'Copiar chave de acesso da nota', icon: Copy }
const emitirMdfe = { id: 'mdfe', label: 'Emitir Manifesto (MDFe)', icon: FileText }
const editarMdfe = { id: 'mdfe-edit', label: 'Editar MDFe', icon: Pencil }
const excluirMdfe = { id: 'mdfe-delete', label: 'Excluir MDFe', icon: Trash }
const baixarMdfe = { id: 'mdfe-xml', label: 'Baixar XML - PDF', icon: Download }
const imprimirMdfe = { id: 'mdfe-print', label: 'Imprimir MDFe', icon: Printer }
const emailMdfe = { id: 'mdfe-email', label: 'Enviar e-mail', icon: Mail }
const encerrarMdfeAberto = {
  id: 'mdfe-close-open',
  label: 'Encerrar MDF-e aberto na SEFAZ',
  icon: Flag,
}
const vincularMdfeAberto = {
  id: 'mdfe-link-open',
  label: 'Usar MDF-e aberto como autorizado',
  icon: CircleCheck,
}
const mdfeAutorizado: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'mdfe-close', label: 'Encerrar MDFe', icon: Flag },
  { id: 'mdfe-cancel', label: 'Cancelar MDFe', icon: Ban },
  baixarMdfe,
  imprimirMdfe,
  emailMdfe,
]
const mdfeFinalizado: { id: string; label: string; icon: LucideIcon }[] = [
  baixarMdfe,
  imprimirMdfe,
  emailMdfe,
]

export function InvoicesTable({
  rows,
  onChange,
  vazio,
  cteIdParaAbrir,
  onCteDeepLinkConsumido,
}: {
  rows: LinhaNota[]
  onChange?: () => void
  vazio?: string
  cteIdParaAbrir?: string | null
  onCteDeepLinkConsumido?: () => void
}) {
  const router = useRouter()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null)
  const [viewing, setViewing] = useState<Invoice | null>(null)
  const [cteDetalhe, setCteDetalhe] = useState<CteApi | null>(null)
  const [statusOverride, setStatusOverride] = useState<Record<string, InvoiceStatus>>({})
  const [feedback, setFeedback] = useState<string | null>(null)
  const [feedbackErro, setFeedbackErro] = useState(false)
  const [emitindo, setEmitindo] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [linhaPdf, setLinhaPdf] = useState<LinhaNota | null>(null)
  const pedidoPdf = useRef(0)
  const [pdfNome, setPdfNome] = useState('')
  const [pdfTitulo, setPdfTitulo] = useState('Visualizar nota')
  const [pdfEmissao, setPdfEmissao] = useState(true)
  const [eventos, setEventos] = useState<LinhaNota | null>(null)
  const [emailNota, setEmailNota] = useState<LinhaNota | null>(null)
  const [emailTipo, setEmailTipo] = useState<'nfe' | 'mdfe'>('nfe')
  const [manifestoNota, setManifestoNota] = useState<LinhaNota | null>(null)
  const [encerrarNota, setEncerrarNota] = useState<LinhaNota | null>(null)
  /** Encerramento do MDF-e aberto citado na rejeição 611 (não o manifesto local da nota). */
  const [encerrarBloqueioNotaId, setEncerrarBloqueioNotaId] = useState<string | null>(null)
  const [cartaNota, setCartaNota] = useState<LinhaNota | null>(null)
  const [cancelarNotaAlvo, setCancelarNotaAlvo] = useState<LinhaNota | null>(null)
  const [cancelarMdfeAlvo, setCancelarMdfeAlvo] = useState<LinhaNota | null>(null)
  const [manifestacaoNota, setManifestacaoNota] = useState<LinhaNota | null>(null)
  const [complementoNota, setComplementoNota] = useState<LinhaNota | null>(null)
  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id))

  useEffect(() => {
    setSelected(new Set())
    setMenu(null)
  }, [rows])

  useEffect(() => {
    if (!cteIdParaAbrir) return
    const alvo = rows.find((row) => {
      const detalhe = (row as LinhaNota & { cteDetalhe?: CteApi }).cteDetalhe
      return detalhe?.id === cteIdParaAbrir || row.id === `cte:${cteIdParaAbrir}`
    })
    const detalhe = alvo
      ? (alvo as LinhaNota & { cteDetalhe?: CteApi }).cteDetalhe
      : undefined
    if (!detalhe) return
    setCteDetalhe(detalhe)
    onCteDeepLinkConsumido?.()
  }, [cteIdParaAbrir, rows, onCteDeepLinkConsumido])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    function tecla(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    const mobile = window.matchMedia('(max-width: 639px)').matches
    document.addEventListener('keydown', tecla)
    if (!mobile) {
      window.addEventListener('scroll', close, true)
      window.addEventListener('resize', close)
    }
    return () => {
      document.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [menu])

  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(rows.map((row) => row.id)))

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  function openMenu(event: React.MouseEvent<HTMLButtonElement>, id: string) {
    if (menu?.id === id) {
      setMenu(null)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const nota = rows.find((row) => row.id === id)
    const width = nota?.origem === 'contra' ? 280 : nota?.situacao === 'Não enviada' ? 240 : 280
    const height = nota?.origem === 'contra' ? 440 : nota?.situacao === 'Não enviada' ? 280 : temCarta(nota) ? 540 : 500
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))
    const top = rect.bottom + height > window.innerHeight ? Math.max(8, rect.top - height) : rect.bottom + 6
    setMenu({ id, top, left })
  }

  function informar(texto: string, erro = false) {
    setFeedbackErro(erro)
    setFeedback(texto)
  }

  useEffect(() => {
    if (!feedback) return
    const tempo = feedbackErro ? 9000 : 4500
    const timer = window.setTimeout(() => setFeedback(null), tempo)
    return () => window.clearTimeout(timer)
  }, [feedback, feedbackErro])

  async function abrirDanfe(pedido: number, gerar: () => Promise<File>, titulo: string, emissao: boolean, nome: string) {
    setFeedback(null)
    setGerandoPdf(true)
    if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    setPdfUrl(null)
    setPdfTitulo(titulo)
    setPdfEmissao(emissao)
    setPdfNome(nome)
    try {
      const arquivo = await gerar()
      if (pedidoPdf.current !== pedido) return
      setPdfUrl(URL.createObjectURL(arquivo))
      setGerandoPdf(false)
    } catch (erro) {
      if (pedidoPdf.current !== pedido) return
      setGerandoPdf(false)
      informar(erro instanceof Error ? erro.message : 'Não foi possível abrir o DANFE em PDF.', true)
    }
  }

  async function visualizar(invoice: LinhaNota) {
    if (invoice.modeloDocumento === '57') {
      const detalhe = (invoice as LinhaNota & { cteDetalhe?: CteApi }).cteDetalhe
      if (detalhe) {
        setCteDetalhe(detalhe)
        return
      }
      if (invoice.xmlContra) {
        informar('CT-e importado. Use Compartilhar XML para baixar o arquivo.')
        return
      }
    }
    const pedido = ++pedidoPdf.current
    if (invoice.origem === 'contra') {
      if (!invoice.xmlContra) {
        setViewing(invoice)
        informar('A SEFAZ enviou só o resumo desta nota. O XML completo ainda não veio na distribuição.')
        return
      }
      const xml = invoice.xmlContra
      const dados = danfeDeXmlNfe(xml)
      setLinhaPdf(invoice)
      await abrirDanfe(
        pedido,
        async () => {
          if (dados) return pdfDeDados(dados, `DANFE-${invoice.numero}.pdf`)
          return pdfDoXml(xml, `DANFE-${invoice.numero}.pdf`)
        },
        'Visualizar nota',
        false,
        invoice.chave || invoice.numero,
      )
      return
    }
    if (!invoice.notaEmitida) {
      setViewing(invoice)
      return
    }
    const nota = invoice.notaEmitida
    setLinhaPdf(invoice)
    await abrirDanfe(
      pedido,
      () => pdfDaNota(nota),
      nota.finalidade === 'complementar' ? 'Nota complementar' : 'Visualizar nota',
      nota.status !== 'AUTORIZADA',
      nota.id,
    )
  }

  async function imprimirCartaCorrecao(invoice: LinhaNota) {
    const nota = invoice.notaEmitida
    if (!nota || !temCarta(invoice)) {
      informar('Essa nota ainda não tem carta de correção registrada.', true)
      return
    }
    const arquivo = await pdfDaCarta(nota)
    pedidoPdf.current += 1
    setLinhaPdf(null)
    setGerandoPdf(false)
    if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    setPdfTitulo('Carta de correção')
    setPdfEmissao(false)
    setPdfNome(`CC-e-${nota.numeroNota}`)
    setPdfUrl(URL.createObjectURL(arquivo))
  }

  async function imprimirManifesto(invoice: LinhaNota) {
    const nota = invoice.notaEmitida
    if (!nota?.manifesto) {
      informar('Essa nota não tem manifesto para imprimir.', true)
      return
    }
    // Sem chave local (recusa 611): tenta o MDF-e aberto citado pela SEFAZ
    let notaPdf = nota
    if (!nota.manifesto.chave || nota.manifesto.chave.replace(/\D/g, '').length !== 44) {
      const bloqueio = lerMdfeNaoEncerrado(nota.manifesto.motivo)
      if (!bloqueio) {
        informar(
          'Esse MDF-e foi recusado e não tem chave/XML para imprimir. Use “Encerrar MDF-e aberto na SEFAZ” se a rejeição for 611.',
          true,
        )
        return
      }
      notaPdf = {
        ...nota,
        manifesto: {
          ...nota.manifesto,
          chave: bloqueio.chave,
          numero: bloqueio.numero,
          serie: bloqueio.serie,
          protocolo: bloqueio.protocolo,
          status: 'AUTORIZADO',
          cStat: '100',
          motivo: `DAMDFE do MDF-e aberto na SEFAZ (nº ${bloqueio.numero}) citado na rejeição 611.`,
        },
      }
      informar(
        `Montando DAMDFE do MDF-e ${bloqueio.serie}/${bloqueio.numero} (aberto na SEFAZ). Confira os dados — não há XML local.`,
        false,
      )
    }
    try {
      const arquivo = await pdfDoManifesto(notaPdf)
      pedidoPdf.current += 1
      setLinhaPdf(null)
      setGerandoPdf(false)
      if (pdfUrl) URL.revokeObjectURL(pdfUrl)
      setPdfTitulo('DAMDFE')
      setPdfEmissao(false)
      setPdfNome(`DAMDFE-${notaPdf.manifesto?.numero || nota.manifesto.numero}`)
      setPdfUrl(URL.createObjectURL(arquivo))
    } catch (erro) {
      informar(erro instanceof Error ? erro.message : 'Não foi possível montar o DAMDFE.', true)
    }
  }

  async function consultar(invoice: LinhaNota) {
    if (invoice.origem === 'contra') {
      informar('Consulta de protocolo vale para notas emitidas. Use a distribuição para notas recebidas.', true)
      return
    }
    if (!invoice.notaEmitida) {
      informar('Essa nota de exemplo não é consultada na SEFAZ.', true)
      return
    }
    const chave = invoice.notaEmitida.chaveAcesso.replace(/\D/g, '')
    if (chave.length !== 44) {
      informar('A chave de acesso da nota está incompleta.', true)
      return
    }
    if (emitindo) return
    setEmitindo(true)
    const ambiente = ambienteDe(invoice.notaEmitida.ambiente)
    informar(`Consultando a nota na SEFAZ de ${nomeAmbiente(ambiente)}...`)
    const retorno = await consultarNota(invoice.notaEmitida)
    if (retorno.cancelada && invoice.notaEmitida.status === 'AUTORIZADA') {
      gravarNota({
        ...invoice.notaEmitida,
        status: 'CANCELADA',
        motivoSefaz: retorno.xMotivo,
        cStat: retorno.cStat,
        protocoloCancelamento: retorno.protocolo || invoice.notaEmitida.protocoloCancelamento,
        dhCancelamento: retorno.dhRecbto || invoice.notaEmitida.dhCancelamento,
      })
      onChange?.()
    } else if (retorno.autorizado && retorno.protocolo && invoice.notaEmitida.status !== 'AUTORIZADA' && invoice.notaEmitida.status !== 'CANCELADA') {
      gravarNota({
        ...invoice.notaEmitida,
        status: 'AUTORIZADA',
        protocolo: retorno.protocolo,
        dhAutorizacao: retorno.dhRecbto || invoice.notaEmitida.dhAutorizacao,
        motivoSefaz: retorno.xMotivo,
        cStat: retorno.cStat,
      })
      onChange?.()
    }
    setEmitindo(false)
    informar(mensagemConsulta(invoice.numero, retorno, ambiente), !(retorno.cStat === '100' || retorno.cStat === '101'))
  }

  async function cancelar(invoice: LinhaNota, justificativa: string) {
    if (!invoice.notaEmitida) {
      informar('Essa nota de exemplo não é transmitida à SEFAZ.', true)
      return
    }
    if (invoice.notaEmitida.status !== 'AUTORIZADA' || !invoice.notaEmitida.protocolo) {
      informar('Só uma nota autorizada pela SEFAZ pode ser cancelada.', true)
      return
    }
    setEmitindo(true)
    const ambiente = ambienteDe(invoice.notaEmitida.ambiente)
    informar(`Transmitindo o cancelamento para a SEFAZ de ${nomeAmbiente(ambiente)}...`)
    const retorno = await cancelarNota(invoice.notaEmitida, justificativa)
    gravarNota(aplicarCancelamento(invoice.notaEmitida, retorno))
    onChange?.()
    setEmitindo(false)
    informar(mensagemCancelamento(invoice.numero, retorno, ambiente), !(retorno.autorizado || retorno.cStat === '218' || retorno.cStat === '573'))
  }

  async function cancelarManifesto(invoice: LinhaNota, justificativa: string) {
    const nota = invoice.notaEmitida
    const manifesto = nota?.manifesto
    if (!nota || !manifesto || manifesto.status !== 'AUTORIZADO' || !manifesto.protocolo) {
      informar('Só um manifesto autorizado pela SEFAZ pode ser cancelado.', true)
      return
    }
    if (emitindo) return
    setEmitindo(true)
    const ambiente = ambienteDe(manifesto.ambiente || nota.ambiente)
    informar(`Transmitindo o cancelamento do manifesto para a SEFAZ de ${nomeAmbiente(ambiente)}...`)
    const retorno = await transmitirEventoManifesto(nota, 'cancelar', { justificativa })
    gravarManifestoNasNotas(nota, aplicarEventoManifesto(manifesto, 'cancelar', retorno))
    onChange?.()
    setEmitindo(false)
    informar(mensagemEventoManifesto('cancelar', retorno, ambiente), !eventoManifestoConcluido('cancelar', retorno))
  }

  async function emitir(invoice: LinhaNota) {
    if (emitindo) return
    if (!invoice.notaEmitida) {
      informar('Essa nota de exemplo não é transmitida à SEFAZ.', true)
      return
    }
    setEmitindo(true)
    const ambiente = ambienteDaEmissao(invoice.notaEmitida)
    informar(`Transmitindo a nota para a SEFAZ de ${nomeAmbiente(ambiente)}...`)
    try {
      const { nota: atualizada, retorno } = await transmitirNotaComRetryDuplicidade(
        invoice.notaEmitida,
        {
          onTentativa: ({ tentativa, numero, cStat }) => {
            informar(
              `Duplicidade ${cStat} no nº ${numero}. Avançando numeração (tentativa ${tentativa}/3)…`,
              true,
            )
          },
        },
      )
      gravarNota(atualizada)
      onChange?.()
      let texto = mensagemSefaz(atualizada.numeroNota, retorno, atualizada.ambiente || ambiente)
      if (retorno.autorizado && atualizada.ambiente === 'producao') {
        const email = await dispararEmailAutomaticoPosAutorizacao(atualizada, {
          emitenteNome: invoice.emitente,
        })
        if (email.enviado) texto += ` E-mail enviado para ${email.destino?.join(', ')}.`
        else if (email.aviso) texto += ` ${email.aviso}`
      }
      informar(texto, !retorno.autorizado)
    } catch (erro) {
      informar(erro instanceof Error ? erro.message : 'Falha ao transmitir a nota.', true)
    } finally {
      setEmitindo(false)
    }
  }

  function runAction(actionId: string, invoice: LinhaNota) {
    setMenu(null)
    if (actionId === 'view') {
      void visualizar(invoice)
      return
    }
    if (actionId === 'cce-print') {
      void imprimirCartaCorrecao(invoice)
      return
    }
    if (actionId === 'edit') {
      router.push(`/emitir?id=${invoice.id}`)
      return
    }
    if (actionId === 'emit') {
      void emitir(invoice)
      return
    }
    if (actionId === 'delete') {
      void excluirNotaEmitidaLocal(invoice.id)
        .then(() => {
          onChange?.()
          setFeedback(`Nota ${invoice.numero} excluída.`)
        })
        .catch((error: unknown) => {
          setFeedback(error instanceof Error ? error.message : 'Não foi possível excluir a nota.')
        })
      return
    }
    if (actionId === 'events') {
      setEventos(invoice)
      return
    }
    if (actionId === 'copy-key') {
      const chave = (invoice.chave || invoice.notaEmitida?.chaveAcesso || '').replace(/\D/g, '')
      if (chave.length !== 44) {
        informar('Essa nota ainda não tem chave de acesso.', true)
        return
      }
      void navigator.clipboard.writeText(chave).then(
        () => informar('Chave de acesso copiada.'),
        () => informar('Não foi possível copiar a chave.', true),
      )
      return
    }
    if (actionId === 'email' || actionId === 'mdfe-email') {
      setEmailTipo(actionId === 'mdfe-email' ? 'mdfe' : 'nfe')
      setEmailNota(invoice)
      return
    }
    if (actionId === 'mdfe-xml') {
      const xml = invoice.notaEmitida?.manifesto?.xml
      if (!xml) {
        informar('Essa nota ainda não tem manifesto autorizado para descarregar.', true)
        return
      }
      const blob = new Blob([xml], { type: 'application/xml' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `MDFe-${invoice.numero}.xml`
      anchor.click()
      URL.revokeObjectURL(url)
      informar(`XML do manifesto da nota ${invoice.numero} descarregado.`)
      return
    }
    if (actionId === 'xml') {
      if (invoice.origem === 'contra') {
        void baixarXmlPdfContra(invoice)
        return
      }
      void (async () => {
        try {
          if (invoice.notaEmitida) {
            await baixarPacoteNota(invoice)
            return
          }
          downloadInvoiceXml(invoice)
          informar(`XML da nota ${invoice.numero} descarregado.`)
        } catch (erro) {
          informar(erro instanceof Error ? erro.message : 'Não foi possível baixar o XML/PDF.', true)
        }
      })()
      return
    }
    if (actionId === 'cancel') {
      if (!invoice.notaEmitida || invoice.notaEmitida.status !== 'AUTORIZADA' || !invoice.notaEmitida.protocolo) {
        informar('Só uma nota autorizada pela SEFAZ pode ser cancelada.', true)
        return
      }
      setCancelarNotaAlvo(invoice)
      return
    }
    if (actionId === 'consultar') {
      void consultar(invoice)
      return
    }
    if (actionId === 'manifestar') {
      const chave = (invoice.chave || '').replace(/\D/g, '')
      if (invoice.origem !== 'contra' || chave.length !== 44) {
        informar('Só uma nota recebida da SEFAZ pode ser manifestada.', true)
        return
      }
      if (invoice.situacao === 'Cancelada') {
        informar('Nota cancelada não recebe manifestação do destinatário.', true)
        return
      }
      if (!invoice.produtorId) {
        informar('Essa nota não está vinculada a um produtor cadastrado.', true)
        return
      }
      setManifestacaoNota(invoice)
      return
    }
    if (actionId === 'return') {
      if (invoice.origem === 'contra') {
        const chave = (invoice.chave || '').replace(/\D/g, '')
        if (chave.length !== 44) {
          informar('Essa nota ainda não tem chave de acesso para devolução.', true)
          return
        }
        if (invoice.situacao === 'Cancelada') {
          informar('Nota cancelada não pode ser devolvida.', true)
          return
        }
        if (!invoice.xmlContra) {
          informar('A SEFAZ enviou só o resumo desta nota. O XML completo ainda não veio na distribuição.', true)
          return
        }
        router.push(`/emitir?devolucaoContra=${chave}`)
        return
      }
      const nota = invoice.notaEmitida
      const chave = nota?.chaveAcesso.replace(/\D/g, '') || ''
      if (!nota || nota.status !== 'AUTORIZADA' || !nota.protocolo || chave.length !== 44) {
        informar('Só uma nota autorizada pela SEFAZ pode ser devolvida.', true)
        return
      }
      router.push(`/emitir?devolucao=${nota.id}`)
      return
    }
    if (actionId === 'revisar-compras') {
      const chave = (invoice.chave || invoice.notaEmitida?.chaveAcesso || '').replace(/\D/g, '')
      if (invoice.origem !== 'contra' || chave.length !== 44) {
        informar('Só uma nota recebida da SEFAZ pode ir para Compras.', true)
        return
      }
      if (invoice.situacao === 'Cancelada') {
        informar('Nota cancelada não pode ser lançada em Compras.', true)
        return
      }
      if (!invoice.xmlContra) {
        informar('A SEFAZ enviou só o resumo. Aguarde o XML completo na distribuição.', true)
        return
      }
      router.push(`/compras/revisar/${chave}`)
      return
    }
    if (actionId === 'contranota') {
      const chave = (invoice.chave || invoice.notaEmitida?.chaveAcesso || '').replace(/\D/g, '')
      if (invoice.origem !== 'contra' || chave.length !== 44) {
        informar('Só uma nota recebida da SEFAZ pode gerar contranota.', true)
        return
      }
      if (invoice.situacao === 'Cancelada') {
        informar('Nota cancelada não pode gerar contranota.', true)
        return
      }
      if (!invoice.xmlContra) {
        informar('A SEFAZ enviou só o resumo desta nota. O XML completo ainda não veio na distribuição.', true)
        return
      }
      router.push(`/emitir?contranota=${chave}`)
      return
    }
    if (actionId === 'cce') {
      const nota = invoice.notaEmitida
      if (!nota || nota.status !== 'AUTORIZADA' || !nota.protocolo || nota.chaveAcesso.replace(/\D/g, '').length !== 44) {
        informar('Só uma nota autorizada pela SEFAZ pode receber carta de correção.', true)
        return
      }
      setCartaNota(invoice)
      return
    }
    if (actionId === 'clone') {
      if (!invoice.notaEmitida) {
        informar('Essa nota de exemplo não pode ser clonada.', true)
        return
      }
      router.push(`/emitir?clonar=${invoice.notaEmitida.id}`)
      return
    }
    if (actionId === 'complement') {
      const nota = invoice.notaEmitida
      if (!nota || nota.status !== 'AUTORIZADA' || !nota.protocolo || nota.chaveAcesso.replace(/\D/g, '').length !== 44) {
        informar('Só uma nota autorizada pela SEFAZ pode ser complementada.', true)
        return
      }
      setComplementoNota(invoice)
      return
    }
    if (actionId === 'mdfe' || actionId === 'mdfe-edit') {
      if (invoice.origem === 'contra' && invoice.situacao === 'Cancelada') {
        informar('Nota cancelada não pode gerar manifesto.', true)
        return
      }
      if (!invoice.notaEmitida || invoice.notaEmitida.status !== 'AUTORIZADA' || !invoice.notaEmitida.protocolo) {
        informar('Só uma nota autorizada pela SEFAZ pode gerar o manifesto.', true)
        return
      }
      if ((invoice.chave || invoice.notaEmitida.chaveAcesso).replace(/\D/g, '').length !== 44) {
        informar('Essa nota ainda não tem chave de acesso para o manifesto.', true)
        return
      }
      const manifestoAtual = invoice.notaEmitida.manifesto
      const situacaoManifesto = manifestoAtual?.status
      if (situacaoManifesto === 'ENCERRADO' || situacaoManifesto === 'CANCELADO') {
        informar('Esse manifesto já foi encerrado ou cancelado. Baixe o XML ou imprima o DAMDFE.', true)
        return
      }
      if (situacaoManifesto === 'AUTORIZADO' && manifestoAtual && !manifestoInconsistente(manifestoAtual)) {
        informar(`O manifesto desta nota já está autorizado. Protocolo ${manifestoAtual.protocolo}.`)
        return
      }
      setManifestoNota(invoice)
      return
    }
    if (actionId === 'mdfe-delete') {
      const manifesto = invoice.notaEmitida?.manifesto
      if (!manifesto) {
        informar('Esta nota não tem manifesto para excluir.', true)
        return
      }
      if (!manifestoPodeExcluirLocal(manifesto)) {
        informar(
          'Só é possível excluir manifesto em rascunho, rejeitado/recusado ou com autorização inconsistente (ex.: chave/data antiga). Manifestos autorizados válidos devem ser cancelados na SEFAZ.',
          true,
        )
        return
      }
      if (invoice.origem === 'contra' && invoice.chave) {
        gravarManifestoContra(invoice.chave)
        onChange?.()
        informar('Manifesto excluído. A NF-e vinculada ficou livre para nova emissão de MDF-e.')
        return
      }
      const ids = new Set(manifesto.rascunho?.notaIds?.length ? manifesto.rascunho.notaIds : [invoice.id])
      const notas = lerNotasEmitidas()
      for (const item of notas) {
        if (!ids.has(item.id) || !item.manifesto) continue
        if (!manifestoPodeExcluirLocal(item.manifesto)) continue
        const semManifesto = { ...item }
        delete semManifesto.manifesto
        gravarNota(semManifesto)
      }
      onChange?.()
      informar('Manifesto excluído. A NF-e vinculada ficou livre para nova emissão de MDF-e.')
      return
    }
    if (actionId === 'mdfe-cancel') {
      if (invoice.notaEmitida?.manifesto?.status !== 'AUTORIZADO' || !invoice.notaEmitida.manifesto.protocolo) {
        informar('Só um manifesto autorizado pela SEFAZ pode ser cancelado.', true)
        return
      }
      setCancelarMdfeAlvo(invoice)
      return
    }
    if (actionId === 'mdfe-close') {
      if (invoice.notaEmitida?.manifesto?.status !== 'AUTORIZADO' || !invoice.notaEmitida.manifesto.protocolo) {
        informar('Só um manifesto autorizado pela SEFAZ pode ser encerrado.', true)
        return
      }
      setEncerrarNota(invoice)
      return
    }
    if (actionId === 'mdfe-link-open') {
      const nota = invoice.notaEmitida
      const manifesto = nota?.manifesto
      const bloqueio = lerMdfeNaoEncerrado(manifesto?.motivo)
      if (!nota || !bloqueio) {
        informar('Não achei chave/protocolo do MDF-e aberto na mensagem da SEFAZ.', true)
        return
      }
      const ok = window.confirm(
        `Vincular o MDF-e ${bloqueio.serie}/${bloqueio.numero} (protocolo ${bloqueio.protocolo}) ` +
          `como AUTORIZADO nesta NF?\n\nUse só se esse manifesto for o da carga desta nota.`,
      )
      if (!ok) return
      const vinculado = {
        ...nota,
        manifesto: {
          ...(manifesto || {}),
          chave: bloqueio.chave,
          numero: bloqueio.numero,
          serie: bloqueio.serie,
          status: 'AUTORIZADO' as const,
          protocolo: bloqueio.protocolo,
          cStat: '100',
          motivo: 'MDF-e autorizado na SEFAZ (vinculado à NF a partir da chave/protocolo confirmados).',
          dhAutorizacao: manifesto?.dhAutorizacao || new Date().toISOString(),
          ambiente: manifesto?.ambiente || nota.ambiente,
          rascunho: manifesto?.rascunho,
        },
      }
      gravarNota(vinculado)
      onChange?.()
      informar(`MDF-e ${bloqueio.serie}/${bloqueio.numero} vinculado como autorizado nesta nota.`, false)
      return
    }
    if (actionId === 'mdfe-close-open') {
      const manifesto = invoice.notaEmitida?.manifesto
      const bloqueio = lerMdfeNaoEncerrado(manifesto?.motivo)
      if (!invoice.notaEmitida || !bloqueio) {
        informar('Não achei chave/protocolo do MDF-e aberto na mensagem da SEFAZ.', true)
        return
      }
      setEncerrarBloqueioNotaId(invoice.notaEmitida.id)
      setEncerrarNota({
        ...invoice,
        notaEmitida: {
          ...invoice.notaEmitida,
          manifesto: {
            chave: bloqueio.chave,
            numero: bloqueio.numero,
            serie: bloqueio.serie,
            status: 'AUTORIZADO',
            protocolo: bloqueio.protocolo,
            cStat: '100',
            motivo: `MDF-e aberto informado na rejeição 611 (nº ${bloqueio.numero}).`,
            ambiente: invoice.notaEmitida.ambiente,
            rascunho: manifesto?.rascunho,
          },
        },
      })
      return
    }
    if (actionId === 'mdfe-print') {
      void imprimirManifesto(invoice)
      return
    }
    const label = [...nfeActions, ...acoesContra, emitirMdfe, editarMdfe, excluirMdfe, ...mdfeAutorizado, ...mdfeFinalizado].find((item) => item.id === actionId)?.label
    setFeedback(`${label} registrado para a nota ${invoice.numero}.`)
  }

  async function baixarXmlPdfContra(invoice: LinhaNota) {
    if (!invoice.xmlContra) {
      informar('A SEFAZ enviou só o resumo desta nota. O XML completo ainda não veio na distribuição.', true)
      return
    }
    try {
      const dados = danfeDeXmlNfe(invoice.xmlContra)
      const pdf = dados
        ? await pdfDeDados(dados, `DANFE-${invoice.numero}.pdf`)
        : await pdfDoXml(invoice.xmlContra, `DANFE-${invoice.numero}.pdf`)
      const xml = new File([invoice.xmlContra], `NFe-${invoice.numero}.xml`, { type: 'application/xml' })
      const resultado = await baixarOuCompartilhar(
        [xml, pdf],
        [xml.name, pdf.name],
        `NF-e ${invoice.serie}/${invoice.numero}`,
      )
      if (resultado === 'cancelado') return
      informar(
        resultado === 'compartilhado'
          ? `XML e DANFE da nota ${invoice.numero} prontos para compartilhar/salvar.`
          : `XML e DANFE da nota ${invoice.numero} descarregados.`,
      )
    } catch (erro) {
      informar(erro instanceof Error ? erro.message : 'Não foi possível gerar o PDF do DANFE.', true)
    }
  }

  async function baixarPacoteNota(invoice: LinhaNota) {
    if (invoice.origem === 'contra') {
      await baixarXmlPdfContra(invoice)
      return
    }
    try {
      const arquivos: File[] = []
      const nomes: string[] = []
      const xml = invoice.notaEmitida?.xmlAutorizado
      if (xml) {
        arquivos.push(new File([xml], `NFe-${invoice.numero}.xml`, { type: 'application/xml' }))
        nomes.push(`NFe-${invoice.numero}.xml`)
      }
      if (pdfUrl) {
        const blob = await fetch(pdfUrl).then((res) => {
          if (!res.ok) throw new Error('Não consegui ler o PDF gerado.')
          return res.blob()
        })
        arquivos.push(new File([blob], `DANFE-${invoice.numero}.pdf`, { type: 'application/pdf' }))
        nomes.push(`DANFE-${invoice.numero}.pdf`)
      } else if (invoice.notaEmitida) {
        const pdf = await pdfDaNota(invoice.notaEmitida)
        arquivos.push(pdf)
        nomes.push(pdf.name || `DANFE-${invoice.numero}.pdf`)
      }
      if (arquivos.length === 0) {
        informar('Não há XML/PDF para baixar nesta nota.', true)
        return
      }
      const resultado = await baixarOuCompartilhar(arquivos, nomes, `NF-e ${invoice.serie}/${invoice.numero}`)
      if (resultado === 'cancelado') return
      informar(
        resultado === 'compartilhado'
          ? `Arquivos da nota ${invoice.numero} prontos para compartilhar/salvar.`
          : xml
            ? `XML e DANFE da nota ${invoice.numero} descarregados.`
            : `DANFE da nota ${invoice.numero} descarregado.`,
      )
    } catch (erro) {
      informar(erro instanceof Error ? erro.message : 'Não foi possível baixar o XML/PDF.', true)
    }
  }

  const menuInvoice = rows.find((row) => row.id === menu?.id)

  function notasXmlSelecionadas() {
    return rows
      .filter((row) => selected.has(row.id))
      .map((row) => ({
        numero: row.numero,
        chave: row.chave || row.notaEmitida?.chaveAcesso,
        xml: row.origem === 'contra' ? row.xmlContra : row.notaEmitida?.xmlAutorizado,
      }))
      .filter((item) => Boolean(item.xml))
  }

  function alternarConferencia(invoice: LinhaNota) {
    const proxima: 'pendente' | 'conferida' = invoice.conferencia === 'conferida' ? 'pendente' : 'conferida'
    if (invoice.origem === 'contra') {
      const chave = (invoice.chave || '').replace(/\D/g, '')
      if (chave.length !== 44) {
        informar('Essa nota ainda não tem chave de acesso para conferência.', true)
        return
      }
      gravarConferenciaContra(chave, proxima)
      onChange?.()
      informar(proxima === 'conferida' ? `Nota ${invoice.numero} marcada como conferida.` : `Conferência da nota ${invoice.numero} desfeita.`)
      return
    }
    if (!invoice.notaEmitida) {
      informar('Essa nota de exemplo não guarda conferência.', true)
      return
    }
    gravarNota({ ...invoice.notaEmitida, conferencia: proxima })
    onChange?.()
    informar(proxima === 'conferida' ? `Nota ${invoice.numero} marcada como conferida.` : `Conferência da nota ${invoice.numero} desfeita.`)
  }

  function exportarSelecionadasDominio() {
    const retorno = exportarXmlDominio(notasXmlSelecionadas())
    if (!retorno.ok) {
      informar(retorno.erro, true)
      return
    }
    informar(`ZIP Domínio com ${retorno.quantidade} XML(s) descarregado.`)
  }

  async function enviarSelecionadasDominio() {
    if (emitindo) return
    setEmitindo(true)
    informar('Montando o pacote Domínio para o contador...')
    try {
      const retorno = await enviarPacoteDominioPorEmail(notasXmlSelecionadas())
      informar(`Pacote com ${retorno.quantidade} XML(s) enviado para ${retorno.destino}.`)
    } catch (error) {
      informar(error instanceof Error ? error.message : 'Não foi possível enviar o pacote.', true)
    } finally {
      setEmitindo(false)
    }
  }

  return (
    <div className="flex flex-col">
      {feedback && (
        <p className={`border-b px-4 py-2 text-sm font-medium ${feedbackErro ? 'border-[#e7b2ac] bg-[#fdeceb] text-[#8a1f15]' : 'border-[#e3e6e4] bg-[#f0f8f2] text-[#1a8f40]'}`}>
          {feedback}
        </p>
      )}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-[#e3e6e4] bg-[#f7f9f8] px-4 py-2.5">
          <span className="text-sm font-medium text-[#2b2f2d]">{selected.size} selecionada(s)</span>
          <button
            type="button"
            onClick={exportarSelecionadasDominio}
            className="rounded-md bg-[#1fa34a] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1a8f40]"
          >
            Exportar XML (Domínio)
          </button>
          <button
            type="button"
            disabled={emitindo}
            onClick={() => void enviarSelecionadasDominio()}
            className="rounded-md border border-[#1fa34a] px-3 py-1.5 text-xs font-bold text-[#1fa34a] hover:bg-[#e8f7ee] disabled:opacity-50"
          >
            Enviar pacote ao contador
          </button>
        </div>
      )}
      {/* App / celular: cards */}
      <div className="sm:hidden">
        {rows.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-[#5b625f]">{vazio || 'Nenhuma nota encontrada.'}</p>
        ) : (
          <ul className="grid gap-3 p-3">
            {rows.map((inv) => {
              const isSelected = selected.has(inv.id)
              const situacao = statusOverride[inv.id] ?? inv.situacao
              return (
                <li
                  key={inv.id}
                  className={`min-w-0 rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm ${
                    isSelected ? 'ring-2 ring-primary/25' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox
                      checked={isSelected}
                      onChange={() => toggle(inv.id)}
                      label={`Selecionar nota ${inv.numero}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold leading-snug text-[#1d201f] [overflow-wrap:anywhere]">
                            {inv.cliente || 'Sem cliente'}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#5b625f]">
                            <BadgeModelo modelo={inv.modeloDocumento} />
                            <span>
                              {inv.dataEmissao} · {inv.serie} / {inv.numero}
                            </span>
                          </p>
                          {inv.modeloDocumento === '57' && (inv.percursoCte || inv.placaCte) ? (
                            <p className="mt-1 text-[11px] text-[#5b625f]">
                              {[inv.percursoCte, inv.placaCte ? `Placa ${inv.placaCte}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          aria-label={`Mais ações para nota ${inv.numero}`}
                          aria-expanded={menu?.id === inv.id}
                          onClick={(event) => openMenu(event, inv.id)}
                          className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-[#f5f7f6] text-[#2b2f2d] shadow-sm ring-1 ring-[#e3e6e4]"
                        >
                          <List className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                      <dl className="mt-3 space-y-1.5 text-xs">
                        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
                          <dt className="text-[#5b625f]">Emitente</dt>
                          <dd className="min-w-0 break-words text-right font-semibold text-[#3c4240] [overflow-wrap:anywhere]">
                            {inv.emitente || '—'}
                          </dd>
                        </div>
                        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
                          <dt className="text-[#5b625f]">Propriedade</dt>
                          <dd className="min-w-0 break-words text-right font-semibold text-[#3c4240] [overflow-wrap:anywhere]">
                            {inv.propriedade || '—'}
                          </dd>
                        </div>
                        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
                          <dt className="text-[#5b625f]">Valor</dt>
                          <dd
                            className={`text-right text-sm font-bold tabular-nums ${
                              inv.tipo === 'receita' ? 'text-[#1fa34a]' : 'text-[#d93025]'
                            }`}
                          >
                            {inv.tipo === 'despesa' && '- '}
                            {formatBRL(inv.valor)}
                          </dd>
                        </div>
                      </dl>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap ${statusStyles[situacao]}`}
                        >
                          {situacao}
                        </span>
                        {inv.notaEmitida?.manifesto?.status ? (
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                              manifestoInconsistente(inv.notaEmitida.manifesto) ||
                              inv.notaEmitida.manifesto.status === 'REJEITADO' ||
                              inv.notaEmitida.manifesto.status === 'RECUSADO'
                                ? 'bg-[#fde8e6] text-[#8a1f15]'
                                : 'bg-[#eef6ff] text-[#1d4ed8]'
                            }`}
                          >
                            MDF-e{' '}
                            {manifestoInconsistente(inv.notaEmitida.manifesto)
                              ? 'Inconsistente'
                              : rotuloMdfe(inv.notaEmitida.manifesto.status)}
                          </span>
                        ) : null}
                        {situacao !== 'Não enviada' ? (
                          <button
                            type="button"
                            onClick={() => alternarConferencia(inv)}
                            className="min-h-9 rounded-full border border-[#e3e6e4] px-3 py-1.5 text-xs font-semibold text-[#3c4240]"
                          >
                            {inv.conferencia === 'conferida' ? 'Conferida' : 'Conferir'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void visualizar(inv)}
                          className="min-h-9 rounded-full border border-primary/40 px-3 py-1.5 text-xs font-bold text-primary"
                        >
                          Ver DANFE
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Web / desktop: tabela fluida (sem min-width → sem rolagem horizontal) */}
      <div className="hidden max-h-[560px] max-w-full min-w-0 overflow-x-hidden overflow-y-auto sm:block">
      <table className="w-full table-fixed border-collapse text-sm">
        <colgroup>
          <col className="w-9" />
          <col className="w-[5.25rem]" />
          <col className="w-[6.75rem]" />
          <col />
          <col />
          <col className="w-[9%]" />
          <col className="w-[6.5rem]" />
          <col className="w-[8.5rem]" />
          <col className="w-[6.75rem]" />
          <col className="w-10" />
        </colgroup>
        <thead className="sticky top-0 z-10 bg-white">
          <tr className="border-b border-[#e3e6e4] text-left text-[12px] font-black text-[#2b2f2d]">
            <th scope="col" className="px-1.5 py-3">
              <Checkbox checked={allSelected} onChange={toggleAll} label="Selecionar todas as notas" />
            </th>
            {headers.map((h) => (
              <th key={h} scope="col" className="truncate border-l border-[#e3e6e4] px-1.5 py-3">
                {h}
              </th>
            ))}
            <th scope="col" className="border-l border-[#e3e6e4] px-1.5 py-3 text-right">
              Valor
            </th>
            <th scope="col" className="border-l border-[#e3e6e4] px-1 py-3">
              <span className="sr-only">Indicadores</span>
            </th>
            <th scope="col" className="truncate px-1.5 py-3 text-right">
              Situação
            </th>
            <th scope="col" className="border-l border-[#e3e6e4] px-1 py-3 text-center">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="text-[13px] text-[#2b2f2d]">
          {rows.length === 0 && (
            <tr>
              <td colSpan={10} className="px-4 py-12 text-center text-[#5b625f]">
                {vazio || 'Nenhuma nota encontrada.'}
              </td>
            </tr>
          )}
          {rows.map((inv) => {
            const isSelected = selected.has(inv.id)
            const situacao = statusOverride[inv.id] ?? inv.situacao
            return (
              <tr
                key={inv.id}
                className={`border-b border-[#e3e6e4] transition-colors ${
                  isSelected ? 'bg-[#f0f8f2]' : 'hover:bg-[#f7f9f8]'
                }`}
              >
                <td className="px-1.5 py-3">
                  <Checkbox
                    checked={isSelected}
                    onChange={() => toggle(inv.id)}
                    label={`Selecionar nota ${inv.numero}`}
                  />
                </td>
                <td className="truncate px-1.5 py-3 tabular-nums" title={inv.dataEmissao}>
                  {inv.dataEmissao}
                </td>
                <td className="min-w-0 px-1.5 py-3 tabular-nums" title={`${inv.serie} / ${inv.numero}`}>
                  <span className="flex min-w-0 items-center gap-1">
                    <BadgeModelo modelo={inv.modeloDocumento} />
                    <span className="min-w-0 truncate">{inv.serie}/{inv.numero}</span>
                  </span>
                  {inv.modeloDocumento === '57' && (inv.percursoCte || inv.placaCte) ? (
                    <span className="mt-0.5 block truncate text-[11px] text-[#5b625f]">
                      {[inv.percursoCte, inv.placaCte ? `Placa ${inv.placaCte}` : ''].filter(Boolean).join(' · ')}
                    </span>
                  ) : null}
                </td>
                <td className="min-w-0 truncate px-1.5 py-3" title={inv.cliente}>
                  {inv.cliente}
                </td>
                <td
                  className="min-w-0 px-1.5 py-3"
                  title={[inv.emitente, inv.documento, inv.ie ? `IE ${inv.ie}` : ''].filter(Boolean).join(' · ')}
                >
                  <span className="block truncate">{inv.emitente}</span>
                  {(inv.documento || inv.ie) && (
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {[inv.documento, inv.ie ? `IE ${inv.ie}` : ''].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </td>
                <td className="min-w-0 truncate px-1.5 py-3" title={inv.propriedade}>
                  {inv.propriedade}
                </td>
                <td
                  className={`overflow-hidden truncate px-1.5 py-3 text-right font-bold tabular-nums ${
                    inv.tipo === 'receita' ? 'text-[#1fa34a]' : 'text-[#d93025]'
                  }`}
                  title={`${inv.tipo === 'despesa' ? '- ' : ''}${formatBRL(inv.valor)}`}
                >
                  {inv.tipo === 'despesa' && '- '}
                  {formatBRL(inv.valor)}
                </td>
                <td className="overflow-hidden px-1 py-3">
                  <div className="mx-auto grid w-full max-w-[8.25rem] grid-cols-[1.25rem_minmax(0,1fr)_1.1rem_1.25rem] items-center justify-items-center gap-x-0.5">
                    <span className="inline-flex size-6 items-center justify-center">
                      <IndicadorDetalheNota invoice={inv} onVisualizar={() => void visualizar(inv)} />
                    </span>
                    <span className="inline-flex h-6 w-full min-w-0 items-center justify-center">
                      {inv.origem === 'contra' ? (
                        <IndicadorProcessamentoCompra
                          status={inv.statusProcessamento}
                          onRevisar={() => void runAction('revisar-compras', inv)}
                        />
                      ) : null}
                    </span>
                    <span className="inline-flex size-5 items-center justify-center">
                      {situacao !== 'Não enviada' ? (
                        <IndicadorConferencia
                          conferida={inv.conferencia === 'conferida'}
                          onAlternar={() => alternarConferencia(inv)}
                        />
                      ) : null}
                    </span>
                    <span className="inline-flex size-6 items-center justify-center">
                      {inv.notaEmitida?.manifesto ? (
                        <IndicadorMdfe
                          valor={inv.valor}
                          status={inv.notaEmitida.manifesto.status}
                          motivo={inv.notaEmitida.manifesto.motivo}
                          onTransmitir={manifestoEditavel(inv.notaEmitida.manifesto.status) ? () => setManifestoNota(inv) : undefined}
                        />
                      ) : null}
                    </span>
                  </div>
                </td>
                <td className="min-w-0 px-1 py-3 text-right">
                  <span
                    className={`inline-flex max-w-full truncate rounded-full px-2 py-1 text-xs font-medium ${statusStyles[situacao]}`}
                    title={situacao}
                  >
                    {situacao}
                  </span>
                </td>
                <td className="px-1 py-3 text-center">
                  <button
                    type="button"
                    aria-label={`Mais ações para nota ${inv.numero}`}
                    aria-expanded={menu?.id === inv.id}
                    onClick={(event) => openMenu(event, inv.id)}
                    className="inline-flex size-8 items-center justify-center rounded-md bg-[#f5f7f6] text-[#2b2f2d] shadow-sm ring-1 ring-[#e3e6e4] transition-colors hover:bg-[#eceeed]"
                  >
                    <List className="size-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>

      {menu && menuInvoice ? (
        <>
          {(() => {
            const situacao = statusOverride[menuInvoice.id] ?? situacaoDaNotaFiscal(menuInvoice)
            const invoiceMenu = { ...menuInvoice, situacao }
            const rascunho = situacao === 'Não enviada' || situacao === 'Rejeitada'
            const itensNfe = acoesNota(invoiceMenu)
            const itensMdfe = acoesMdfe(invoiceMenu)
            const itensSheet = acoesSheetMobile(invoiceMenu, situacao)
            return (
              <>
          <button
            type="button"
            aria-label="Fechar ações"
            className="fixed inset-0 z-40 hidden cursor-default sm:block"
            onClick={() => setMenu(null)}
          />
          <div
            role="menu"
            style={{ top: menu.top, left: menu.left }}
            className={`fixed z-50 hidden rounded-lg border border-[#e3e6e4] bg-white py-2 shadow-xl sm:block ${
              menuInvoice.origem === 'contra' ? 'w-[17.5rem]' : rascunho ? 'w-60' : 'w-[17.5rem]'
            }`}
          >
            <ActionGroup
              title={menuInvoice.origem === 'contra' ? 'Ações da Nota Buscada' : 'Ações da Nota Fiscal'}
              items={itensNfe}
              invoice={invoiceMenu}
              onRun={runAction}
            />
            {itensMdfe.length > 0 && (
              <>
                <div className="my-1 border-t border-[#e3e6e4]" />
                <ActionGroup title="Ações do MDFe" items={itensMdfe} invoice={invoiceMenu} onRun={runAction} />
              </>
            )}
          </div>
          <BottomSheet
            open
            tone="primary"
            title={menuInvoice.origem === 'contra' ? 'Ações da Nota Buscada' : 'Ações da Nota Fiscal'}
            onClose={() => setMenu(null)}
          >
            <ActionSheetList items={itensSheet} invoice={invoiceMenu} onRun={runAction} />
          </BottomSheet>
              </>
            )
          })()}
        </>
      ) : null}

      {cteDetalhe ? (
        <CteDetalheDialog
          cte={cteDetalhe}
          onClose={() => setCteDetalhe(null)}
          onAtualizado={(atualizado) => {
            setCteDetalhe(atualizado)
            onChange?.()
          }}
        />
      ) : null}

      <ManifestoDialog
        nota={manifestoNota?.notaEmitida ?? null}
        onOpenChange={(aberto) => {
          if (!aberto) setManifestoNota(null)
        }}
        onConcluido={(texto, erro) => {
          onChange?.()
          informar(texto, erro)
        }}
      />

      <EncerrarManifestoDialog
        nota={encerrarNota?.notaEmitida ?? null}
        onOpenChange={(aberto) => {
          if (!aberto) {
            setEncerrarNota(null)
            setEncerrarBloqueioNotaId(null)
          }
        }}
        onConcluido={(texto, erro) => {
          if (!erro && encerrarBloqueioNotaId) {
            // Libera a NF-e local para emitir novo MDF-e após encerrar o manifesto antigo na SEFAZ
            const notas = lerNotasEmitidas()
            for (const item of notas) {
              if (item.id !== encerrarBloqueioNotaId) continue
              const limpa = { ...item }
              delete limpa.manifesto
              gravarNota(limpa)
            }
            setEncerrarBloqueioNotaId(null)
            onChange?.()
            informar(
              `${texto} Manifesto local removido — pode emitir o MDF-e desta nota novamente.`,
              false,
            )
            return
          }
          onChange?.()
          informar(texto, erro)
        }}
      />

      <CartaCorrecaoDialog
        nota={cartaNota?.notaEmitida ?? null}
        onOpenChange={(aberto) => {
          if (!aberto) setCartaNota(null)
        }}
        onConcluido={(texto, erro) => {
          onChange?.()
          informar(texto, erro)
        }}
      />

      <CancelarDialog
        open={cancelarNotaAlvo !== null}
        titulo="Cancelar NF-e"
        descricao={`Nota ${cancelarNotaAlvo?.serie || ''} / ${cancelarNotaAlvo?.numero || ''}. A justificativa vai para a SEFAZ.`}
        onOpenChange={(aberto) => {
          if (!aberto) setCancelarNotaAlvo(null)
        }}
        onConfirmar={async (justificativa) => {
          if (cancelarNotaAlvo) await cancelar(cancelarNotaAlvo, justificativa)
        }}
      />

      <CancelarDialog
        open={cancelarMdfeAlvo !== null}
        titulo="Cancelar MDF-e"
        descricao={`Manifesto da nota ${cancelarMdfeAlvo?.numero || ''}. A justificativa vai para a SEFAZ.`}
        onOpenChange={(aberto) => {
          if (!aberto) setCancelarMdfeAlvo(null)
        }}
        onConfirmar={async (justificativa) => {
          if (cancelarMdfeAlvo) await cancelarManifesto(cancelarMdfeAlvo, justificativa)
        }}
      />

      <ManifestacaoDialog
        open={manifestacaoNota !== null}
        chave={manifestacaoNota?.chave || ''}
        numero={manifestacaoNota?.numero || ''}
        produtorId={manifestacaoNota?.produtorId || ''}
        onOpenChange={(aberto) => {
          if (!aberto) setManifestacaoNota(null)
        }}
        onConcluido={(texto, erro) => {
          onChange?.()
          informar(texto, erro)
        }}
      />

      <ComplementarDialog
        nota={complementoNota?.notaEmitida ?? null}
        onOpenChange={(aberto) => {
          if (!aberto) setComplementoNota(null)
        }}
        onConcluido={(texto, erro) => {
          onChange?.()
          informar(texto, erro)
        }}
      />

      <EnviarEmailDialog
        open={emailNota !== null}
        notaId={emailNota?.id ?? ''}
        numero={emailNota?.numero ?? ''}
        valor={emailNota?.valor ?? 0}
        onOpenChange={(aberto) => {
          if (!aberto) setEmailNota(null)
        }}
        onEnviar={async (emails) => {
          if (!emailNota) return 'Essa nota não está neste navegador.'
          try {
            await enviarNotaPorEmail(emailNota, emailTipo, emails)
          } catch (falha) {
            return falha instanceof Error ? falha.message : 'O e-mail não foi enviado.'
          }
          const atuais = JSON.parse(lerItem('emails_notas') || '{}') as Record<string, string[]>
          atuais[emailNota.id] = emails
          gravarItem('emails_notas', JSON.stringify(atuais))
          setFeedback(`Nota ${emailNota.numero} enviada para ${emails.join(', ')}.`)
          setFeedbackErro(false)
          setEmailNota(null)
          return null
        }}
      />

      <VisualizarNotaDialog
        open={pdfUrl !== null || gerandoPdf}
        pdfUrl={pdfUrl}
        nomeArquivo={pdfNome}
        emitindo={emitindo}
        titulo={pdfTitulo}
        selo={linhaPdf?.situacao?.startsWith('Autorizada') ? linhaPdf.situacao : null}
        permitirEmissao={pdfEmissao}
        onEnviarEmail={linhaPdf ? () => { setEmailTipo('nfe'); setEmailNota(linhaPdf) } : undefined}
        onBaixarPacote={linhaPdf ? () => void baixarPacoteNota(linhaPdf) : undefined}
        onOpenChange={(aberto) => {
          if (!aberto) {
            pedidoPdf.current += 1
            if (pdfUrl) URL.revokeObjectURL(pdfUrl)
            setPdfUrl(null)
            setGerandoPdf(false)
            setLinhaPdf(null)
          }
        }}
        onEmitir={() => {
          const nota = rows.find((item) => item.notaEmitida?.id === pdfNome)
          if (nota) void emitir(nota)
          if (pdfUrl) URL.revokeObjectURL(pdfUrl)
          setPdfUrl(null)
        }}
      />

      <Dialog open={Boolean(eventos)} onOpenChange={(open) => !open && setEventos(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Histórico de eventos</DialogTitle>
            <DialogDescription>Nota {eventos?.serie} / {eventos?.numero}</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-3 text-sm">
            {eventos?.origem === 'contra' ? (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Recebida da SEFAZ</p>
                <p className="text-[#5b625f]">{eventos.xmlContra ? 'XML completo disponível na distribuição.' : 'Resumo DistDFe. O XML completo ainda não veio.'}</p>
                {eventos.chave && <p className="mt-1 break-all text-xs text-[#5b625f]">Chave {eventos.chave}</p>}
              </li>
            ) : (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Nota salva</p>
                <p className="text-[#5b625f]">Documento auxiliar gerado sem valor fiscal.</p>
              </li>
            )}
            <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
              <p className="font-semibold">Situação</p>
              <p className="text-[#5b625f]">{eventos?.situacao}</p>
            </li>
            {eventos?.origem === 'contra' && eventos.situacao === 'Cancelada' && (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Cancelamento</p>
                <p className="text-[#5b625f]">Cancelamento informado na distribuição da SEFAZ.</p>
              </li>
            )}
            {eventos?.manifestacao && (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">{rotuloManifestacao(eventos.manifestacao.tipo)}</p>
                <p className="text-[#5b625f]">
                  {eventos.manifestacao.protocolo
                    ? `Protocolo ${eventos.manifestacao.protocolo}`
                    : 'Evento registrado no Ambiente Nacional.'}
                </p>
                {eventos.manifestacao.justificativa ? (
                  <p className="mt-1 text-[#5b625f]">{eventos.manifestacao.justificativa}</p>
                ) : null}
              </li>
            )}
            {eventos?.notaEmitida?.cartasCorrecao?.map((carta) => (
              <li key={carta.sequencia} className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Carta de correção {carta.sequencia}</p>
                <p className="text-[#5b625f]">{carta.protocolo ? `Protocolo ${carta.protocolo}` : `Evento registrado na SEFAZ de ${nomeAmbiente(ambienteDe(eventos?.notaEmitida?.ambiente))}.`}</p>
                <p className="mt-1 text-[#5b625f]">{carta.texto}</p>
              </li>
            ))}
            {eventos?.notaEmitida?.status === 'CANCELADA' && (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Cancelamento</p>
                <p className="text-[#5b625f]">{eventos.notaEmitida.protocoloCancelamento ? `Protocolo ${eventos.notaEmitida.protocoloCancelamento}` : `Evento registrado na SEFAZ de ${nomeAmbiente(ambienteDe(eventos?.notaEmitida?.ambiente))}.`}</p>
              </li>
            )}
            {eventos?.notaEmitida?.manifesto?.status === 'CANCELADO' && (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Cancelamento do manifesto</p>
                <p className="text-[#5b625f]">{eventos.notaEmitida.manifesto.protocoloEvento ? `Protocolo ${eventos.notaEmitida.manifesto.protocoloEvento}` : `Evento registrado na SEFAZ de ${nomeAmbiente(ambienteDe(eventos?.notaEmitida?.ambiente))}.`}</p>
              </li>
            )}
            {eventos?.notaEmitida?.manifesto?.status === 'ENCERRADO' && (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Encerramento do manifesto</p>
                <p className="text-[#5b625f]">{eventos.notaEmitida.manifesto.protocoloEvento ? `Protocolo ${eventos.notaEmitida.manifesto.protocoloEvento}` : `Evento registrado na SEFAZ de ${nomeAmbiente(ambienteDe(eventos?.notaEmitida?.ambiente))}.`}</p>
              </li>
            )}
            {eventos?.notaEmitida?.motivoSefaz && (
              <li className="rounded-lg bg-[#f4f5f4] px-3 py-3">
                <p className="font-semibold">Retorno da SEFAZ</p>
                <p className="text-[#5b625f]">
                  {[eventos.notaEmitida.cStat, eventos.notaEmitida.motivoSefaz].filter(Boolean).join(' — ')}
                  {eventos.notaEmitida.status === 'REJEITADA' ? ' Edite a nota e retransmita pela ação Emitir.' : ''}
                </p>
                {eventos.notaEmitida.status === 'REJEITADA' ||
                (eventos.notaEmitida.cStat && eventos.notaEmitida.cStat !== '100') ? (
                  <div className="mt-2">
                    <BotaoExplicarRejeicaoIa
                      cStat={eventos.notaEmitida.cStat}
                      motivo={eventos.notaEmitida.motivoSefaz}
                      modulo="NFE"
                    />
                  </div>
                ) : null}
              </li>
            )}
          </ul>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nota {viewing?.serie} / {viewing?.numero}</DialogTitle>
            <DialogDescription>Consulta da NF-e emitida para {viewing?.cliente}.</DialogDescription>
          </DialogHeader>
          {viewing && (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Detail label="Emissão" value={viewing.dataEmissao} />
              <Detail label="Situação" value={statusOverride[viewing.id] ?? viewing.situacao} />
              <Detail label="Emitente" value={viewing.emitente} />
              <Detail label="CPF" value={viewing.documento || '—'} />
              <Detail label="IE" value={viewing.ie || '—'} />
              <Detail label="Destinatário" value={viewing.cliente} />
              <Detail label="Propriedade" value={viewing.propriedade} />
              {viewing.chave && <Detail label="Chave" value={viewing.chave} className="col-span-2 break-all" />}
              <Detail label="Valor" value={formatBRL(viewing.valor)} />
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

const acoesContra: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'revisar-compras', label: 'Revisar / Enviar para Compras', icon: ShoppingCart },
  { id: 'view', label: 'Visualizar PDF', icon: FileText },
  { id: 'return', label: 'Emitir nota de devolução', icon: Undo2 },
  { id: 'contranota', label: 'Emitir contranota', icon: FileChartColumn },
  { id: 'manifestar', label: 'Manifestar destinatário', icon: ThumbsUp },
  { id: 'xml', label: 'Baixar XML - PDF', icon: Download },
  { id: 'events', label: 'Histórico de eventos', icon: History },
]

const emitirMdfeContra = { id: 'mdfe', label: 'Emitir Manifesto (MDFe)', icon: Truck }

function situacaoDaNotaFiscal(invoice: LinhaNota): InvoiceStatus {
  const status = invoice.notaEmitida?.status
  if (status) return situacaoDaNota(status, temCarta(invoice))
  return invoice.situacao
}

const acoesCancelada: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'view', label: 'Visualizar PDF da nota', icon: Eye },
  { id: 'xml', label: 'Compartilhar XML e PDF da nota', icon: Download },
  { id: 'clone', label: 'Clonar nota', icon: Copy },
  copiarChaveAcesso,
  { id: 'events', label: 'Histórico de eventos', icon: ScrollText },
]

const acoesPendente: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'view', label: 'Visualizar PDF da nota', icon: Eye },
  { id: 'consultar', label: 'Consultar na SEFAZ', icon: Search },
  { id: 'events', label: 'Histórico de eventos', icon: ScrollText },
]

function acoesNota(invoice: LinhaNota) {
  if (invoice.origem === 'contra') return acoesContra
  if (invoice.situacao === 'Não enviada' || invoice.situacao === 'Rejeitada') return rascunhoActions
  if (invoice.situacao === 'Cancelada') return acoesCancelada
  if (invoice.situacao === 'Pendente') return acoesPendente
  if (!temCarta(invoice)) return nfeActions
  return [nfeActions[0]!, imprimirCarta, ...nfeActions.slice(1)]
}

function podeMdfe(invoice: LinhaNota) {
  if (invoice.origem === 'contra') return invoice.situacao !== 'Cancelada'
  return invoice.situacao === 'Autorizada' || invoice.situacao === 'Autorizada/CC'
}

/** Menu mobile Farm Pro +: MDFe no meio da lista (após devolver). */
function acoesSheetMobile(invoice: LinhaNota, situacao: InvoiceStatus) {
  const nota = { ...invoice, situacao }
  if (nota.origem === 'contra') {
    const base = acoesContra.filter((item) => item.id !== 'events')
    const events = acoesContra.filter((item) => item.id === 'events')
    return podeMdfe(nota) ? [...base, ...acoesMdfe(nota), ...events] : [...base, ...events]
  }
  if (situacao === 'Não enviada' || situacao === 'Rejeitada') return rascunhoActions
  if (situacao === 'Cancelada') return acoesCancelada
  if (situacao === 'Pendente') return acoesPendente

  const nfe = acoesNota(nota)
  const mdfe = podeMdfe(nota) ? acoesMdfe(nota) : []
  const antes = nfe.filter((item) => !['complement', 'email', 'consultar', 'events'].includes(item.id))
  const depois = nfe.filter((item) => ['complement', 'email', 'consultar'].includes(item.id))
  const events = nfe.filter((item) => item.id === 'events')
  return [...antes, ...mdfe, copiarChaveAcesso, ...depois, ...events]
}

function temCarta(invoice?: LinhaNota) {
  return (invoice?.notaEmitida?.cartasCorrecao?.length || 0) > 0
}

function acoesMdfe(invoice: LinhaNota) {
  if (!podeMdfe(invoice)) return []
  const manifesto = invoice.notaEmitida?.manifesto
  const status = manifesto?.status
  const inconsistente = Boolean(manifesto && manifestoInconsistente(manifesto))
  const bloqueioAberto = Boolean(manifesto && lerMdfeNaoEncerrado(manifesto.motivo))
  if (invoice.origem === 'contra') {
    if (status === 'AUTORIZADO' && !inconsistente) return mdfeAutorizado
    if (status === 'AUTORIZADO' && inconsistente) return [excluirMdfe, emitirMdfeContra]
    if (status === 'ENCERRADO' || status === 'CANCELADO') return mdfeFinalizado
    if (status) {
      return [
        ...(bloqueioAberto ? [vincularMdfeAberto, encerrarMdfeAberto, imprimirMdfe] : []),
        emitirMdfeContra,
        editarMdfe,
        excluirMdfe,
      ]
    }
    return [emitirMdfeContra]
  }
  if (status === 'AUTORIZADO' && !inconsistente) return mdfeAutorizado
  if (status === 'AUTORIZADO' && inconsistente) return [imprimirMdfe, excluirMdfe, emitirMdfe]
  if (status === 'ENCERRADO' || status === 'CANCELADO') return mdfeFinalizado
  if (status) {
    return [
      ...(bloqueioAberto ? [vincularMdfeAberto, encerrarMdfeAberto, imprimirMdfe] : []),
      emitirMdfe,
      editarMdfe,
      excluirMdfe,
    ]
  }
  return [emitirMdfe]
}

function manifestoEditavel(status: string) {
  return status === 'RECUSADO' || status === 'REJEITADO' || status === 'RASCUNHO'
}

function rotuloMdfe(status: string) {
  if (status === 'AUTORIZADO') return 'Autorizado'
  if (status === 'ENCERRADO') return 'Encerrado'
  if (status === 'CANCELADO') return 'Cancelado'
  if (status === 'RASCUNHO') return 'Não enviado'
  if (status === 'REJEITADO') return 'Rejeitado (duplicidade)'
  return 'Recusado'
}

type DetalheHoverNota = {
  natureza: string
  produto?: string
  cfop?: string
  ncm?: string
  quantidade?: string
  valorUnitario?: string
  placa?: string
}

function IndicadorProcessamentoCompra({
  status,
  onRevisar,
}: {
  status?: Invoice['statusProcessamento']
  onRevisar: () => void
}) {
  const processada =
    status === 'PROCESSADA_FAZENDA' ||
    status === 'PROCESSADA_TRANSPORTE' ||
    status === 'IGNORADA_PESSOAL'
  const rotulo =
    status === 'PROCESSADA_FAZENDA'
      ? 'Processada · Fazenda'
      : status === 'PROCESSADA_TRANSPORTE'
        ? 'Processada · Frota'
        : status === 'IGNORADA_PESSOAL'
          ? 'Não utilizada no Compras'
          : status === 'EM_REVISAO'
            ? 'Em revisão — abrir'
            : 'Revisar / Compras'
  if (status === 'IGNORADA_PESSOAL') {
    return (
      <span
        title={rotulo}
        className="inline-flex h-6 w-full max-w-full items-center justify-center gap-0.5 rounded-full bg-slate-200 px-1 text-[10px] font-bold whitespace-nowrap text-slate-700"
      >
        <ShoppingCart className="size-3.5 shrink-0" aria-hidden="true" />
        Fora
      </span>
    )
  }
  return (
    <button
      type="button"
      title={rotulo}
      aria-label={rotulo}
      onClick={onRevisar}
      className={`inline-flex h-6 w-full max-w-full items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-bold whitespace-nowrap ${
        processada
          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
          : status === 'EM_REVISAO'
            ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
            : 'bg-[#e8f7ee] text-[#1fa34a] hover:bg-[#d8f0e0]'
      }`}
    >
      <ShoppingCart className="size-3.5 shrink-0" aria-hidden="true" />
      {processada ? 'OK' : 'Compras'}
    </button>
  )
}

function IndicadorConferencia({ conferida, onAlternar }: { conferida: boolean; onAlternar: () => void }) {
  const [caixa, setCaixa] = useState<{ top: number; left: number } | null>(null)

  function mostrar(alvo: HTMLElement) {
    const rect = alvo.getBoundingClientRect()
    setCaixa({ top: rect.top, left: rect.left + rect.width / 2 })
  }

  return (
    <span onMouseEnter={(event) => mostrar(event.currentTarget)} onMouseLeave={() => setCaixa(null)} onFocus={(event) => mostrar(event.currentTarget)} onBlur={() => setCaixa(null)}>
      <button
        type="button"
        aria-label={conferida ? 'Desmarcar conferência' : 'Marcar como conferido'}
        aria-pressed={conferida}
        onClick={onAlternar}
        className={`rounded-full p-0.5 transition-colors ${conferida ? 'text-[#1fa34a] hover:bg-[#e8f7ee]' : 'text-[#9aa19d] hover:bg-[#eceeed]'}`}
      >
        <CircleCheck className="size-4" aria-hidden="true" />
      </button>
      {caixa
        ? createPortal(
            <span
              className="pointer-events-none fixed z-[80] -translate-x-1/2 -translate-y-full rounded-md bg-[#4a4f4d] px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
              style={{ top: Math.max(8, caixa.top - 6), left: caixa.left }}
            >
              {conferida ? 'Conferido — clique para desmarcar' : 'Marcar como conferido'}
            </span>,
            document.body,
          )
        : null}
    </span>
  )
}

function IndicadorDetalheNota({ invoice, onVisualizar }: { invoice: LinhaNota; onVisualizar: () => void }) {
  const [caixa, setCaixa] = useState<{ top: number; left: number } | null>(null)
  const detalhe = detalhesHoverNota(invoice)

  function mostrar(alvo: HTMLElement) {
    const rect = alvo.getBoundingClientRect()
    setCaixa({ top: rect.top, left: rect.right })
  }

  return (
    <span onMouseEnter={(event) => mostrar(event.currentTarget)} onMouseLeave={() => setCaixa(null)} onFocus={(event) => mostrar(event.currentTarget)} onBlur={() => setCaixa(null)}>
      <button
        type="button"
        aria-label={`Visualizar nota ${invoice.numero}`}
        onClick={() => {
          setCaixa(null)
          onVisualizar()
        }}
        className="rounded p-0.5 text-[#1d201f] hover:bg-[#eceeed]"
      >
        <Eye className="size-5" aria-hidden="true" />
      </button>
      {caixa && detalhe
        ? createPortal(
            <span
              className="pointer-events-none fixed z-[80] w-72 rounded-md bg-[#4a4f4d] px-3 py-2 text-left text-white shadow-lg"
              style={{ top: Math.max(8, caixa.top - 8), left: Math.max(8, Math.min(caixa.left - 288, window.innerWidth - 300)), transform: 'translateY(-100%)' }}
            >
              <span className="block text-xs font-bold">Informações da nota</span>
              <span className="mt-1 block text-xs leading-4 text-[#d5dbd7]">
                Natureza de operação: <span className="text-white">{detalhe.natureza}</span>
              </span>
              {detalhe.produto ? (
                <span className="mt-1.5 block text-xs leading-4 text-[#d5dbd7]">
                  Produto com maior valor: <span className="text-white">{detalhe.produto}</span>
                </span>
              ) : null}
              {detalhe.cfop || detalhe.ncm ? (
                <span className="mt-1 block text-xs leading-4 text-[#d5dbd7]">
                  {[detalhe.cfop ? `CFOP: ${detalhe.cfop}` : '', detalhe.ncm ? `NCM: ${detalhe.ncm}` : ''].filter(Boolean).join(' · ')}
                </span>
              ) : null}
              {detalhe.quantidade || detalhe.valorUnitario ? (
                <span className="mt-1 block text-xs leading-4 text-[#d5dbd7]">
                  {[detalhe.quantidade ? `Qtd: ${detalhe.quantidade}` : '', detalhe.valorUnitario ? `Valor un.: ${detalhe.valorUnitario}` : ''].filter(Boolean).join(' · ')}
                </span>
              ) : null}
              <span className="mt-1 block text-xs leading-4 text-[#d5dbd7]">
                Placa que transportou: <span className="text-white">{detalhe.placa || '—'}</span>
              </span>
            </span>,
            document.body,
          )
        : null}
    </span>
  )
}

function detalhesHoverNota(invoice: LinhaNota): DetalheHoverNota | null {
  if (invoice.origem === 'contra') {
    if (invoice.xmlContra) {
      const dados = lerDadosXmlNfe(invoice.xmlContra)
      if (!dados) return { natureza: 'XML da nota indisponível', placa: placaDaNota(invoice) }
      const top = [...dados.produtos].sort((a, b) => b.valorTotal - a.valorTotal)[0]
      return {
        natureza: dados.natureza || descricaoCfop(top?.cfop || invoice.cfops?.[0] || '') || '—',
        produto: top?.descricao,
        cfop: top?.cfop,
        ncm: top?.ncm,
        quantidade: top ? formatarQuantidade(top.quantidade, top.unidade) : undefined,
        valorUnitario: top ? formatarValorUnitario(top.valorUnitario) : undefined,
        placa: dados.placa || placaDaNota(invoice),
      }
    }
    return {
      natureza: descricaoCfop(invoice.cfops?.[0] || '') || 'Resumo da SEFAZ (sem XML completo)',
      cfop: invoice.cfops?.[0],
      placa: placaDaNota(invoice),
    }
  }

  const nota = invoice.notaEmitida
  if (!nota) return null
  const top = [...nota.produtos].sort((a, b) => b.quantidade * b.valorUnitario - a.quantidade * a.valorUnitario)[0]
  const cfop = top?.cfop || nota.naturezaId
  const xml = nota.xmlAutorizado ? lerDadosXmlNfe(nota.xmlAutorizado) : null
  return {
    natureza: xml?.natureza || descricaoCfop(nota.naturezaId || cfop) || nota.naturezaId || '—',
    produto: top?.descricao,
    cfop,
    ncm: top?.ncm,
    quantidade: top ? formatarQuantidade(top.quantidade, top.unidade) : undefined,
    valorUnitario: top ? formatarValorUnitario(top.valorUnitario) : undefined,
    placa: nota.placaVeiculo || xml?.placa || placaDaNota(invoice),
  }
}

function placaDaNota(invoice: LinhaNota): string {
  const manifesto = invoice.notaEmitida?.manifesto
  if (!manifesto) return ''
  if (manifesto.xml) {
    const placas = [...manifesto.xml.matchAll(/<(?:\w+:)?placa>([^<]+)<\/(?:\w+:)?placa>/gi)].map((item) => (item[1] || '').trim().toUpperCase()).filter(Boolean)
    if (placas[0]) return placas[0]
  }
  return ''
}

function descricaoCfop(codigo: string): string {
  const limpo = codigo.replace(/\D/g, '')
  if (!limpo) return ''
  return ACERVO_CFOPS.find((item) => item.codigo === limpo)?.descricao || ''
}

function formatarQuantidade(valor: number, unidade?: string): string {
  const qtd = valor.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
  return unidade ? `${qtd} ${unidade}` : qtd
}

function formatarValorUnitario(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 6 })
}

function IndicadorMdfe({
  valor,
  status,
  motivo,
  onTransmitir,
}: {
  valor: number
  status: string
  motivo?: string
  onTransmitir?: () => void
}) {
  const [caixa, setCaixa] = useState<{ top: number; left: number } | null>(null)
  const cor = status === 'AUTORIZADO' ? 'text-[#1fa34a]' : status === 'ENCERRADO' ? 'text-[#2f6fed]' : status === 'CANCELADO' ? 'text-[#8a1f15]' : status === 'RASCUNHO' ? 'text-[#9aa19d]' : 'text-[#d93025]'
  const rotulo = rotuloMdfe(status)
  const classe = `size-5 ${cor}`

  function mostrar(alvo: HTMLElement) {
    const rect = alvo.getBoundingClientRect()
    setCaixa({ top: rect.top, left: rect.right })
  }

  return (
    <span onMouseEnter={(event) => mostrar(event.currentTarget)} onMouseLeave={() => setCaixa(null)} onFocus={(event) => mostrar(event.currentTarget)} onBlur={() => setCaixa(null)}>
      {onTransmitir ? (
        <button type="button" aria-label={`Transmitir MDFe ${rotulo}`} onClick={onTransmitir} className="rounded p-0.5 hover:bg-[#eceeed]">
          <Truck className={classe} aria-hidden="true" />
        </button>
      ) : (
        <Truck className={classe} aria-label={`MDFe ${rotulo}`} />
      )}
      {caixa
        ? createPortal(
            <span
              className="pointer-events-none fixed z-[80] w-56 rounded-md bg-[#4a4f4d] px-3 py-2 text-left text-white shadow-lg"
              style={{ top: Math.max(8, caixa.top - 8), left: Math.max(8, Math.min(caixa.left - 224, window.innerWidth - 240)), transform: 'translateY(-100%)' }}
            >
              <span className="block text-xs font-bold">Informações do MDFe</span>
              <span className="mt-1 block text-sm font-bold text-[#8dce73]">{formatBRL(valor)}</span>
              <span className="block text-xs">{rotulo}</span>
              {motivo && status !== 'RASCUNHO' ? <span className="mt-1 block text-[11px] leading-4 text-[#d5dbd7]">{motivo}</span> : null}
            </span>,
            document.body,
          )
        : null}
    </span>
  )
}

function ActionGroup({
  title,
  items,
  invoice,
  onRun,
}: {
  title: string
  items: { id: string; label: string; icon: LucideIcon }[]
  invoice: LinhaNota
  onRun: (actionId: string, invoice: LinhaNota) => void
}) {
  return (
    <div className="px-2">
      <p className="px-2 py-1 text-xs font-bold text-[#5b625f]">{title}</p>
      {items.map((item) => {
        const Icon = item.icon
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            onClick={() => onRun(item.id, invoice)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-[#2b2f2d] hover:bg-[#f5f7f6]"
          >
            <Icon className="size-4 shrink-0 text-[#5b625f]" aria-hidden="true" />
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

function ActionSheetList({
  items,
  invoice,
  onRun,
}: {
  items: { id: string; label: string; icon: LucideIcon }[]
  invoice: LinhaNota
  onRun: (actionId: string, invoice: LinhaNota) => void
}) {
  return (
    <ul className="-mx-4 divide-y divide-[#e8ebe9]">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <li key={item.id}>
            <button
              type="button"
              role="menuitem"
              onClick={() => onRun(item.id, invoice)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[#2b2f2d] active:bg-[#f5f7f6]"
            >
              <Icon className="size-5 shrink-0 text-[#5b625f]" aria-hidden="true" />
              {item.label}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Detail({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex flex-col gap-0.5 ${className || ''}`}>
      <dt className="text-xs text-[#5b625f]">{label}</dt>
      <dd className="font-medium text-[#1d201f]">{value}</dd>
    </div>
  )
}

function BadgeModelo({ modelo }: { modelo?: '55' | '57' }) {
  if (modelo === '57') {
    return (
      <span className="inline-flex rounded-md bg-[#e8f0fe] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#1a56db]">
        CT-e
      </span>
    )
  }
  return (
    <span className="inline-flex rounded-md bg-[#e8f7ee] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#1a8f40]">
      NF-e
    </span>
  )
}

function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: () => void
  label: string
}) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className="size-5 cursor-pointer rounded border-2 border-[#3c4240] accent-[#1fa34a]"
    />
  )
}
