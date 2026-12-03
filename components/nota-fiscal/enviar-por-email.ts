import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import { ambienteDe } from '@/lib/ambiente'
import { carregarContador, smtpPronto } from '@/lib/contador'
import { arquivosXmlDominio, type NotaXmlExportavel } from '@/lib/exportar-xml-dominio'
import { formatBRL } from '@/lib/invoices'
import { montarZipStore } from '@/lib/zip-store'
import { pdfDaCarta } from './pdf-da-carta'
import { pdfDaNota } from './pdf-da-nota'
import { pdfDoManifesto } from './pdf-do-manifesto'
import type { NotaFiscalEmitida } from './types'

type LinhaEmail = {
  emitente: string
  cliente: string
  situacao: string
  notaEmitida?: NotaFiscalEmitida
}

type Anexo = { nome: string; tipo: string; conteudo: string }

export async function enviarNotaPorEmail(linha: LinhaEmail, tipo: 'nfe' | 'mdfe', destinatarios: string[]) {
  const nota = linha.notaEmitida
  if (!nota) throw new Error('Essa nota não está neste navegador.')
  const contador = await carregarContador()
  if (!smtpPronto(contador)) throw new Error('Cadastre o servidor de e-mail em Dados do contador.')
  const anexos = tipo === 'mdfe' ? await anexosMdfe(nota) : await anexosNfe(nota)
  const numero = nota.numeroNota
  const assunto = tipo === 'mdfe'
    ? `MDF-e ${nota.manifesto?.serie ?? ''} / ${nota.manifesto?.numero ?? numero}`
    : `NF-e ${nota.serie} / ${numero}`
  const texto = tipo === 'mdfe' ? textoMdfe(linha, nota) : textoNfe(linha, nota)
  await postar({
    destinatarios,
    assunto,
    texto,
    anexos,
    smtp: {
      host: contador.host.trim(),
      porta: Number(contador.porta),
      usuario: contador.usuario.trim(),
      senha: contador.senha,
      remetente: (contador.remetente || contador.usuario).trim(),
    },
  })
}

export async function enviarEmailTeste(destinatario: string) {
  const contador = await carregarContador()
  if (!smtpPronto(contador)) throw new Error('Cadastre o servidor de e-mail em Dados do contador.')
  await postar({
    destinatarios: [destinatario],
    assunto: 'Teste de envio do Farm Pro +',
    texto: 'Este é um teste do Farm Pro +. Quando uma nota for enviada, o XML e o PDF seguem neste e-mail.',
    anexos: [],
    smtp: {
      host: contador.host.trim(),
      porta: Number(contador.porta),
      usuario: contador.usuario.trim(),
      senha: contador.senha,
      remetente: (contador.remetente || contador.usuario).trim(),
    },
  })
}

export async function enviarPacoteDominioPorEmail(notas: NotaXmlExportavel[], destinatario?: string) {
  const contador = await carregarContador()
  if (!smtpPronto(contador)) throw new Error('Cadastre o servidor de e-mail em Dados do contador.')
  const destino = (destinatario || contador.email).trim()
  if (!destino.includes('@')) throw new Error('Informe o e-mail do contador em Dados do contador.')
  const arquivos = arquivosXmlDominio(notas)
  if (arquivos.length === 0) throw new Error('Nenhuma nota autorizada com XML selecionada.')
  const zip = montarZipStore(arquivos)
  const data = new Date()
  const carimbo = `${data.getFullYear()}${String(data.getMonth() + 1).padStart(2, '0')}${String(data.getDate()).padStart(2, '0')}`
  const nomeZip = `dominio-nfe-${carimbo}.zip`
  await postar({
    destinatarios: [destino],
    assunto: `Pacote Domínio — ${arquivos.length} NF-e`,
    texto: [
      `Segue o pacote com ${arquivos.length} XML(s) de NF-e para importação no Domínio Contábil.`,
      contador.nome ? `Contador: ${contador.nome}.` : '',
      'O arquivo ZIP está em anexo.',
    ].filter(Boolean).join('\n'),
    anexos: [{ nome: nomeZip, tipo: 'application/zip', conteudo: await arquivoBase64(new File([zip], nomeZip, { type: 'application/zip' })) }],
    smtp: {
      host: contador.host.trim(),
      porta: Number(contador.porta),
      usuario: contador.usuario.trim(),
      senha: contador.senha,
      remetente: (contador.remetente || contador.usuario).trim(),
    },
  })
  return { quantidade: arquivos.length, destino }
}

