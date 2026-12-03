import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import { STATUS_PROC } from '@/lib/compras-nfe-recebida'
import { prisma } from '@/lib/db'
import {
  PASTAS_EXPORT_PADRAO,
  type ContagemExportContador,
  type PastasExportContador,
  type PreviewExportContador,
} from '@/lib/export-contador-tipos'
import { lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
import { notaParaApi } from '@/lib/persistencia-sqlite'
import { montarZipStoreBytes, type ArquivoZip } from '@/lib/zip-store'

export {
  PASTAS_EXPORT_PADRAO,
  type ContagemExportContador,
  type PastasExportContador,
  type PreviewExportContador,
} from '@/lib/export-contador-tipos'

export type OpcoesExportContador = {
  contaIds: string[]
  mes: number
  ano: number
  pastas?: Partial<PastasExportContador>
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

export function competenciaDe(mes: number, ano: number): string {
  return `${ano}-${pad2(mes)}`
}

function limitesMesString(mes: number, ano: number) {
  const gte = `${ano}-${pad2(mes)}-01`
  const proxMes = mes === 12 ? 1 : mes + 1
  const proxAno = mes === 12 ? ano + 1 : ano
  const lt = `${proxAno}-${pad2(proxMes)}-01`
  return { gte, lt }
}

function limitesMesDate(mes: number, ano: number) {
  const gte = new Date(ano, mes - 1, 1, 0, 0, 0, 0)
  const lt = mes === 12 ? new Date(ano + 1, 0, 1, 0, 0, 0, 0) : new Date(ano, mes, 1, 0, 0, 0, 0)
  return { gte, lt }
}

function slugNome(valor: string): string {
  return (
    valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w.-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 60) || 'Conta'
  )
}

function nomeXmlUnico(usados: Set<string>, base: string): string {
  let nome = `${base}.xml`
  let n = 2
  while (usados.has(nome)) {
    nome = `${base}-${n}.xml`
    n += 1
  }
  usados.add(nome)
  return nome
}

function csvEscapar(valor: string | number): string {
  const s = String(valor ?? '')
  if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function cfopPrincipalDeNota(nota: NotaFiscalEmitida): string {
  const cfop = nota.produtos?.find((p) => p.cfop)?.cfop
  if (cfop) return cfop
  if (nota.xmlAutorizado) {
    try {
      return lerDadosXmlNfe(nota.xmlAutorizado)?.produtos[0]?.cfop || ''
    } catch {
      return ''
    }
  }
  return ''
}

function dataBrDeIso(valor: string): string {
  const d = valor.slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-')
    return `${day}/${m}/${y}`
  }
  try {
    return new Date(valor).toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
  } catch {
    return valor
  }
}

type LinhaResumo = {
  tipo: string
  numero: string
  serie: string
  chave: string
  dataEmissao: string
  parte: string
  documento: string
  cfop: string
  valor: string
  status: string
  conta: string
}

function somarContagens(lista: ContagemExportContador[]): ContagemExportContador {
  return lista.reduce(
    (acc, c) => ({
      emitidas: acc.emitidas + c.emitidas,
      canceladas: acc.canceladas + c.canceladas,
      cce: acc.cce + c.cce,
      comprasComXml: acc.comprasComXml + c.comprasComXml,
      comprasAguardandoXml: acc.comprasAguardandoXml + c.comprasAguardandoXml,
      mdfe: acc.mdfe + c.mdfe,
      cteEmitidos: acc.cteEmitidos + c.cteEmitidos,
      cteRecebidos: acc.cteRecebidos + c.cteRecebidos,
      linhasResumo: acc.linhasResumo + c.linhasResumo,
    }),
    {
      emitidas: 0,
      canceladas: 0,
      cce: 0,
      comprasComXml: 0,
      comprasAguardandoXml: 0,
      mdfe: 0,
      cteEmitidos: 0,
      cteRecebidos: 0,
      linhasResumo: 0,
    },
  )
}

async function coletarConta(
  contaId: string,
  nomeConta: string,
  mes: number,
  ano: number,
  pastas: PastasExportContador,
  prefixoPasta: string,
): Promise<{ arquivos: ArquivoZip[]; contagem: ContagemExportContador; linhas: LinhaResumo[] }> {
  const { gte: gteStr, lt: ltStr } = limitesMesString(mes, ano)
  const { gte: gteDate, lt: ltDate } = limitesMesDate(mes, ano)
  const competencia = competenciaDe(mes, ano)
  const prefix = prefixoPasta ? `${prefixoPasta}/` : ''

  const [notasRows, comprasRows, ctesRows, clientes, produtores] = await Promise.all([
    prisma.notaFiscal.findMany({
      where: {
        contaId,
        origemNota: 'EMITIDA',
        dataEmissao: { gte: gteStr, lt: ltStr },
      },
    }),
    prisma.nfeRecebida.findMany({
      where: {
        contaId,
        dataEmissao: { gte: gteDate, lt: ltDate },
      },
    }),
    prisma.cteDocumento.findMany({
      where: {
        contaId,
        dataEmissao: { gte: gteDate, lt: ltDate },
      },
    }),
    prisma.cliente.findMany({
      where: { contaId },
      select: { id: true, nome: true, documento: true },
    }),
    prisma.produtor.findMany({
      where: { contaId },
      select: { id: true, nome: true, documento: true },
    }),
  ])

  const mapCliente = new Map(clientes.map((c) => [c.id, c]))
  const mapProdutor = new Map(produtores.map((p) => [p.id, p]))
  const arquivos: ArquivoZip[] = []
  const linhas: LinhaResumo[] = []
  const usadosEmitidas = new Set<string>()
  const usadosEventos = new Set<string>()
  const usadosCompras = new Set<string>()
  const usadosMdfe = new Set<string>()
  const usadosCteEmit = new Set<string>()
  const usadosCteRec = new Set<string>()

  let emitidas = 0
  let canceladas = 0
  let cce = 0
  let mdfe = 0
  let cteEmitidos = 0
  let cteRecebidos = 0

  for (const row of notasRows) {
    const nota = notaParaApi(row)
    const cliente = mapCliente.get(nota.clienteId)
    const produtor = mapProdutor.get(nota.produtorId)
    const chave = (nota.chaveAcesso || '').replace(/\D/g, '')
    const baseNome = chave.length === 44 ? `NFe-${nota.numeroNota}-${chave}` : `NFe-${nota.numeroNota}`

    if (nota.status === 'AUTORIZADA' && nota.xmlAutorizado?.trim()) {
      emitidas += 1
      if (pastas.emitidas) {
        const nome = nomeXmlUnico(usadosEmitidas, baseNome)
        arquivos.push({
          nome: `${prefix}01_NFe_Emitidas_Autorizadas/${nome}`,
          conteudo: nota.xmlAutorizado.trim(),
        })
      }
      if (pastas.resumo) {
        linhas.push({
          tipo: 'Saída',
          numero: String(nota.numeroNota),
          serie: String(nota.serie),
          chave: chave || nota.chaveAcesso,
          dataEmissao: dataBrDeIso(nota.dataEmissao),
          parte: cliente?.nome || produtor?.nome || '',
          documento: cliente?.documento || '',
          cfop: cfopPrincipalDeNota(nota),
          valor: nota.total.toFixed(2).replace('.', ','),
          status: 'AUTORIZADA',
          conta: nomeConta,
        })
      }
    }

    if (nota.status === 'CANCELADA') {
      canceladas += 1
      if (pastas.eventos) {
        if (nota.xmlAutorizado?.trim()) {
          const nome = nomeXmlUnico(usadosEventos, `${baseNome}-cancelada`)
          arquivos.push({
            nome: `${prefix}02_NFe_Canceladas_Eventos/${nome}`,
            conteudo: nota.xmlAutorizado.trim(),
          })
        } else {
          arquivos.push({
            nome: `${prefix}02_NFe_Canceladas_Eventos/${baseNome}-cancelamento.txt`,
            conteudo: [
              'XML de evento de cancelamento não persistido no Farm Pro+.',
              `Chave: ${chave || nota.chaveAcesso}`,
              `Protocolo: ${nota.protocoloCancelamento || '—'}`,
              `Data: ${nota.dhCancelamento || '—'}`,
            ].join('\n'),
          })
        }
      }
      if (pastas.resumo) {
        linhas.push({
          tipo: 'Cancelada',
          numero: String(nota.numeroNota),
          serie: String(nota.serie),
          chave: chave || nota.chaveAcesso,
          dataEmissao: dataBrDeIso(nota.dataEmissao),
          parte: cliente?.nome || '',
          documento: cliente?.documento || '',
          cfop: cfopPrincipalDeNota(nota),
          valor: nota.total.toFixed(2).replace('.', ','),
          status: 'CANCELADA',
          conta: nomeConta,
        })
      }
    }

    for (const carta of nota.cartasCorrecao || []) {
      if (!carta.xml?.trim()) continue
      const dh = carta.dhEvento || ''
      if (dh && !dh.startsWith(competencia) && !dh.includes(`-${pad2(mes)}-`)) {
        // Se tiver data e não for do mês, pula; sem data inclui se a nota for do mês
        if (dh.length >= 7 && dh.slice(0, 7) !== competencia) continue
      }
      cce += 1
      if (pastas.eventos) {
        const nome = nomeXmlUnico(usadosEventos, `${baseNome}-cce-${carta.sequencia}`)
        arquivos.push({
          nome: `${prefix}02_NFe_Canceladas_Eventos/${nome}`,
          conteudo: carta.xml.trim(),
        })
      }
    }

    const man = nota.manifesto
    if (
      man?.xml?.trim() &&
      (man.status === 'AUTORIZADO' || man.status === 'ENCERRADO' || man.status === 'CANCELADO')
    ) {
      const dh = man.dhAutorizacao || man.dhEvento || nota.dataEmissao
      const mesMan = dh.slice(0, 7)
      if (!mesMan || mesMan === competencia || nota.dataEmissao.startsWith(competencia)) {
        mdfe += 1
        if (pastas.mdfe) {
          const chaveM = (man.chave || '').replace(/\D/g, '')
          const baseM =
            chaveM.length >= 20 ? `MDFe-${man.numero}-${chaveM}` : `MDFe-${man.numero || nota.numeroNota}`
          const nome = nomeXmlUnico(usadosMdfe, baseM)
          arquivos.push({
            nome: `${prefix}04_MDFe_Transportes/${nome}`,
            conteudo: man.xml.trim(),
          })
          if (man.xmlEvento?.trim()) {
            const nomeEvt = nomeXmlUnico(usadosMdfe, `${baseM}-evento`)
            arquivos.push({
              nome: `${prefix}04_MDFe_Transportes/${nomeEvt}`,
              conteudo: man.xmlEvento.trim(),
            })
          }
        }
      }
    }
  }

  let comprasComXml = 0
  let comprasAguardandoXml = 0
  for (const compra of comprasRows) {
    const temXml = Boolean(compra.payloadXml?.trim()) && !compra.resumo
    const aguardando =
      compra.statusProcessamento === STATUS_PROC.AGUARDANDO_XML ||
      (compra.resumo &&
        compra.statusProcessamento !== STATUS_PROC.PROCESSADA_FAZENDA &&
        compra.statusProcessamento !== STATUS_PROC.PROCESSADA_TRANSPORTE &&
        compra.statusProcessamento !== STATUS_PROC.IGNORADA_PESSOAL)

    if (aguardando && !temXml) {
      comprasAguardandoXml += 1
      continue
    }
    if (!temXml) continue
    comprasComXml += 1
    if (pastas.compras) {
      const chave = (compra.chaveAcesso || '').replace(/\D/g, '')
      const base =
        chave.length === 44
          ? `NFe-Rec-${compra.numeroNota || 's'}-${chave}`
          : `NFe-Rec-${compra.id.slice(0, 8)}`
      const nome = nomeXmlUnico(usadosCompras, base)
      arquivos.push({
        nome: `${prefix}03_NFe_Recebidas_Compras/${nome}`,
        conteudo: compra.payloadXml.trim(),
      })
    }
    if (pastas.resumo) {
      let cfop = ''
      try {
        cfop = lerDadosXmlNfe(compra.payloadXml)?.produtos[0]?.cfop || ''
      } catch {
        cfop = ''
      }
      linhas.push({
        tipo: 'Entrada',
        numero: String(compra.numeroNota || ''),
        serie: String(compra.serie || ''),
        chave: compra.chaveAcesso,
        dataEmissao: compra.dataEmissao.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' }),
        parte: compra.nomeEmitente || '',
        documento: compra.cnpjEmitente || '',
        cfop,
        valor: compra.valorTotal.toFixed(2).replace('.', ','),
        status: compra.statusProcessamento,
        conta: nomeConta,
      })
    }
  }

  for (const cte of ctesRows) {
    const emitido = cte.origem === 'EMITIDA'
    const semXml = !cte.xmlOriginal?.trim() || cte.statusXml === 'SEM_XML_TERCEIRO'
    if (emitido) cteEmitidos += 1
    else cteRecebidos += 1
    const pastaOk = emitido ? pastas.cteEmitidos : pastas.cteRecebidos
    if (pastaOk) {
      const chave = (cte.chaveAcesso || '').replace(/\D/g, '')
      const base =
        chave.length === 44
          ? `CTe-${cte.numero || 's'}-${chave}`
          : `CTe-${cte.id.slice(0, 8)}`
      const usados = emitido ? usadosCteEmit : usadosCteRec
      const pasta = emitido ? '05_CTe_Emitidos' : '06_CTe_Recebidos'
      if (!semXml) {
        const nome = nomeXmlUnico(usados, base)
        arquivos.push({
          nome: `${prefix}${pasta}/${nome}`,
          conteudo: cte.xmlOriginal.trim(),
        })
      } else {
        const nome = nomeXmlUnico(usados, `${base}-SEM_XML`)
        const aviso = [
          'XML original indisponível na SEFAZ para este CT-e.',
          'Motivo: CPF/CNPJ do produtor não consta como Remetente, Destinatário, Tomador ou Autorizado (autXML).',
          `Chave: ${cte.chaveAcesso}`,
          `Emitente: ${cte.emitenteNome} (${cte.emitenteCnpjCpf})`,
          `Valor: ${cte.valorPrestacao.toFixed(2)}`,
          `statusXml: SEM_XML_TERCEIRO`,
          cte.observacao || '',
        ]
          .filter(Boolean)
          .join('\n')
        arquivos.push({
          nome: `${prefix}${pasta}/${nome}.txt`,
          conteudo: aviso,
        })
      }
    }
    if (pastas.resumo) {
      linhas.push({
        tipo: emitido ? 'CT-e Saída' : 'CT-e Entrada',
        numero: String(cte.numero || ''),
        serie: String(cte.serie || ''),
        chave: cte.chaveAcesso,
        dataEmissao: cte.dataEmissao.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' }),
        parte: emitido ? cte.tomadorNome : cte.emitenteNome,
        documento: emitido ? cte.tomadorCnpjCpf : cte.emitenteCnpjCpf,
        cfop: cte.cfop || '',
        valor: cte.valorPrestacao.toFixed(2).replace('.', ','),
        status: semXml ? `${cte.status}|SEM_XML_TERCEIRO` : cte.status,
        conta: nomeConta,
      })
    }
  }

  return {
    arquivos,
    linhas,
    contagem: {
      emitidas,
      canceladas,
      cce,
      comprasComXml,
      comprasAguardandoXml,
      mdfe,
      cteEmitidos,
      cteRecebidos,
      linhasResumo: linhas.length,
    },
  }
}

function montarCsv(linhas: LinhaResumo[], multiConta: boolean): string {
  const cabecalho = [
    ...(multiConta ? ['Fazenda'] : []),
    'Tipo',
    'Número',
    'Série',
    'Chave de Acesso',
    'Data Emissão',
    'Emitente/Destinatário',
    'CPF/CNPJ',
    'CFOP principal',
    'Valor Total',
    'Status',
  ]
  const corpo = linhas.map((l) =>
    [
      ...(multiConta ? [csvEscapar(l.conta)] : []),
      csvEscapar(l.tipo),
      csvEscapar(l.numero),
      csvEscapar(l.serie),
      csvEscapar(l.chave),
      csvEscapar(l.dataEmissao),
      csvEscapar(l.parte),
      csvEscapar(l.documento),
      csvEscapar(l.cfop),
      csvEscapar(l.valor),
      csvEscapar(l.status),
    ].join(';'),
  )
  return `\uFEFF${[cabecalho.join(';'), ...corpo].join('\r\n')}`
}

export async function previewExportContador(
  opcoes: OpcoesExportContador,
): Promise<PreviewExportContador> {
  const pastas = { ...PASTAS_EXPORT_PADRAO, ...opcoes.pastas }
  const competencia = competenciaDe(opcoes.mes, opcoes.ano)
  const contasDb = await prisma.conta.findMany({
    where: { id: { in: opcoes.contaIds } },
    select: { id: true, nome: true },
  })
  const nomePorId = new Map(contasDb.map((c) => [c.id, c.nome]))
  const contas: PreviewExportContador['contas'] = []

  for (const contaId of opcoes.contaIds) {
    const nome = nomePorId.get(contaId) || (contaId === 'default' ? 'Conta principal' : contaId)
    const { contagem } = await coletarConta(contaId, nome, opcoes.mes, opcoes.ano, pastas, '')
    contas.push({ contaId, nome, contagem })
  }

  const totais = somarContagens(contas.map((c) => c.contagem))
  return {
    ok: true,
    mes: pad2(opcoes.mes),
    ano: opcoes.ano,
    competencia,
    contas,
    totais,
    avisoAguardandoXml: totais.comprasAguardandoXml > 0,
  }
}

export async function gerarZipExportContador(opcoes: OpcoesExportContador): Promise<{
  bytes: Uint8Array
  nomeArquivo: string
  contagem: ContagemExportContador
  preview: PreviewExportContador
}> {
  const pastas = { ...PASTAS_EXPORT_PADRAO, ...opcoes.pastas }
  const competencia = competenciaDe(opcoes.mes, opcoes.ano)
  const multi = opcoes.contaIds.length > 1
  const contasDb = await prisma.conta.findMany({
    where: { id: { in: opcoes.contaIds } },
    select: { id: true, nome: true },
  })
  const nomePorId = new Map(contasDb.map((c) => [c.id, c.nome]))

  const arquivos: ArquivoZip[] = []
  const linhas: LinhaResumo[] = []
  const contasPreview: PreviewExportContador['contas'] = []

  for (const contaId of opcoes.contaIds) {
    const nome = nomePorId.get(contaId) || (contaId === 'default' ? 'Conta principal' : contaId)
    const prefixo = multi ? slugNome(nome) : ''
    const coletado = await coletarConta(contaId, nome, opcoes.mes, opcoes.ano, pastas, prefixo)
    arquivos.push(...coletado.arquivos)
    linhas.push(...coletado.linhas)
    contasPreview.push({ contaId, nome, contagem: coletado.contagem })
  }

  if (pastas.resumo) {
    arquivos.push({
      nome: `Resumo_Fiscal_${competencia}.csv`,
      conteudo: montarCsv(linhas, multi),
    })
  }

  arquivos.push({
    nome: 'LEIA-ME.txt',
    conteudo: [
      'Pacote contábil Farm Pro+',
      `Competência: ${competencia}`,
      `Gerado em: ${new Date().toISOString()}`,
      '',
      'Pastas:',
      '01_NFe_Emitidas_Autorizadas — nfeProc das saídas autorizadas',
      '02_NFe_Canceladas_Eventos — canceladas / CC-e (quando XML disponível)',
      '03_NFe_Recebidas_Compras — procNFe de entradas',
      '04_MDFe_Transportes — MDF-e autorizados/encerrados',
      'Resumo_Fiscal_YYYY-MM.csv — UTF-8 com BOM; separador ;',
    ].join('\n'),
  })

  const totais = somarContagens(contasPreview.map((c) => c.contagem))
  const nomeBase = multi
    ? `Contador_MultiFazendas_${competencia}`
    : `Contador_${slugNome(contasPreview[0]?.nome || 'Conta')}_${competencia}`

  const bytes = montarZipStoreBytes(arquivos)
  return {
    bytes,
    nomeArquivo: `${nomeBase}.zip`,
    contagem: totais,
    preview: {
      ok: true,
      mes: pad2(opcoes.mes),
      ano: opcoes.ano,
      competencia,
      contas: contasPreview,
      totais,
      avisoAguardandoXml: totais.comprasAguardandoXml > 0,
    },
  }
}

/** Resolve contas permitidas para o usuário da sessão. */
export async function resolverContasExport(
  gate: { usuario: { funcao: string }; contaId: string },
  pedido: { contaId?: string | null; todas?: boolean; contaIds?: string[] },
): Promise<{ ok: true; contaIds: string[] } | { ok: false; erro: string; status: number }> {
  const ehAdmin = gate.usuario.funcao === 'ADMIN'

  if (!ehAdmin) {
    if (pedido.todas || (pedido.contaIds && pedido.contaIds.length > 1)) {
      return { ok: false, erro: 'Apenas administradores exportam múltiplas fazendas.', status: 403 }
    }
    const pedida = pedido.contaId?.trim()
    if (pedida && pedida !== gate.contaId) {
      return { ok: false, erro: 'Você só pode exportar a fazenda da sua sessão.', status: 403 }
    }
    return { ok: true, contaIds: [gate.contaId] }
  }

  if (pedido.todas) {
    const todas = await prisma.conta.findMany({ select: { id: true }, orderBy: { nome: 'asc' } })
    return { ok: true, contaIds: todas.map((c) => c.id) }
  }

  if (pedido.contaIds?.length) {
    const ids = [...new Set(pedido.contaIds.map((id) => id.trim()).filter(Boolean))]
    const validas = await prisma.conta.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    })
    if (validas.length === 0) {
      return { ok: false, erro: 'Nenhuma fazenda válida informada.', status: 404 }
    }
    return { ok: true, contaIds: validas.map((c) => c.id) }
  }

  const unica = (pedido.contaId || gate.contaId || '').trim()
  if (!unica) return { ok: false, erro: 'Informe a fazenda.', status: 400 }
  const existe = await prisma.conta.findUnique({ where: { id: unica }, select: { id: true } })
  if (!existe) return { ok: false, erro: 'Fazenda não encontrada.', status: 404 }
  return { ok: true, contaIds: [unica] }
}
