import { ACERVO_CFOPS } from '@/lib/acervo-agricola'
import { ambienteDaEmissao, ambienteDe, nomeAmbiente, type Ambiente } from '@/lib/ambiente'
import { lerContigencia, tpEmisDoModo } from '@/lib/contigencia'
import {
  dadosLocaisProntos,
  excluirNotaCache,
  gravarNotaCache,
  lerNotasCache,
  substituirNotasCache,
} from '@/lib/dados-locais'
import { serieDoEmitente, sincronizarChaveAcesso } from '@/lib/nfe/chave'
import { ieDaNota } from '@/lib/ie-emitente'
import { ncmFiscal } from '@/lib/nfe/ncm'
import { mensagemRejeicaoSefaz } from '@/lib/nfe/rejeicoes'
import type { RetornoConsultaProtocolo, RetornoSefaz } from '@/lib/nfe/tipos'
import { carregarFunrural, textoFunrural, type FunruralConfig } from '@/lib/funrural'
import { completarTransporte } from '@/lib/nfe/transporte'
import { gravarManifestoContra } from '@/lib/notas-contra'
import { lerItem } from '@/lib/sessao'
import { carregarNaturezasApi, naturezasEmCache } from '@/lib/naturezas'
import {
  CAD_CLIENTES_KEY,
  CAD_PRODUTORES_KEY,
  CAD_PROPRIEDADES_KEY,
  clientesIniciais,
  loadCadastro,
  produtoresIniciais,
  propriedadesIniciais,
  type ClienteCadastro,
  type NotaFiscalEmitida,
  type ProdutorCadastro,
  type PropriedadeCadastro,
} from './types'

export function mensagemSefaz(numero: string | number, retorno: RetornoSefaz, ambiente: Ambiente = 'homologacao'): string {
  if (retorno.autorizado) {
    const aviso = ambiente === 'producao' ? '' : ' Sem valor fiscal.'
    return `Nota ${numero} autorizada em ${nomeAmbiente(ambiente)}. Protocolo ${retorno.protocolo}.${aviso}`
  }
  return mensagemRejeicaoSefaz(numero, retorno.cStat, retorno.xMotivo)
}

export function mensagemCancelamento(numero: string | number, retorno: RetornoSefaz, ambiente: Ambiente = 'homologacao'): string {
  if (retorno.autorizado || retorno.cStat === '218' || retorno.cStat === '573') {
    const protocolo = retorno.protocolo ? ` Protocolo ${retorno.protocolo}.` : ''
    return `Nota ${numero} cancelada em ${nomeAmbiente(ambiente)}.${protocolo}`
  }
  const codigo = retorno.cStat ? `${retorno.cStat} ` : ''
  return `SEFAZ não cancelou a nota ${numero}: ${codigo}${retorno.xMotivo}`
}

export function aplicarCancelamento(nota: NotaFiscalEmitida, retorno: RetornoSefaz): NotaFiscalEmitida {
  const cancelada = retorno.autorizado || retorno.cStat === '218' || retorno.cStat === '573'
  if (!cancelada) return { ...nota, motivoSefaz: retorno.xMotivo, cStat: retorno.cStat }
  return {
    ...nota,
    status: 'CANCELADA',
    protocoloCancelamento: retorno.protocolo || nota.protocoloCancelamento,
    dhCancelamento: retorno.dhRecbto,
    motivoSefaz: retorno.xMotivo,
    cStat: retorno.cStat,
  }
}

export function aplicarRetorno(nota: NotaFiscalEmitida, retorno: RetornoSefaz, ambiente: Ambiente = ambienteDaEmissao(nota)): NotaFiscalEmitida {
  if (!retorno.autorizado) {
    // Mantém autorizada se já estava; senão marca REJEITADA para edição/retransmissão.
    const status = nota.status === 'AUTORIZADA' ? nota.status : 'REJEITADA'
    return {
      ...nota,
      ambiente,
      status,
      motivoSefaz: retorno.xMotivo,
      cStat: retorno.cStat,
    }
  }
  return {
    ...nota,
    status: 'AUTORIZADA',
    protocolo: retorno.protocolo,
    dhAutorizacao: retorno.dhRecbto,
    motivoSefaz: retorno.xMotivo,
    cStat: retorno.cStat,
    ambiente,
    xmlAutorizado: retorno.xml,
  }
}

