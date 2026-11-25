import { gerarDaccePdf } from '@/lib/dacce-pdf'
import { dadosDanfe } from '@/components/nota-fiscal/pdf-da-nota'
import {
  CAD_CLIENTES_KEY,
  clientesIniciais,
  loadCadastro,
  type ClienteCadastro,
  type NotaFiscalEmitida,
} from '@/components/nota-fiscal/types'

export async function pdfDaCarta(nota: NotaFiscalEmitida): Promise<File> {
  const cartas = [...(nota.cartasCorrecao || [])].sort((a, b) => a.sequencia - b.sequencia)
  const carta = cartas[cartas.length - 1]
  if (!carta) throw new Error('A nota não tem carta de correção.')
  const dados = await dadosDanfe(nota)
  const clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  const bytes = await gerarDaccePdf({
    numero: nota.numeroNota,
    serie: nota.serie,
    chave: nota.chaveAcesso,
    emitente: dados.emitente.nome,
    documentoEmitente: dados.emitente.documento,
    destinatario: cliente?.nome || dados.destinatario.nome,
    documentoDestinatario: cliente?.documento || dados.destinatario.documento,
    protocoloNota: nota.protocolo || '',
    sequencia: carta.sequencia,
    protocoloEvento: carta.protocolo || '',
    dataEvento: formatarData(carta.dhEvento || dataNoXml(carta.xml)),
    correcao: carta.texto,
    homologacao: nota.ambiente !== 'producao',
  })
  return new File([Uint8Array.from(bytes)], `CC-e-${nota.numeroNota}.pdf`, { type: 'application/pdf' })
}

function dataNoXml(xml?: string): string {
  return xml?.match(/<dhRegEvento>([^<]+)<\/dhRegEvento>/)?.[1] || ''
}

function formatarData(iso?: string): string {
  if (!iso) return ''
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return iso
  const dia = data.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
  const hora = data.toLocaleTimeString('pt-BR', { timeZone: 'America/Belem', hour12: false })
  return `${dia} ${hora}`
}
