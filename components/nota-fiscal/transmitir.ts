import { ACERVO_CFOPS } from '@/lib/acervo-agricola'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { ambienteDaEmissao, ambienteDe, nomeAmbiente, type Ambiente } from '@/lib/ambiente'
import { lerContigencia, tpEmisDoModo } from '@/lib/contigencia'
import {
  dadosLocaisProntos,
  excluirNotaCache,
  gravarNotaCache,
  lerNotasCache,
  substituirNotasCache,
} from '@/lib/dados-locais'
import {
  documentoDaChaveAcesso,
  documentoFiscalValido,
  serieDoEmitente,
  sincronizarChaveAcesso,
} from '@/lib/nfe/chave'
import { ieDaNota } from '@/lib/ie-emitente'
import { montarInfAdProd } from '@/lib/nfe/inf-ad-prod'
import { ncmFiscal } from '@/lib/nfe/ncm'
import { mensagemRejeicaoSefaz } from '@/lib/nfe/rejeicoes'
import { corrigirTotaisFiscaisNota, totaisFiscaisDiferem } from '@/lib/nfe/totais-fiscais'
import type { RetornoConsultaProtocolo, RetornoSefaz } from '@/lib/nfe/tipos'
import { carregarFunrural, textoFunrural, type FunruralConfig } from '@/lib/funrural'
import { completarTransporte } from '@/lib/nfe/transporte'
import { gravarManifestoContra } from '@/lib/notas-contra'
import { lerItem } from '@/lib/sessao'
import {
  AVISO_POS_TRANSMISSAO_KEY,
  AVISO_POS_TRANSMISSAO_KEY_LEGADO,
  lerSessionComMigracao,
} from '@/lib/farmpro-brand'
import { avancarNumeracaoDuplicidadeApi, reservarNumeroNfeApi } from '@/lib/configuracoes-client'
import {
  ehDuplicidadeNfe,
  MAX_TENTATIVAS_DUPLICIDADE_NFE,
  mensagemDuplicidadeNfeEsgotada,
} from '@/lib/nfe/duplicidade'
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
  return corrigirTotaisFiscaisNota({
    ...nota,
    status: 'AUTORIZADA',
    protocolo: retorno.protocolo,
    dhAutorizacao: retorno.dhRecbto,
    motivoSefaz: retorno.xMotivo,
    cStat: retorno.cStat,
    ambiente,
    xmlAutorizado: retorno.xml,
  })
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
  const documento =
    documentoFiscalValido(produtor?.documento) ||
    documentoDaChaveAcesso(nota.chaveAcesso)
  if (!documento) {
    throw new Error(
      'CPF/CNPJ do emitente incompleto para montar a chave de acesso. Abra Cadastros → Produtores e confira o documento do emitente selecionado.',
    )
  }
  const serie = serieDoEmitente(documento, nota.serie)
  const chave = nota.status === 'AUTORIZADA' && nota.protocolo
    ? nota.chaveAcesso.replace(/\D/g, '')
    : sincronizarChaveAcesso({
        chaveAtual: nota.chaveAcesso,
        uf,
        data: nota.dataEmissao,
        documento,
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

export { AVISO_POS_TRANSMISSAO_KEY }

export function gravarAvisoPosTransmissao(texto: string) {
  try {
    sessionStorage.setItem(AVISO_POS_TRANSMISSAO_KEY, texto)
    sessionStorage.removeItem(AVISO_POS_TRANSMISSAO_KEY_LEGADO)
  } catch {
    /* ignore */
  }
}

export function consumirAvisoPosTransmissao(): string {
  try {
    const texto = lerSessionComMigracao(
      AVISO_POS_TRANSMISSAO_KEY,
      AVISO_POS_TRANSMISSAO_KEY_LEGADO,
    )
    if (!texto) return ''
    sessionStorage.removeItem(AVISO_POS_TRANSMISSAO_KEY)
    sessionStorage.removeItem(AVISO_POS_TRANSMISSAO_KEY_LEGADO)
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

/** Alinha subtotal/total das notas ao vNF do XML (ou regra 629) e persiste se mudou. */
export function sincronizarTotaisFiscaisNotas(notas?: NotaFiscalEmitida[]): NotaFiscalEmitida[] {
  const origem = notas ?? lerNotasEmitidas()
  if (!origem.length) return origem
  let mudou = false
  const corrigidas = origem.map((nota) => {
    const proxima = corrigirTotaisFiscaisNota(nota)
    if (totaisFiscaisDiferem(nota, proxima)) mudou = true
    return proxima
  })
  if (mudou) substituirNotasEmitidas(corrigidas)
  return corrigidas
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
    let retorno: RetornoConsultaProtocolo
    try {
      retorno = (await resposta.json()) as RetornoConsultaProtocolo
    } catch {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: await mensagemErroResposta(resposta, 'A consulta não devolveu uma resposta da SEFAZ.'),
      }
    }
    if (!resposta.ok) {
      const motivo =
        mensagemDePayload(retorno) ||
        (await mensagemErroResposta(resposta, 'Não foi possível consultar a nota.'))
      return { autorizado: false, cStat: String(retorno?.cStat || ''), xMotivo: motivo }
    }
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      const motivo = mensagemDePayload(retorno)
      return {
        autorizado: false,
        cStat: String((retorno as RetornoConsultaProtocolo | undefined)?.cStat || ''),
        xMotivo: motivo || 'A consulta não devolveu uma resposta da SEFAZ.',
      }
    }
    return retorno
  } catch (erro) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: mensagemErroCatch(erro, 'Não foi possível falar com o serviço de consulta.'),
    }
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
    let retorno: RetornoSefaz
    try {
      retorno = (await resposta.json()) as RetornoSefaz
    } catch {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: await mensagemErroResposta(resposta, 'O cancelamento não devolveu uma resposta da SEFAZ.'),
      }
    }
    if (!resposta.ok) {
      const motivo =
        mensagemDePayload(retorno) ||
        (await mensagemErroResposta(resposta, 'Não foi possível cancelar a nota.'))
      return { autorizado: false, cStat: String(retorno?.cStat || ''), xMotivo: motivo }
    }
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      const motivo = mensagemDePayload(retorno)
      return {
        autorizado: false,
        cStat: String((retorno as RetornoSefaz | undefined)?.cStat || ''),
        xMotivo: motivo || 'O cancelamento não devolveu uma resposta da SEFAZ.',
      }
    }
    return retorno
  } catch (erro) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: mensagemErroCatch(erro, 'Não foi possível falar com o serviço de cancelamento.'),
    }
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
  const propriedadeDestino = nota.destinoPropriedadeId
    ? propriedades.find((item) => item.id === nota.destinoPropriedadeId)
    : null
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  const natureza = naturezas.find((item) => item.cfop === nota.naturezaId || item.id === nota.naturezaId)
  const transferenciaEntreIes = Boolean(
    propriedadeDestino && produtor && nota.tipoDocumento === 'transferencia',
  )

  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor em Produtores antes de emitir.' }
  }
  if (!cliente && !transferenciaEntreIes) {
    return { autorizado: false, cStat: '', xMotivo: 'O destinatário dessa nota não está no cadastro de clientes.' }
  }
  if (nota.tipoDocumento === 'transferencia' && !propriedadeDestino) {
    return { autorizado: false, cStat: '', xMotivo: 'Informe a propriedade de destino da transferência.' }
  }

  const localEmit = separarLocal(propriedade?.municipioUf || produtor.endereco)
  const localDestProp = propriedadeDestino ? separarLocal(propriedadeDestino.municipioUf || '') : null
  const localDest = localDestProp || separarLocal(cliente?.municipioUf || '')
  const chave = nota.chaveAcesso.replace(/\D/g, '')
  const tpEmis = chave.slice(34, 35)
  const justCont = (nota.contingenciaJustificativa || lerContigencia().justificativa).replace(/\s+/g, ' ').trim()
  const ieDestino =
    (propriedadeDestino?.inscricaoEstadual || cliente?.inscricaoEstadual || '').replace(/\D/g, '') ||
    cliente?.inscricaoEstadual ||
    ''
  const pedido = {
    certificadoPfx: produtor.certificadoPfx,
    certificadoSenha: produtor.certificadoSenha,
    chave,
    natureza: nota.finalidade === 'complementar'
      ? 'Nota Complementar'
      : rotuloNaturezaTransmitir(nota.naturezaId, natureza?.descricao),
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
      nome: transferenciaEntreIes ? produtor.nome : cliente!.nome,
      documento: transferenciaEntreIes ? produtor.documento : cliente!.documento,
      inscricaoEstadual: ieDestino,
      logradouro: propriedadeDestino?.nome || cliente?.endereco || produtor.endereco || 'ZONA RURAL',
      numero: cliente?.numero || produtor.numero || 'SN',
      bairro: cliente?.bairro || produtor.bairro || 'ZONA RURAL',
      municipio: cliente?.municipio || localDest.municipio || produtor.municipio || '',
      uf: cliente?.uf || localDest.uf || produtor.uf || '',
      cep: cliente?.cep || produtor.cep || '',
      telefone: cliente?.telefone || produtor.telefone || '',
    },
    produtos: nota.produtos.map((item, index) => {
      const infAdProd = item.incluirDescricao
        ? montarInfAdProd({
            numeroSerie: item.numeroSerie,
            descricaoAdicional: item.descricaoAdicional,
          })
        : ''
      return {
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
        infAdProd: infAdProd || undefined,
      }
    }),
  }

  try {
    const resposta = await fetch('/api/nfe/autorizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pedido),
    })
    let retorno: RetornoSefaz & { erro?: string; ok?: boolean }
    try {
      retorno = (await resposta.json()) as RetornoSefaz & { erro?: string; ok?: boolean }
    } catch {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: await mensagemErroResposta(resposta, 'A transmissão não devolveu uma resposta da SEFAZ.'),
      }
    }
    if (!resposta.ok) {
      const motivo =
        mensagemDePayload(retorno) ||
        (await mensagemErroResposta(resposta, 'Falha na transmissão.'))
      return { autorizado: false, cStat: String(retorno.cStat || ''), xMotivo: motivo }
    }
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      const motivo = mensagemDePayload(retorno)
      return {
        autorizado: false,
        cStat: String(retorno?.cStat || ''),
        xMotivo: motivo || 'A transmissão não devolveu uma resposta da SEFAZ.',
      }
    }
    return retorno
  } catch (erro) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: mensagemErroCatch(erro, 'Não foi possível falar com o serviço de transmissão.'),
    }
  }
}