async function anexosNfe(nota: NotaFiscalEmitida): Promise<Anexo[]> {
  if (!nota.xmlAutorizado) throw new Error('Essa nota ainda não tem XML autorizado para enviar.')
  const numero = nota.numeroNota
  const pdf = await pdfDaNota(nota)
  const anexos: Anexo[] = [
    { nome: `NFe-${numero}.xml`, tipo: 'application/xml', conteudo: textoBase64(nota.xmlAutorizado) },
    { nome: `DANFE-${numero}.pdf`, tipo: 'application/pdf', conteudo: await arquivoBase64(pdf) },
  ]
  for (const carta of nota.cartasCorrecao || []) {
    if (carta.xml) anexos.push({ nome: `CCe-${numero}-${carta.sequencia}.xml`, tipo: 'application/xml', conteudo: textoBase64(carta.xml) })
  }
  if (nota.cartasCorrecao?.length) {
    const dacce = await pdfDaCarta(nota)
    anexos.push({ nome: `DACCe-${numero}.pdf`, tipo: 'application/pdf', conteudo: await arquivoBase64(dacce) })
  }
  return anexos
}

async function anexosMdfe(nota: NotaFiscalEmitida): Promise<Anexo[]> {
  const manifesto = nota.manifesto
  if (!manifesto?.xml) throw new Error('Esse manifesto ainda não tem XML autorizado para enviar.')
  const numero = manifesto.numero
  const pdf = await pdfDoManifesto(nota)
  const anexos: Anexo[] = [
    { nome: `MDFe-${numero}.xml`, tipo: 'application/xml', conteudo: textoBase64(manifesto.xml) },
    { nome: `DAMDFE-${numero}.pdf`, tipo: 'application/pdf', conteudo: await arquivoBase64(pdf) },
  ]
  if (manifesto.xmlEvento) anexos.push({ nome: `Evento-MDFe-${numero}.xml`, tipo: 'application/xml', conteudo: textoBase64(manifesto.xmlEvento) })
  return anexos
}

function textoNfe(linha: LinhaEmail, nota: NotaFiscalEmitida): string {
  const cartas = nota.cartasCorrecao?.length ? `Cartas de correção: ${nota.cartasCorrecao.length}.` : ''
  const cancelamento = nota.status === 'CANCELADA' && nota.protocoloCancelamento ? `Cancelamento: protocolo ${nota.protocoloCancelamento}.` : ''
  return [
    `Segue a NF-e ${nota.serie} / ${nota.numeroNota}.`,
    `Emitente: ${linha.emitente}.`,
    `Destinatário: ${linha.cliente}.`,
    `Valor: ${formatBRL(nota.total)}.`,
    `Chave: ${nota.chaveAcesso}.`,
    nota.protocolo ? `Protocolo: ${nota.protocolo}.` : '',
    `Situação: ${linha.situacao}.`,
    cancelamento,
    cartas,
    nota.ambiente === 'producao' ? 'Ambiente de produção.' : 'Ambiente de homologação, sem valor fiscal.',
    'O XML autorizado e o DANFE estão em anexo.',
  ].filter(Boolean).join('\n')
}

function textoMdfe(linha: LinhaEmail, nota: NotaFiscalEmitida): string {
  const manifesto = nota.manifesto
  return [
    `Segue o MDF-e ${manifesto?.serie ?? ''} / ${manifesto?.numero ?? ''} da NF-e ${nota.serie} / ${nota.numeroNota}.`,
    `Emitente: ${linha.emitente}.`,
    manifesto?.protocolo ? `Protocolo: ${manifesto.protocolo}.` : '',
    `Situação: ${manifesto?.status ?? ''}.`,
    manifesto?.protocoloEvento ? `Evento: protocolo ${manifesto.protocoloEvento}.` : '',
    ambienteDe(manifesto?.ambiente || nota.ambiente) === 'producao' ? 'Ambiente de produção.' : 'Ambiente de homologação, sem valor fiscal.',
    'O XML e o DAMDFE estão em anexo.',
  ].filter(Boolean).join('\n')
}

async function postar(corpo: unknown) {
  const resposta = await fetch('/api/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  const dado = (await resposta.json().catch(() => null)) as { ok?: boolean; erro?: string } | null
  if (!resposta.ok || !dado?.ok) {
    const msg =
      mensagemDePayload(dado) || (await mensagemErroResposta(resposta, 'O e-mail não foi enviado.'))
    throw new Error(msg)
  }
}

async function arquivoBase64(arquivo: File): Promise<string> {
  return bytesBase64(new Uint8Array(await arquivo.arrayBuffer()))
}

function textoBase64(valor: string): string {
  return bytesBase64(new TextEncoder().encode(valor))
}

function bytesBase64(bytes: Uint8Array): string {
  let binario = ''
  for (let indice = 0; indice < bytes.length; indice += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(indice, indice + 0x8000))
  }
  return btoa(binario)
}