export function prepararNota(nota: NotaFiscalEmitida): NotaFiscalEmitida {
  const contig = lerContigencia()
  const tpEmis = tpEmisDoModo(contig.modo)
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const propriedades = loadCadastro<PropriedadeCadastro>(CAD_PROPRIEDADES_KEY, propriedadesIniciais)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  const propriedade = propriedades.find((item) => item.id === nota.propriedadeId)
  const localEmit = separarLocal(propriedade?.municipioUf || produtor?.endereco || '')
  const uf = produtor?.uf || localEmit.uf || 'PA'
  const serie = serieDoEmitente(produtor?.documento || '', nota.serie)
  const chave = nota.status === 'AUTORIZADA' && nota.protocolo
    ? nota.chaveAcesso.replace(/\D/g, '')
    : sincronizarChaveAcesso({
        chaveAtual: nota.chaveAcesso,
        uf,
        data: nota.dataEmissao,
        documento: produtor?.documento || '',
        serie,
        numero: nota.numeroNota,
        tpEmis,
      })
  return {
    ...nota,
    serie,
    chaveAcesso: chave,
    contingencia: contig.modo === 'svc-an' ? 'svc-an' : undefined,
    contingenciaJustificativa: contig.modo === 'svc-an' ? contig.justificativa : undefined,
    produtos: nota.produtos.map((item) => ({ ...item, ncm: ncmFiscal(item.descricao, item.ncm || '') })),
  }
}

export const AVISO_POS_TRANSMISSAO_KEY = 'agronota:aviso-pos-transmissao'

export function gravarAvisoPosTransmissao(texto: string) {
  try {
    sessionStorage.setItem(AVISO_POS_TRANSMISSAO_KEY, texto)
  } catch {
    /* ignore */
  }
}

export function consumirAvisoPosTransmissao(): string {
  try {
    const texto = sessionStorage.getItem(AVISO_POS_TRANSMISSAO_KEY)
    if (!texto) return ''
    sessionStorage.removeItem(AVISO_POS_TRANSMISSAO_KEY)
    return texto
  } catch {
    return ''
  }
}

export function gravarNota(nota: NotaFiscalEmitida) {
  if (nota.id.startsWith('contra:')) {
    const chave = nota.id.slice('contra:'.length)
    if (nota.manifesto) gravarManifestoContra(chave, nota.manifesto)
    return
  }
  gravarNotaCache(nota)
}

export function lerNotasEmitidas(): NotaFiscalEmitida[] {
  if (dadosLocaisProntos()) return lerNotasCache()
  try {
    const bruto = lerItem('notas_fiscais')
    if (!bruto) return []
    const notas = JSON.parse(bruto) as NotaFiscalEmitida[]
    return Array.isArray(notas) ? notas : []
  } catch {
    return []
  }
}

export function substituirNotasEmitidas(notas: NotaFiscalEmitida[]) {
  substituirNotasCache(notas)
}

export async function excluirNotaEmitidaLocal(id: string) {
  await excluirNotaCache(id)
}

export function mensagemConsulta(numero: string | number, retorno: RetornoConsultaProtocolo, ambiente: Ambiente = 'homologacao'): string {
  const codigo = retorno.cStat ? `${retorno.cStat} ` : ''
  const situacao = retorno.situacao ? ` Situação: ${retorno.situacao}.` : ''
  const protocolo = retorno.protocolo ? ` Protocolo ${retorno.protocolo}.` : ''
  return `Consulta da nota ${numero} em ${nomeAmbiente(ambiente)}: ${codigo}${retorno.xMotivo}.${situacao}${protocolo}`
}

export async function consultarNota(nota: NotaFiscalEmitida): Promise<RetornoConsultaProtocolo> {
  const chave = nota.chaveAcesso.replace(/\D/g, '')
  if (chave.length !== 44) {
    return { autorizado: false, cStat: '', xMotivo: 'A chave de acesso da nota está incompleta.' }
  }
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor em Produtores antes de consultar.' }
  }
  try {
    const resposta = await fetch('/api/nfe/consultar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        certificadoPfx: produtor.certificadoPfx,
        certificadoSenha: produtor.certificadoSenha,
        chave,
        documento: produtor.documento,
        ambiente: ambienteDe(nota.ambiente),
      }),
    })
    const retorno = (await resposta.json()) as RetornoConsultaProtocolo
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      return { autorizado: false, cStat: '', xMotivo: 'A consulta não devolveu uma resposta da SEFAZ.' }
    }
    return retorno
  } catch {
    return { autorizado: false, cStat: '', xMotivo: 'Não foi possível falar com o serviço de consulta.' }
  }
}