/**
 * Transmite NF-e com retry automático só para cStat 204/539 (máx. 3).
 * Avança a numeração da conta ativa, regenera chave/XML e reenvia.
 * Outras rejeições interrompem na hora com o motivo real da SEFAZ.
 */
export async function transmitirNotaComRetryDuplicidade(
  notaInicial: NotaFiscalEmitida,
  opcoes?: {
    onTentativa?: (info: {
      tentativa: number
      numero: number
      serie: number
      cStat: string
      xMotivo: string
    }) => void
  },
): Promise<{ nota: NotaFiscalEmitida; retorno: RetornoSefaz }> {
  let nota = prepararNota(notaInicial)
  let tentativasDup = 0
  let ultimoMotivo = ''

  for (;;) {
    const retorno = await transmitirNota(nota)
    if (retorno.autorizado) {
      return { nota: aplicarRetorno(nota, retorno), retorno }
    }

    if (!ehDuplicidadeNfe(retorno.cStat)) {
      return { nota: aplicarRetorno(nota, retorno), retorno }
    }

    tentativasDup += 1
    ultimoMotivo = retorno.xMotivo || ultimoMotivo
    const serieUsada = Number(nota.serie) || 1
    const numeroUsado = Number(nota.numeroNota) || 0

    opcoes?.onTentativa?.({
      tentativa: tentativasDup,
      numero: numeroUsado,
      serie: serieUsada,
      cStat: String(retorno.cStat || ''),
      xMotivo: String(retorno.xMotivo || ''),
    })

    try {
      await avancarNumeracaoDuplicidadeApi({
        tipo: 'nfe',
        serie: serieUsada,
        numero: numeroUsado,
      })
    } catch (erro) {
      const detalhe = erro instanceof Error ? erro.message : 'Falha ao avançar numeração.'
      return {
        nota: aplicarRetorno(nota, {
          ...retorno,
          xMotivo: `${retorno.cStat || '204'} ${retorno.xMotivo || 'Duplicidade'}. ${detalhe}`,
        }),
        retorno: {
          ...retorno,
          xMotivo: `${retorno.cStat || '204'} ${retorno.xMotivo || 'Duplicidade'}. ${detalhe}`,
        },
      }
    }

    if (tentativasDup >= MAX_TENTATIVAS_DUPLICIDADE_NFE) {
      const esgotado = mensagemDuplicidadeNfeEsgotada(serieUsada, numeroUsado, ultimoMotivo)
      const rejeicao: RetornoSefaz = {
        autorizado: false,
        cStat: String(retorno.cStat || '204'),
        xMotivo: esgotado,
      }
      return { nota: aplicarRetorno(nota, rejeicao), retorno: rejeicao }
    }

    const reservado = await reservarNumeroNfeApi(serieUsada)
    nota = prepararNota({
      ...nota,
      numeroNota: reservado.numero,
      serie: reservado.serie,
      chaveAcesso: '',
      status: nota.status === 'AUTORIZADA' ? 'RASCUNHO' : nota.status,
      protocolo: undefined,
      xmlAutorizado: undefined,
      cStat: undefined,
      motivoSefaz: undefined,
    })
    gravarNota(nota)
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

function rotuloNaturezaTransmitir(naturezaId: string, descricaoCadastro?: string | null) {
  const codigo = String(naturezaId || '').replace(/\D/g, '').slice(0, 4)
  const doAcervo = ACERVO_CFOPS.find((item) => item.codigo === codigo || item.codigo === naturezaId)
  if (doAcervo?.descricao) return doAcervo.descricao
  const desc = String(descricaoCadastro || '').trim()
  if (desc && desc !== codigo && desc !== naturezaId) return desc
  return desc || naturezaId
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
