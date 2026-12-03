import { ACERVO_CFOPS } from '@/lib/acervo-agricola'
import { gerarDanfePdf, type DanfeDados, type DanfeParte } from '@/lib/danfe-pdf'
import { carregarFunrural, textoFunrural } from '@/lib/funrural'
import { ieDaNota } from '@/lib/ie-emitente'
import { completarTransporte } from '@/lib/nfe/transporte'
import { calcularIcms } from '@/lib/nfe/icms'
import { valoresComerciais } from '@/lib/nfe/valores-comerciais'
import { descricaoComSerieParaDanfe } from '@/lib/nfe/inf-ad-prod'
import { danfeDeXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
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

const fretes: Record<string, string> = {
  '0': '0-Emitente',
  '1': '1-Destinatario',
  '2': '2-Terceiros',
  '3': '3-Proprio por conta do Rem',
  '4': '4-Proprio por conta do Dest',
  '9': '9-Sem Transporte',
}

export function rotuloFrete(codigo: string): string {
  return fretes[codigo] || codigo || '9-Sem transporte'
}

export async function dadosDanfe(nota: NotaFiscalEmitida): Promise<DanfeDados> {
  const [naturezas, funrural] = await Promise.all([
    carregarNaturezasApi(),
    carregarFunrural(),
  ])
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const propriedades = loadCadastro<PropriedadeCadastro>(CAD_PROPRIEDADES_KEY, propriedadesIniciais)
  const clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
  const listaNaturezas = naturezas.length ? naturezas : naturezasEmCache()
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  const propriedade = propriedades.find((item) => item.id === nota.propriedadeId)
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  const emitente = parteProdutor(produtor, propriedade, nota)
  const destinatario = parteCliente(cliente)
  const transporte = completarTransporte({
    frete: nota.frete,
    placaVeiculo: nota.placaVeiculo,
    ufPlaca: nota.ufPlaca || emitente.uf,
    volumes: nota.volumes,
    especie: nota.especie,
    pesoBruto: nota.pesoBruto,
    pesoLiquido: nota.pesoLiquido,
    produtos: nota.produtos,
  })
  const frete = transporte.frete
  const origem = frete === '9' ? null : frete === '4' ? destinatario : emitente
  const linhas = impostosDaNota(nota)

  return {
    numero: nota.numeroNota,
    serie: nota.serie,
    chave: nota.chaveAcesso,
    dataEmissao: new Date(nota.dataEmissao),
    tipo: nota.tipo === 'entrada' ? 'entrada' : 'saida',
    natureza:
      nota.finalidade === 'complementar'
        ? 'Nota Complementar'
        : rotuloNaturezaOperacao(nota.naturezaId, listaNaturezas),
    emitente,
    destinatario: {
      ...destinatario,
      nome: nota.protocolo && nota.ambiente !== 'producao'
        ? 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'
        : destinatario.nome,
    },
    produtos: linhas.map((item, index) => {
      const origem = nota.produtos[index]
      return {
        codigo: item.codigo,
        descricao: descricaoDanfeDoItem(item.descricao, origem),
        ncm: item.ncm,
        cst: item.cst,
        cfop: item.cfop,
        unidade: item.unidade,
        quantidade: item.quantidade,
        valorUnitario: item.valorUnitario,
        valorTotal: item.valorTotal,
        baseIcms: item.baseIcms,
        valorIcms: item.valorIcms,
        aliquotaIcms: item.aliquotaIcms,
      }
    }),
    desconto: nota.desconto,
    totalProdutos: nota.subtotal,
    totalNota: nota.total,
    baseIcms: linhas.reduce((acc, item) => acc + item.baseIcms, 0),
    valorIcms: linhas.reduce((acc, item) => acc + item.valorIcms, 0),
    transporte: rotuloFrete(frete),
    transportador: {
      nome: origem?.nome || '',
      documento: origem?.documento || '',
      endereco: origem?.endereco || '',
      municipio: origem?.municipio || '',
      uf: origem?.uf || '',
      inscricaoEstadual: origem?.inscricaoEstadual || '',
      placa: transporte.placa,
      ufPlaca: transporte.ufPlaca,
    },
    quantidadeVolumes: nota.finalidade === 'complementar' ? '' : transporte.volumes,
    especie: nota.finalidade === 'complementar' ? '' : transporte.especie,
    pesoBruto: nota.finalidade === 'complementar' ? '' : (transporte.pesoBruto ? formatarPeso(transporte.pesoBruto) : ''),
    pesoLiquido: nota.finalidade === 'complementar' ? '' : (transporte.pesoLiquido ? formatarPeso(transporte.pesoLiquido) : ''),
    valorFrete: 0,
    valorSeguro: 0,
    outrasDespesas: 0,
    valorIpi: 0,
    baseIcmsSt: 0,
    valorIcmsSt: 0,
    protocolo: nota.protocolo ? [nota.protocolo, formatarProtocolo(nota.dhAutorizacao)].filter(Boolean).join(' - ') : 'SEM VALOR FISCAL',
    reservaFisco: nota.protocolo && nota.ambiente === 'producao' ? '' : 'SEM VALOR FISCAL',
    homologacao: nota.ambiente !== 'producao',
    informacoes: [
      nota.observacoes ? `Inf. Contribuinte: ${nota.observacoes}` : '',
      frete !== '9' && nota.placaVeiculo
        ? `TRANSPORTE EM VEICULO PROPRIO DO PRODUTOR, PLACA: ${nota.placaVeiculo}`
        : '',
      nota.finalidade === 'complementar' ? '' : textoFunrural(nota.total, funrural),
    ].filter(Boolean).join(' | '),
    titulo: nota.id,
  }
}

export async function pdfDeDados(dados: DanfeDados, nome = 'DANFE.pdf'): Promise<File> {
  const bytes = await gerarDanfePdf(dados)
  return new File([new Uint8Array(bytes)], nome, { type: 'application/pdf' })
}

export async function pdfDoXml(xml: string, nome = 'DANFE.pdf'): Promise<File> {
  const dados = danfeDeXmlNfe(xml)
  if (!dados) throw new Error('Não foi possível montar o DANFE a partir do XML.')
  return pdfDeDados(dados, nome)
}

export async function pdfDaNota(nota: NotaFiscalEmitida): Promise<File> {
  const nome = `DANFE-${nota.numeroNota}.pdf`
  const xml = nota.xmlAutorizado?.trim()
  if (xml) {
    const dados = danfeDeXmlNfe(xml)
    if (dados) return pdfDeDados(enriquecerDescricoesDoCadastro(dados, nota), nome)
  }
  return pdfDeDados(await dadosDanfe(nota), nome)
}

function descricaoDanfeDoItem(
  descricaoBase: string,
  origem?: NotaFiscalEmitida['produtos'][number],
) {
  if (!origem?.incluirDescricao) return String(descricaoBase || '').trim()
  return descricaoComSerieParaDanfe(descricaoBase, origem.numeroSerie, origem.descricaoAdicional)
}

/** XML autorizado traz só xProd; reaplica série/cor/ano salvos no item da nota. */
function enriquecerDescricoesDoCadastro(dados: DanfeDados, nota: NotaFiscalEmitida): DanfeDados {
  return {
    ...dados,
    produtos: dados.produtos.map((item, index) => {
      const origem = nota.produtos[index]
      if (!origem?.incluirDescricao) return item
      const base = String(item.descricao || origem.descricao || '').split(' — ')[0].trim() || item.descricao
      return {
        ...item,
        descricao: descricaoDanfeDoItem(base || origem.descricao, origem),
      }
    }),
  }
}

function parteProdutor(produtor: ProdutorCadastro | undefined, propriedade: PropriedadeCadastro | undefined, nota: NotaFiscalEmitida): DanfeParte {
  const local = separarLocal(propriedade?.municipioUf || '')
  const logradouro = [produtor?.endereco, produtor?.numero].filter(Boolean).join(', ')
  return {
    nome: produtor?.nome || '',
    documento: produtor?.documento || '',
    inscricaoEstadual: ieDaNota(nota, produtor, propriedade),
    endereco: logradouro || propriedade?.nome || '',
    bairro: produtor?.bairro || 'ZONA RURAL',
    municipio: produtor?.municipio || local.municipio,
    uf: produtor?.uf || local.uf,
    cep: produtor?.cep || '',
    telefone: produtor?.telefone || '',
  }
}

function parteCliente(cliente: ClienteCadastro | undefined): DanfeParte {
  const local = separarLocal(cliente?.municipioUf || '')
  const logradouro = [cliente?.endereco, cliente?.numero].filter(Boolean).join(', ')
  return {
    nome: cliente?.nome || '',
    documento: cliente?.documento || '',
    inscricaoEstadual: cliente?.inscricaoEstadual || '',
    endereco: logradouro || cliente?.endereco || '',
    bairro: cliente?.bairro || '',
    municipio: cliente?.municipio || local.municipio,
    uf: cliente?.uf || local.uf,
    cep: cliente?.cep || '',
    telefone: cliente?.telefone || '',
  }
}

function impostosDaNota(nota: NotaFiscalEmitida) {
  const comerciais = nota.produtos.map((item) => valoresComerciais(item.quantidade, item.valorUnitario))
  const bruto = comerciais.reduce((acc, item) => acc + item.totalCentavos, 0)
  const desconto = Math.min(Math.round((nota.desconto || 0) * 100), bruto)
  return nota.produtos.map((item, index) => {
    const comercial = comerciais[index]!
    const totalCentavos = comercial.totalCentavos
    const vazio = { baseIcms: 0, valorIcms: 0, aliquotaIcms: 0 }
    try {
      const icms = calcularIcms({
        cst: item.cst || '41',
        totalCentavos,
        descontoCentavos: index === 0 ? desconto : 0,
        aliquota: item.aliquotaIcms,
        reducao: item.reducaoIcms,
        diferimento: item.diferimentoIcms,
        desonerado: item.icmsDesonerado,
        aliquotaFcp: item.aliquotaFcp,
        baseStRetido: item.baseStRetido,
        aliquotaSt: item.aliquotaSt,
        icmsStRetido: item.icmsStRetido,
        icmsSubstituto: item.icmsSubstituto,
      })
      return {
        codigo: String(index + 1),
        descricao: item.descricao,
        ncm: item.ncm,
        cst: item.cst?.includes('/') ? item.cst : `0/${item.cst || '41'}`,
        cfop: item.cfop || nota.naturezaId,
        unidade: item.unidade,
        quantidade: comercial.quantidade,
        valorUnitario: comercial.valorUnitario,
        valorTotal: comercial.total,
        baseIcms: icms.baseCentavos / 100,
        valorIcms: icms.icmsCentavos / 100,
        aliquotaIcms: icms.aliquota || item.aliquotaIcms || 0,
      }
    } catch {
      return {
        codigo: String(index + 1),
        descricao: item.descricao,
        ncm: item.ncm,
        cst: item.cst?.includes('/') ? item.cst : `0/${item.cst || '41'}`,
        cfop: item.cfop || nota.naturezaId,
        unidade: item.unidade,
        quantidade: comercial.quantidade,
        valorUnitario: comercial.valorUnitario,
        valorTotal: comercial.total,
        ...vazio,
      }
    }
  })
}

/** Resolve texto de Natureza da Operação (DANFE/natOp) a partir do CFOP. */
function rotuloNaturezaOperacao(
  naturezaId: string,
  lista: Array<{ id?: string; cfop?: string; descricao?: string }>,
) {
  const codigo = String(naturezaId || '').replace(/\D/g, '').slice(0, 4)
  const doAcervo = ACERVO_CFOPS.find((item) => item.codigo === codigo || item.codigo === naturezaId)
  if (doAcervo?.descricao) return doAcervo.descricao
  const daLista = lista.find(
    (item) => item.cfop === naturezaId || item.cfop === codigo || item.id === naturezaId,
  )
  const desc = String(daLista?.descricao || '').trim()
  if (desc && desc !== codigo && desc !== naturezaId) return desc
  return desc || naturezaId
}

function formatarProtocolo(iso?: string): string {
  if (!iso) return ''
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return iso
  const dia = data.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
  const hora = data.toLocaleTimeString('pt-BR', { timeZone: 'America/Belem', hour12: false })
  return `${dia} ${hora}`
}

function formatarPeso(valor: string | number): string {
  if (typeof valor === 'number') {
    return Number.isFinite(valor)
      ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
      : ''
  }
  const limpo = String(valor || '').trim()
  if (!limpo) return ''
  const n = limpo.includes(',')
    ? Number(limpo.replace(/\./g, '').replace(',', '.'))
    : Number(limpo)
  if (!Number.isFinite(n)) return limpo
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

function separarLocal(valor: string): { municipio: string; uf: string } {
  const partes = valor.split(/[/|-]/).map((item) => item.trim()).filter(Boolean)
  if (partes.length >= 2) return { municipio: partes[0] ?? '', uf: partes[partes.length - 1] ?? '' }
  return { municipio: valor, uf: '' }
}