export async function cancelarNota(nota: NotaFiscalEmitida, justificativa: string): Promise<RetornoSefaz> {
  if (nota.status !== 'AUTORIZADA' || !nota.protocolo) {
    return { autorizado: false, cStat: '', xMotivo: 'Só uma nota autorizada pela SEFAZ pode ser cancelada.' }
  }
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor em Produtores antes de cancelar.' }
  }
  try {
    const resposta = await fetch('/api/nfe/cancelar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        certificadoPfx: produtor.certificadoPfx,
        certificadoSenha: produtor.certificadoSenha,
        chave: nota.chaveAcesso,
        protocolo: nota.protocolo,
        justificativa,
        documento: produtor.documento,
        ambiente: ambienteDe(nota.ambiente),
      }),
    })
    const retorno = (await resposta.json()) as RetornoSefaz
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      return { autorizado: false, cStat: '', xMotivo: 'O cancelamento não devolveu uma resposta da SEFAZ.' }
    }
    return retorno
  } catch {
    return { autorizado: false, cStat: '', xMotivo: 'Não foi possível falar com o serviço de cancelamento.' }
  }
}

export async function transmitirNota(nota: NotaFiscalEmitida): Promise<RetornoSefaz> {
  if (nota.status === 'AUTORIZADA' && nota.protocolo) {
    return {
      autorizado: true,
      cStat: nota.cStat || '100',
      xMotivo: 'Nota já autorizada.',
      protocolo: nota.protocolo,
      dhRecbto: nota.dhAutorizacao,
      xml: nota.xmlAutorizado,
    }
  }

  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const propriedades = loadCadastro<PropriedadeCadastro>(CAD_PROPRIEDADES_KEY, propriedadesIniciais)
  const clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
  await carregarNaturezasApi().catch(() => null)
  const naturezas = naturezasEmCache()
  const funrural = await carregarFunrural().catch(() => null)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  const propriedade = propriedades.find((item) => item.id === nota.propriedadeId)
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  const natureza = naturezas.find((item) => item.cfop === nota.naturezaId || item.id === nota.naturezaId)

  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor em Produtores antes de emitir.' }
  }
  if (!cliente) {
    return { autorizado: false, cStat: '', xMotivo: 'O destinatário dessa nota não está no cadastro de clientes.' }
  }

  const localEmit = separarLocal(propriedade?.municipioUf || produtor.endereco)
  const localDest = separarLocal(cliente.municipioUf)
  const chave = nota.chaveAcesso.replace(/\D/g, '')
  const tpEmis = chave.slice(34, 35)
  const justCont = (nota.contingenciaJustificativa || lerContigencia().justificativa).replace(/\s+/g, ' ').trim()
  const pedido = {
    certificadoPfx: produtor.certificadoPfx,
    certificadoSenha: produtor.certificadoSenha,
    chave,
    natureza: nota.finalidade === 'complementar'
      ? 'Nota Complementar'
      : ACERVO_CFOPS.find((item) => item.codigo === nota.naturezaId)?.descricao || natureza?.descricao || nota.naturezaId,
    tipo: nota.tipo === 'entrada' ? 'entrada' as const : 'saida' as const,
    dhEmi: nota.dataEmissao,
    informacoes: informacoesComplementares(nota, funrural),
    desconto: nota.desconto,
    ...camposTransporte(nota),
    pagamento: nota.pagamento || '99',
    finalidade: nota.finalidade,
    chaveReferenciada: nota.chaveReferenciada,
    ambiente: ambienteDaEmissao(nota),
    contingencia: tpEmis !== '1'
      ? { dhCont: dataHoraComFuso(new Date()), xJust: justCont }
      : undefined,
    emitente: {
      nome: produtor.nome,
      documento: produtor.documento,
      inscricaoEstadual: ieDaNota(nota, produtor, propriedade),
      logradouro: produtor.endereco || propriedade?.nome || 'ZONA RURAL',
      numero: produtor.numero || 'SN',
      bairro: produtor.bairro || 'ZONA RURAL',
      municipio: produtor.municipio || localEmit.municipio,
      uf: produtor.uf || localEmit.uf,
      cep: produtor.cep || '',
      telefone: produtor.telefone,
    },
    destinatario: {
      nome: cliente.nome,
      documento: cliente.documento,
      inscricaoEstadual: cliente.inscricaoEstadual,
      logradouro: cliente.endereco || 'ZONA RURAL',
      numero: cliente.numero || 'SN',
      bairro: cliente.bairro || 'ZONA RURAL',
      municipio: cliente.municipio || localDest.municipio,
      uf: cliente.uf || localDest.uf,
      cep: cliente.cep || '',
      telefone: cliente.telefone || '',
    },
    produtos: nota.produtos.map((item, index) => ({
      codigo: String(index + 1),
      descricao: item.descricao,
      ncm: ncmFiscal(item.descricao, item.ncm || ''),
      cfop: item.cfop || nota.naturezaId,
      unidade: item.unidade,
      quantidade: item.quantidade,
      valorUnitario: item.valorUnitario,
      cst: item.cst || '41',
      aliquotaIcms: item.aliquotaIcms,
      reducaoIcms: item.reducaoIcms,
      diferimentoIcms: item.diferimentoIcms,
      icmsDesonerado: item.icmsDesonerado,
      aliquotaFcp: item.aliquotaFcp,
      baseStRetido: item.baseStRetido,
      aliquotaSt: item.aliquotaSt,
      icmsStRetido: item.icmsStRetido,
      icmsSubstituto: item.icmsSubstituto,
      classificacaoIbs: item.ibsCbs || '410014',
    })),
  }

  try {
    const resposta = await fetch('/api/nfe/autorizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pedido),
    })
    const retorno = (await resposta.json()) as RetornoSefaz
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      return { autorizado: false, cStat: '', xMotivo: 'A transmissão não devolveu uma resposta da SEFAZ.' }
    }
    return retorno
  } catch {
    return { autorizado: false, cStat: '', xMotivo: 'Não foi possível falar com o serviço de transmissão.' }
  }
}

function camposTransporte(nota: NotaFiscalEmitida) {
  const t = completarTransporte({
    frete: nota.frete,
    placaVeiculo: nota.placaVeiculo,
    ufPlaca: nota.ufPlaca,
    volumes: nota.volumes,
    especie: nota.especie,
    pesoBruto: nota.pesoBruto,
    pesoLiquido: nota.pesoLiquido,
    produtos: nota.produtos,
  })
  return {
    frete: t.frete,
    placa: t.placa,
    ufPlaca: t.ufPlaca,
    volumes: t.volumes,
    especie: t.especie,
    pesoBruto: t.pesoBruto,
    pesoLiquido: t.pesoLiquido,
  }
}

function informacoesComplementares(nota: NotaFiscalEmitida, funrural: FunruralConfig | null): string {
  const obs = (nota.observacoes || '').trim()
  const frete = String(nota.frete || '')
  const placa = frete === '9' ? '' : (nota.placaVeiculo || '').trim()
  const partes: string[] = []
  if (obs) partes.push(obs)
  if (placa && !/placa/i.test(obs)) {
    partes.push(`TRANSPORTE EM VEICULO PROPRIO DO PRODUTOR, PLACA: ${placa}`)
  }
  if (nota.finalidade !== 'complementar' && funrural && !/funrural/i.test(obs)) {
    partes.push(textoFunrural(nota.total, funrural))
  }
  return partes.join(' | ')
}

function separarLocal(valor: string): { municipio: string; uf: string } {
  const barra = valor.split('/')
  if (barra.length >= 2) {
    return { municipio: (barra[0] ?? '').trim(), uf: (barra[barra.length - 1] ?? '').trim().slice(0, 2).toUpperCase() }
  }
  const traco = valor.split(' - ')
  if (traco.length >= 2) {
    return { municipio: (traco[0] ?? '').trim(), uf: (traco[traco.length - 1] ?? '').trim().slice(0, 2).toUpperCase() }
  }
  return { municipio: valor.trim(), uf: '' }
}

function dataHoraComFuso(data: Date): string {
  const offsetMin = -data.getTimezoneOffset()
  const sinal = offsetMin >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMin)
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  const local = new Date(data.getTime() - data.getTimezoneOffset() * 60_000).toISOString().slice(0, 19)
  return `${local}${sinal}${hh}:${mm}`
}
