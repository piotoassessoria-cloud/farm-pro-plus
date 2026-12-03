/**
 * Relatório consolidado de débitos de frota — Transpontual Transportes Eireli.
 * Data-base e emissão: 26/11/2026. Fontes: DETRAN-PR e SEFA-PR.
 *
 * Como atualizar
 * 1. Edite VEICULOS. Cada valor em `debitos` é a fonte da soma (reais, com centavos).
 * 2. Placa com aba Multas ainda não lida: apuracao "pendente" e debitos vazio.
 *    O PDF mostra "A apurar" e não soma essa placa.
 * 3. Quando a aba for extraída, mude para apuracao "confirmado", lance os débitos
 *    e alinhe o texto em ATENCAO (pendências não podem sumir do quadro sem isso).
 * 4. Rode: node scripts/gerar-relatorio-debitos-veiculos.mjs
 *    Se a soma mudar, o script para e imprime os novos centavos. Atualize
 *    CONFERENCIA com esses números e rode de novo — assim um PDF com total
 *    diferente não sai sem você ver.
 *
 * Efeito de cada categoria (não misture momento e categoria):
 * - Licenciamento + agora        → taxa em aberto, entra na guia do CRLV do veículo
 * - Multa Obrigatória + agora    → entra na mesma guia
 * - Multa Imposta + agora        → boleto próprio; também é "pagar agora" (trava o CRV/ATPV-e)
 * - Autuação Notificada + depois → ainda sem boleto; provisionamento
 *
 * IPVA não entra na soma. É só situação cadastral (quitado ou não informado).
 * valorPago de licenciamento é histórico de pagamento e também fica fora da soma.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { PDFDocument } from 'pdf-lib'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DESTINO = path.join(RAIZ, 'Relatorio_Debitos_Veiculos_2026.pdf')

const META = {
  titulo: 'RELATÓRIO CONSOLIDADO DE DÉBITOS E PENDÊNCIAS DOCUMENTAIS DE FROTA',
  proprietario: 'Transpontual Transportes Eireli',
  municipio: 'Foz do Iguaçu/PR',
  emissao: '26/11/2026',
  dataBase: '26/11/2026',
  fontes: ['DETRAN-PR', 'SEFA-PR'],
  fundamentoTransferencia: 'art. 124, inciso VIII, do Código de Trânsito Brasileiro (CTB)',
}

const ATENCAO = [
  {
    titulo: 'Cavalo BEH-5A07',
    texto:
      'Possui registro de alienação fiduciária (Scania Banco S.A.), exigindo a baixa do gravame pela financeira para concluir a transferência. Além disso, falta extrair a aba Multas deste cavalo no sistema do DETRAN-PR.',
  },
  {
    titulo: 'Implementos do Conjunto 2 (BED-1E30, BED-1E32 e BED-1E31)',
    texto:
      'Os licenciamentos 2026 já foram quitados em 29/04/2026; falta apenas conferir a aba Multas de cada placa para confirmar que não há autuações recentes.',
  },
]

const VEICULOS = [
  {
    placa: 'BEH-6A11',
    conjunto: 'Veículo avulso',
    papel: 'Cavalo',
    marcaModelo: 'SCANIA/R540 A6X4',
    ano: '2024',
    renavam: '01400690029',
    apuracao: 'confirmado',
    ipva2026: { status: 'quitado' },
    licenciamento2026: { status: 'em_aberto' },
    restricoes: [],
    pendencias: [],
    debitos: [
      debito('agora', 'Licenciamento', '2026', '—', 'Taxa de Licenciamento 2026 (DETRAN-PR)', 94.61),
      debito('agora', 'Multa Obrigatória', '05/12/2025', '126200-1L 6333742', 'Deixar de adentrar às áreas destinadas a pesagem de veículos', 212.29),
      debito('agora', 'Multa Obrigatória', '06/03/2026', '126200-1S 3047053', 'Deixar de adentrar às áreas destinadas a pesagem de veículos', 203.5),
      debito('agora', 'Multa Obrigatória', '17/03/2026', '126200-1S 4099482', 'Deixar de adentrar às áreas destinadas a pesagem de veículos', 205.88),
      debito('agora', 'Multa Obrigatória', '23/04/2026', '126200-1AA2804285', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 402.75),
      debito('agora', 'Multa Obrigatória', '28/04/2026', '113200-AI09320614', 'Transitar com o veículo com excesso de peso por eixo', 145.23),
      debito('agora', 'Multa Obrigatória', '29/04/2026', '126200-1AA7306603', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 402.75),
      debito('agora', 'Multa Imposta', '30/05/2026', '000100-N004873891', 'Ultrapassar pela contramão linha de divisão de fluxos opostos, contínua amarela', 1173.88),
      debito('agora', 'Multa Obrigatória', '15/06/2026', '113200-AI09517335', 'Transitar com o veículo com excesso de peso por eixo', 138.28),
      debito('agora', 'Multa Obrigatória', '18/07/2026', '126200-1VA4361602', 'Transitar em velocidade superior à máxima permitida em até 20%', 131.46),
      debito('depois', 'Autuação Notificada', '09/09/2026', '126200-1AA2220906', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 208.26),
      debito('depois', 'Autuação Notificada', '20/11/2026', '000100-N006662582', 'Conduzir o veículo registrado que não esteja devidamente licenciado', 234.78),
    ],
  },
  {
    placa: 'BEH-5A07',
    conjunto: 'Conjunto 1',
    papel: 'Cavalo',
    marcaModelo: 'SCANIA/R540 A6X4',
    ano: '2023/2024',
    renavam: '0137.562059-0',
    apuracao: 'pendente',
    ipva2026: { status: 'quitado' },
    licenciamento2026: { status: 'quitado', data: '13/10/2026', valorPago: 451.02 },
    restricoes: ['Alienação fiduciária — Scania Banco S.A. Exige baixa do gravame para transferir.'],
    pendencias: ['Falta extrair a aba Multas.'],
    debitos: [],
  },
  {
    placa: 'BEH-3J29',
    conjunto: 'Conjunto 1',
    papel: 'Carreta 1',
    marcaModelo: 'SR/FACCHINI SRF 2CB',
    ano: '',
    renavam: '0132.527169-9',
    apuracao: 'confirmado',
    ipva2026: { status: 'isento' },
    licenciamento2026: { status: 'quitado', data: '29/04/2026' },
    restricoes: [],
    pendencias: [],
    debitos: [
      debito('agora', 'Multa Obrigatória', '22/08/2025', '000100-N002986429', 'Conduzir o veículo com equipamento obrigatório ineficiente/inoperante', 208.07),
    ],
  },
  {
    placa: 'BEH-3J99',
    conjunto: 'Conjunto 1',
    papel: 'Dolly',
    marcaModelo: 'R/FACCHINI RE DL',
    ano: '',
    renavam: '0132.527056-0',
    apuracao: 'confirmado',
    ipva2026: { status: 'isento' },
    licenciamento2026: { status: 'quitado', data: '29/04/2026' },
    restricoes: [],
    pendencias: [],
    debitos: [
      debito('agora', 'Multa Obrigatória', '22/08/2025', '000100-N002986430', 'Conduzir o veículo com equipamento obrigatório ineficiente/inoperante', 208.07),
    ],
  },
  {
    placa: 'BEH-3J09',
    conjunto: 'Conjunto 1',
    papel: 'Carreta 2',
    marcaModelo: 'SR/FACCHINI SRF 2CB',
    ano: '',
    renavam: '0132.526895-7',
    apuracao: 'confirmado',
    ipva2026: { status: 'isento' },
    licenciamento2026: { status: 'quitado', data: '29/04/2026', valorPago: 1411.1 },
    restricoes: [],
    pendencias: [],
    debitos: [
      debito('agora', 'Multa Obrigatória', '20/03/2026', '113200-0001328425', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 271.35),
      debito('agora', 'Multa Imposta', '17/07/2026', '105300-E511005740', 'Avançar o sinal de parada obrigatória', 234.78),
      debito('depois', 'Autuação Notificada', '30/10/2026', '000300-S052148073', 'Transitar em velocidade superior à máxima permitida em até 20%', 104.13),
    ],
  },
  {
    placa: 'BEH-6A13',
    conjunto: 'Conjunto 2',
    papel: 'Cavalo',
    marcaModelo: 'SCANIA/R540 A6X4',
    ano: '2024',
    renavam: '0140.070009-1',
    apuracao: 'confirmado',
    ipva2026: { status: 'quitado' },
    licenciamento2026: { status: 'em_aberto' },
    restricoes: [],
    pendencias: [],
    debitos: [
      debito('agora', 'Licenciamento', '2026', '—', 'Taxa de Licenciamento 2026 (DETRAN-PR)', 94.61),
      debito('agora', 'Multa Obrigatória', '05/08/2025', '000100-N000067108', 'Transitar em desacordo c/ autorização expedida p/ veículo c/ dimensões excedentes', 210.16),
      debito('agora', 'Multa Obrigatória', '20/08/2025', '126200-1L 1041312', 'Deixar de adentrar às áreas destinadas a pesagem de veículos', 221.25),
      debito('agora', 'Multa Obrigatória', '17/09/2025', '113200-AI09420914', 'Transitar com o veículo com excesso de peso por eixo', 157.85),
      debito('agora', 'Multa Obrigatória', '17/09/2025', '113200-AI09420913', 'Retirar do local veículo legalmente retido para regularização, sem permissão', 332.58),
      debito('agora', 'Multa Obrigatória', '06/05/2026', '113200-AI09320728', 'Transitar com o veículo com excesso de peso por eixo', 145.23),
      debito('agora', 'Multa Obrigatória', '17/06/2026', '113200-AI09550032', 'Transitar com o veículo com excesso de peso por eixo', 138.28),
      debito('agora', 'Multa Obrigatória', '09/07/2026', '116200-Z001156880', 'Transitar em local/horário não permitido pela regul. estabelecida pela autoridade', 131.46),
      debito('agora', 'Multa Obrigatória', '24/07/2026', '113200-0001379213', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 592.8),
      debito('agora', 'Multa Obrigatória', '02/08/2026', '126200-1VA4625912', 'Transitar em velocidade superior à máxima permitida em até 20%', 131.46),
      debito('depois', 'Autuação Notificada', '04/08/2026', '000100-N005851024', 'Conduzir veículo de transp. passag. ou carga em desacordo c/ as cond. do Art. 67-A CTB', 104.13),
      debito('agora', 'Multa Imposta', '25/08/2026', '116200-NIC1173270', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 208.26),
      debito('depois', 'Autuação Notificada', '17/09/2026', '126200-1AA3084046', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 208.26),
      debito('depois', 'Autuação Notificada', '18/09/2026', '113200-0001400339', 'Multa por não identificação do condutor infrator (pessoa jurídica)', 469.55),
    ],
  },
  {
    placa: 'BED-1E30',
    conjunto: 'Conjunto 2',
    papel: 'Carreta 1',
    marcaModelo: 'SR/RANDON SR BA',
    ano: '',
    renavam: '0118.949867-4',
    apuracao: 'pendente',
    ipva2026: { status: 'isento' },
    licenciamento2026: { status: 'quitado', data: '29/04/2026', valorPago: 94.61 },
    restricoes: [],
    pendencias: ['Falta conferir a aba Multas.'],
    debitos: [],
  },
  {
    placa: 'BED-1E32',
    conjunto: 'Conjunto 2',
    papel: 'Dolly',
    marcaModelo: 'R/RANDON RE DL',
    ano: '',
    renavam: '0118.949699-0',
    apuracao: 'pendente',
    ipva2026: { status: 'isento' },
    licenciamento2026: { status: 'quitado', data: '29/04/2026', valorPago: 94.61 },
    restricoes: [],
    pendencias: ['Falta conferir a aba Multas.'],
    debitos: [],
  },
  {
    placa: 'BED-1E31',
    conjunto: 'Conjunto 2',
    papel: 'Carreta 2',
    marcaModelo: 'SR/RANDON SR BA',
    ano: '',
    renavam: '0118.950016-4',
    apuracao: 'pendente',
    ipva2026: { status: 'isento' },
    licenciamento2026: { status: 'quitado', data: '29/04/2026', valorPago: 774.12 },
    restricoes: [],
    pendencias: ['Falta conferir a aba Multas.'],
    debitos: [],
  },
]

/** Totais publicados desta versão, em centavos. Trava contra soma silenciosa errada. */
const CONFERENCIA = {
  agora: 639684,
  depois: 132911,
  geral: 772595,
  licenciamento: 18922,
  obrigatorias: 459070,
  impostas: 161692,
  placas: {
    'BEH-6A11': { agora: 311063, depois: 44304, guia: 193675, impostas: 117388 },
    'BEH-3J29': { agora: 20807, depois: 0, guia: 20807, impostas: 0 },
    'BEH-3J99': { agora: 20807, depois: 0, guia: 20807, impostas: 0 },
    'BEH-3J09': { agora: 50613, depois: 10413, guia: 27135, impostas: 23478 },
    'BEH-6A13': { agora: 236394, depois: 78194, guia: 215568, impostas: 20826 },
  },
}

const MOMENTO_DA_CATEGORIA = {
  Licenciamento: 'agora',
  'Multa Obrigatória': 'agora',
  'Multa Imposta': 'agora',
  'Autuação Notificada': 'depois',
}

function debito(momento, categoria, data, auto, descricao, valor) {
  return { momento, categoria, data, auto, descricao, valor }
}

function reaisParaCentavos(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error(`Valor inválido: ${valor}`)
  }
  return Math.round(valor * 100)
}

function moeda(centavos) {
  const negativo = centavos < 0
  const absoluto = Math.abs(centavos)
  const inteiro = Math.floor(absoluto / 100)
  const decimal = String(absoluto % 100).padStart(2, '0')
  const milhar = String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `R$\u00A0${negativo ? '-' : ''}${milhar},${decimal}`
}

function esc(valor) {
  return String(valor)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function listaPt(itens) {
  if (itens.length <= 1) return itens[0] ?? ''
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`
}

function fmtPct(numero) {
  return `${numero.toFixed(1).replace('.', ',')}%`
}

function exigir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem)
}

function somar(debitos, filtro) {
  return debitos.filter(filtro).reduce((total, item) => total + item.centavos, 0)
}

function montar() {
  const veiculos = VEICULOS.map((veiculo) => {
    const debitos = veiculo.debitos.map((item) => ({
      ...item,
      centavos: reaisParaCentavos(item.valor),
    }))
    const licenciamento = somar(debitos, (item) => item.categoria === 'Licenciamento')
    const obrigatorias = somar(debitos, (item) => item.categoria === 'Multa Obrigatória')
    const impostas = somar(debitos, (item) => item.categoria === 'Multa Imposta')
    const agora = somar(debitos, (item) => item.momento === 'agora')
    const depois = somar(debitos, (item) => item.momento === 'depois')
    return {
      ...veiculo,
      debitos,
      totais: {
        licenciamento,
        obrigatorias,
        impostas,
        guia: licenciamento + obrigatorias,
        agora,
        depois,
        geral: agora + depois,
      },
    }
  })

  const confirmados = veiculos.filter((veiculo) => veiculo.apuracao === 'confirmado')
  const debitos = confirmados.flatMap((veiculo) => veiculo.debitos)
  const totais = {
    licenciamento: somar(debitos, (item) => item.categoria === 'Licenciamento'),
    obrigatorias: somar(debitos, (item) => item.categoria === 'Multa Obrigatória'),
    impostas: somar(debitos, (item) => item.categoria === 'Multa Imposta'),
    agora: somar(debitos, (item) => item.momento === 'agora'),
    depois: somar(debitos, (item) => item.momento === 'depois'),
  }
  totais.geral = totais.agora + totais.depois
  totais.guia = totais.licenciamento + totais.obrigatorias

  const contagens = {
    licenciamento: debitos.filter((item) => item.categoria === 'Licenciamento').length,
    obrigatorias: debitos.filter((item) => item.categoria === 'Multa Obrigatória').length,
    impostas: debitos.filter((item) => item.categoria === 'Multa Imposta').length,
    notificadas: debitos.filter((item) => item.categoria === 'Autuação Notificada').length,
    lancamentos: debitos.length,
    confirmados: confirmados.length,
    pendentes: veiculos.length - confirmados.length,
  }

  return { veiculos, confirmados, totais, contagens }
}

function validar(modelo) {
  const placas = new Set()
  for (const veiculo of modelo.veiculos) {
    exigir(/^[A-Z]{3}-\d[A-Z]\d{2}$/.test(veiculo.placa), `Placa inválida: ${veiculo.placa}`)
    exigir(!placas.has(veiculo.placa), `Placa repetida: ${veiculo.placa}`)
    placas.add(veiculo.placa)
    exigir(veiculo.apuracao === 'confirmado' || veiculo.apuracao === 'pendente', `${veiculo.placa}: apuracao inválida`)
    exigir(
      veiculo.ipva2026.status === 'quitado' || veiculo.ipva2026.status === 'isento' || veiculo.ipva2026.status === 'nao_informado',
      `${veiculo.placa}: IPVA só pode ser quitado, isento ou nao_informado (não entra na soma)`,
    )
    exigir(veiculo.licenciamento2026.status === 'em_aberto' || veiculo.licenciamento2026.status === 'quitado', `${veiculo.placa}: licenciamento inválido`)

    const taxas = veiculo.debitos.filter((item) => item.categoria === 'Licenciamento')
    if (veiculo.licenciamento2026.status === 'em_aberto') {
      exigir(taxas.length === 1, `${veiculo.placa}: licenciamento em aberto precisa de um débito de Licenciamento`)
    } else {
      exigir(taxas.length === 0, `${veiculo.placa}: licenciamento quitado não pode ter débito de Licenciamento (evita soma em dobro)`)
    }

    if (veiculo.apuracao === 'pendente') {
      exigir(veiculo.debitos.length === 0, `${veiculo.placa} está pendente e tem débitos. Mude apuracao para "confirmado" ou esvazie debitos.`)
      const citado = ATENCAO.some((item) => item.titulo.includes(veiculo.placa) || item.texto.includes(veiculo.placa))
      exigir(citado, `${veiculo.placa} está pendente e não aparece no quadro ATENCAO`)
    }

    for (const item of veiculo.debitos) {
      const momentoEsperado = MOMENTO_DA_CATEGORIA[item.categoria]
      exigir(momentoEsperado, `${veiculo.placa}: categoria desconhecida "${item.categoria}"`)
      exigir(item.momento === momentoEsperado, `${veiculo.placa}: ${item.categoria} precisa ter momento "${momentoEsperado}"`)
      exigir(item.centavos > 0, `${veiculo.placa}: valor zerado ou negativo em ${item.auto}`)
      exigir(item.descricao.trim(), `${veiculo.placa}: descrição vazia`)
      if (item.categoria === 'Licenciamento') {
        exigir(item.data === '2026', `${veiculo.placa}: licenciamento usa data "2026"`)
        exigir(item.auto === '—', `${veiculo.placa}: licenciamento usa auto "—"`)
      } else {
        exigir(/^\d{2}\/\d{2}\/\d{4}$/.test(item.data), `${veiculo.placa}: data inválida ${item.data}`)
        exigir(item.auto && item.auto !== '—', `${veiculo.placa}: auto de infração vazio`)
      }
    }

    const { totais } = veiculo
    exigir(totais.guia === totais.licenciamento + totais.obrigatorias, `${veiculo.placa}: guia não fecha`)
    exigir(totais.agora === totais.guia + totais.impostas, `${veiculo.placa}: pagar agora não fecha com guia + impostas`)
    exigir(totais.geral === totais.agora + totais.depois, `${veiculo.placa}: total não fecha`)
  }

  const { totais } = modelo
  exigir(totais.agora === totais.guia + totais.impostas, 'Total a pagar agora não fecha com a composição')
  exigir(totais.geral === totais.agora + totais.depois, 'Total geral não fecha')
  exigir(
    totais.geral === totais.licenciamento + totais.obrigatorias + totais.impostas + totais.depois,
    'Composição dos quatro blocos não fecha com o total geral',
  )

  const somaPlacas = modelo.confirmados.reduce(
    (acumulado, veiculo) => ({
      agora: acumulado.agora + veiculo.totais.agora,
      depois: acumulado.depois + veiculo.totais.depois,
    }),
    { agora: 0, depois: 0 },
  )
  exigir(somaPlacas.agora === totais.agora && somaPlacas.depois === totais.depois, 'Soma das placas diverge do total')

  const divergencias = []
  const conferir = (rotulo, obtido, esperado) => {
    if (obtido !== esperado) divergencias.push(`${rotulo}: calculado ${obtido} (${moeda(obtido)}), conferência ${esperado} (${moeda(esperado)})`)
  }
  conferir('pagar agora', totais.agora, CONFERENCIA.agora)
  conferir('pagar depois', totais.depois, CONFERENCIA.depois)
  conferir('total geral', totais.geral, CONFERENCIA.geral)
  conferir('licenciamento', totais.licenciamento, CONFERENCIA.licenciamento)
  conferir('multas obrigatórias', totais.obrigatorias, CONFERENCIA.obrigatorias)
  conferir('multas impostas', totais.impostas, CONFERENCIA.impostas)

  for (const veiculo of modelo.confirmados) {
    const esperado = CONFERENCIA.placas[veiculo.placa]
    if (!esperado) {
      divergencias.push(
        `${veiculo.placa} confirmada sem linha em CONFERENCIA (agora ${veiculo.totais.agora}, depois ${veiculo.totais.depois}, guia ${veiculo.totais.guia}, impostas ${veiculo.totais.impostas})`,
      )
      continue
    }
    conferir(`${veiculo.placa} agora`, veiculo.totais.agora, esperado.agora)
    conferir(`${veiculo.placa} depois`, veiculo.totais.depois, esperado.depois)
    conferir(`${veiculo.placa} guia`, veiculo.totais.guia, esperado.guia)
    conferir(`${veiculo.placa} impostas`, veiculo.totais.impostas, esperado.impostas)
  }
  for (const placa of Object.keys(CONFERENCIA.placas)) {
    if (!modelo.confirmados.some((veiculo) => veiculo.placa === placa)) {
      divergencias.push(`CONFERENCIA cita ${placa}, que não está confirmada`)
    }
  }
  if (divergencias.length) {
    throw new Error(
      `A soma calculada não bate com CONFERENCIA. Se os lançamentos novos estiverem certos, atualize CONFERENCIA e rode de novo:\n${divergencias.join('\n')}`,
    )
  }
}

function badge(tipo, texto) {
  return `<span class="badge badge-${tipo}">${esc(texto)}</span>`
}

function celulaValor(veiculo, centavos) {
  if (veiculo.apuracao === 'pendente') return '<span class="apurar">A apurar</span>'
  return `<span class="valor-num">${moeda(centavos)}</span>`
}

function badgesSituacao(veiculo) {
  if (veiculo.apuracao === 'pendente') return badge('pendente', 'Pendente de verificação')
  const partes = []
  if (veiculo.totais.agora > 0) partes.push(badge('agora', 'Pagar agora'))
  if (veiculo.totais.depois > 0) partes.push(badge('depois', 'Pagar depois'))
  if (!partes.length) partes.push(badge('ok', 'Sem pendências'))
  return partes.join(' ')
}

function classeLinha(veiculo) {
  if (veiculo.apuracao === 'pendente') return 'linha-pendente'
  if (veiculo.totais.agora > 0) return 'linha-agora'
  if (veiculo.totais.depois > 0) return 'linha-depois'
  return 'linha-ok'
}

function textoObs(veiculo) {
  const partes = []
  if (veiculo.nota) partes.push(veiculo.nota)
  if (veiculo.totais.impostas > 0) partes.push('Inclui multa imposta em boleto próprio.')
  partes.push(...veiculo.restricoes, ...veiculo.pendencias)
  return partes.join(' ')
}

function htmlIpva(veiculo) {
  if (veiculo.ipva2026.status === 'quitado') return badge('ok', 'Quitado')
  if (veiculo.ipva2026.status === 'isento') return '<span class="badge badge-ok badge-longo">Não incide (Isento)</span>'
  return badge('neutro', 'Não informado')
}

function htmlLicenciamento(veiculo) {
  const lic = veiculo.licenciamento2026
  if (lic.status === 'em_aberto') {
    return `${badge('agora', 'Em aberto')}<span class="detalhe-celula">Taxa ${moeda(veiculo.totais.licenciamento)}<br>já incluída em Pagar agora</span>`
  }
  const pago = lic.valorPago == null ? '' : `<br>${moeda(reaisParaCentavos(lic.valorPago))} · histórico, fora do total`
  const data = lic.data ? `<span class="detalhe-celula">Pago em ${esc(lic.data)}${pago}</span>` : ''
  return `${badge('ok', 'Quitado')}${data}`
}

function modeloVeiculo(veiculo) {
  return veiculo.ano ? `${veiculo.marcaModelo} ${veiculo.ano}` : veiculo.marcaModelo
}

function periodoNotificacoes(modelo) {
  const datas = modelo.confirmados
    .flatMap((veiculo) => veiculo.debitos)
    .filter((item) => item.momento === 'depois')
    .map((item) => item.data)
    .filter((data) => /^\d{2}\/\d{2}\/\d{4}$/.test(data))
    .sort((a, b) => a.slice(6) + a.slice(3, 5) + a.slice(0, 2) < b.slice(6) + b.slice(3, 5) + b.slice(0, 2) ? -1 : 1)
  if (!datas.length) return 'em datas anteriores'
  return `entre ${datas[0]} e ${datas[datas.length - 1]}`
}

function placasCom(modelo, filtro) {
  return modelo.confirmados.filter(filtro).map((veiculo) => veiculo.placa)
}

function htmlDocumento(modelo) {
  const { totais, contagens } = modelo
  const pctAgora = Math.round((totais.agora / totais.geral) * 1000) / 10
  const pctDepois = Math.round(1000 - pctAgora * 10) / 10
  const ipvaQuitado = modelo.veiculos.filter((veiculo) => veiculo.ipva2026.status === 'quitado').map((veiculo) => veiculo.placa)
  const ipvaIsentos = modelo.veiculos.filter((veiculo) => veiculo.ipva2026.status === 'isento').map((veiculo) => veiculo.placa)
  const placasAgora = placasCom(modelo, (veiculo) => veiculo.totais.agora > 0)
  const placasDepois = placasCom(modelo, (veiculo) => veiculo.totais.depois > 0)
  const pendentes = modelo.veiculos.filter((veiculo) => veiculo.apuracao === 'pendente')

  const linhasResumo = modelo.veiculos
    .map((veiculo) => {
      const obs = textoObs(veiculo)
      return `<tr class="evitar-quebra ${classeLinha(veiculo)}">
        <td>
          <div class="placa">${esc(veiculo.placa)}</div>
          <div class="identidade">${esc(veiculo.conjunto)} · ${esc(veiculo.papel)}</div>
          <div class="identidade">${esc(modeloVeiculo(veiculo))}</div>
          <div class="identidade">Renavam ${esc(veiculo.renavam)}</div>
          <div class="situacao">${badgesSituacao(veiculo)}</div>
          ${obs ? `<div class="obs">${esc(obs)}</div>` : ''}
        </td>
        <td class="centro">${htmlIpva(veiculo)}</td>
        <td>${htmlLicenciamento(veiculo)}</td>
        <td class="num">${celulaValor(veiculo, veiculo.totais.agora)}</td>
        <td class="num">${celulaValor(veiculo, veiculo.totais.depois)}</td>
        <td class="num">${celulaValor(veiculo, veiculo.totais.geral)}</td>
      </tr>`
    })
    .join('')

  const detalhe = modelo.confirmados
    .filter((veiculo) => veiculo.debitos.length)
    .map((veiculo, indice) => {
      const linhas = veiculo.debitos
        .map(
          (item) => `<tr class="evitar-quebra ${item.momento}">
            <td>${badge(item.momento === 'agora' ? 'agora' : 'depois', item.momento === 'agora' ? 'Pagar agora' : 'Pagar depois')}</td>
            <td>${esc(item.categoria)}</td>
            <td class="nowrap">${esc(item.data)}</td>
            <td class="auto">${esc(item.auto)}</td>
            <td>${esc(item.descricao)}</td>
            <td class="num valor-num">${moeda(item.centavos)}</td>
          </tr>`,
        )
        .join('')
      const guia =
        veiculo.totais.impostas > 0
          ? `<span class="guia">Guia CRLV ${moeda(veiculo.totais.guia)} + multa imposta ${moeda(veiculo.totais.impostas)}</span>`
          : ''
      return `<section class="placa-bloco">
        <header class="placa-head evitar-quebra">
          <div class="indice">${String(indice + 1).padStart(2, '0')}</div>
          <div class="placa-id">
            <h3>Placa ${esc(veiculo.placa)}</h3>
            <p>${esc(modeloVeiculo(veiculo))} — Renavam ${esc(veiculo.renavam)}</p>
            <p class="identidade">${esc(veiculo.conjunto)} · ${esc(veiculo.papel)}</p>
          </div>
          <div class="placa-valores">
            <span>Pagar agora <strong>${moeda(veiculo.totais.agora)}</strong></span>
            <span>Pagar depois <strong>${moeda(veiculo.totais.depois)}</strong></span>
            <span>Total <strong>${moeda(veiculo.totais.geral)}</strong></span>
          </div>
        </header>
        <table class="detalhe">
          <thead>
            <tr>
              <th>Momento</th>
              <th>Categoria DETRAN</th>
              <th>Data</th>
              <th>Auto de infração</th>
              <th>Descrição</th>
              <th class="num">Valor (R$)</th>
            </tr>
          </thead>
          <tbody>${linhas}</tbody>
        </table>
        <div class="subtotal evitar-quebra">
          <div><span class="lbl">Subtotal ${esc(veiculo.placa)}</span>${guia}</div>
          <div class="subs">
            <span>Pagar agora <strong>${moeda(veiculo.totais.agora)}</strong></span>
            <span>Pagar depois <strong>${moeda(veiculo.totais.depois)}</strong></span>
            <span>Total <strong>${moeda(veiculo.totais.geral)}</strong></span>
          </div>
        </div>
      </section>`
    })
    .join('')

  const conferencia = modelo.confirmados
    .map(
      (veiculo) => `<tr class="evitar-quebra">
        <td><strong>${esc(veiculo.placa)}</strong> <span class="identidade">${esc(veiculo.papel)}</span></td>
        <td class="num">${veiculo.debitos.length}</td>
        <td class="num valor-num">${moeda(veiculo.totais.agora)}</td>
        <td class="num valor-num">${moeda(veiculo.totais.depois)}</td>
        <td class="num valor-num">${moeda(veiculo.totais.geral)}</td>
      </tr>`,
    )
    .join('')

  const atencao = ATENCAO.map(
    (item) => `<h4>${esc(item.titulo)}</h4><p>${esc(item.texto)}</p>`,
  ).join('')

  const conjuntos = [...new Set(modelo.veiculos.map((veiculo) => veiculo.conjunto).filter((nome) => nome.startsWith('Conjunto')))]
  const avulsos = modelo.veiculos.filter((veiculo) => !veiculo.conjunto.startsWith('Conjunto')).length
  const frota = `${modelo.veiculos.length} placas · ${listaPt(conjuntos)}${avulsos ? ` e ${avulsos} veículo avulso` : ''}`

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${esc(META.titulo)}</title>
  <style>${CSS}</style>
</head>
<body>
  <section class="hero evitar-quebra">
    <div class="hero-top">
      <div class="kicker">Seção 1 · Resumo executivo</div>
      <div class="chip">Emissão e data-base · ${esc(META.emissao)}</div>
    </div>
    <h1>${esc(META.titulo)}</h1>
    <p class="proprietario"><span>Proprietário atual no cadastro</span>${esc(META.proprietario)} — ${esc(META.municipio)}</p>
    <p class="fontes">${esc(META.fontes.join(' e '))} · ${esc(frota)}</p>
  </section>

  <p class="lede">Apuração apresentada ao antigo proprietário, ${esc(META.proprietario)}, ainda constante como proprietário atual no cadastro do DETRAN-PR. Os débitos confirmados até ${esc(META.dataBase)} estão separados entre o que precisa ser quitado agora, para liberar o CRLV 2026 e a transferência, e o que fica provisionado até a autuação virar penalidade com boleto.</p>

  <div class="cards">
    <article class="card card-agora evitar-quebra">
      <div class="card-kicker">Total a pagar agora</div>
      <div class="card-sub">Imediato · bloqueia CRLV e transferência</div>
      <div class="card-valor">${moeda(totais.agora)}</div>
      <p>Licenciamentos em aberto + multas obrigatórias + multas impostas.</p>
    </article>
    <article class="card card-depois evitar-quebra">
      <div class="card-kicker">Total a pagar depois</div>
      <div class="card-sub">Provisionamento · em notificação</div>
      <div class="card-valor">${moeda(totais.depois)}</div>
      <p>Autuações notificadas em processamento, ainda sem boleto.</p>
    </article>
    <article class="card card-total evitar-quebra">
      <div class="card-kicker">Total geral apurado</div>
      <div class="card-sub">Débitos confirmados até ${esc(META.dataBase)}</div>
      <div class="card-valor">${moeda(totais.geral)}</div>
      <p>Soma dos débitos confirmados. Placas a apurar não entram neste número.</p>
    </article>
  </div>

  <div class="composicao">
    <article class="comp comp-agora evitar-quebra">
      <span>Licenciamento 2026 em aberto</span>
      <strong>${moeda(totais.licenciamento)}</strong>
      <em>${contagens.licenciamento} taxas · entram na guia do CRLV de cada veículo</em>
    </article>
    <article class="comp comp-agora evitar-quebra">
      <span>Multas obrigatórias</span>
      <strong>${moeda(totais.obrigatorias)}</strong>
      <em>${contagens.obrigatorias} autos · entram na mesma guia</em>
    </article>
    <article class="comp comp-imposta evitar-quebra">
      <span>Multas impostas</span>
      <strong>${moeda(totais.impostas)}</strong>
      <em>${contagens.impostas} autos · boleto próprio · travam o CRV/ATPV-e</em>
    </article>
    <article class="comp comp-depois evitar-quebra">
      <span>Autuações notificadas</span>
      <strong>${moeda(totais.depois)}</strong>
      <em>${contagens.notificadas} autos · ainda sem boleto</em>
    </article>
  </div>

  <div class="barra-bloco evitar-quebra">
    <div class="barra" aria-hidden="true">
      <span class="a" style="width:${pctAgora}%"></span>
      <span class="d" style="width:${pctDepois}%"></span>
    </div>
    <div class="barra-legenda">
      <span><i class="dot dot-agora"></i> Pagar agora · ${moeda(totais.agora)} · ${fmtPct(pctAgora)}</span>
      <span><i class="dot dot-depois"></i> Pagar depois · ${moeda(totais.depois)} · ${fmtPct(pctDepois)}</span>
    </div>
    <p class="nota-barra">Participação sobre o total confirmado de ${moeda(totais.geral)}. ${pendentes.length} placas a apurar ficam de fora desta barra. IPVA 2026 (SEFA-PR) quitado em ${esc(listaPt(ipvaQuitado))} — fora dos totais. Nos reboques e semirreboques (${esc(listaPt(ipvaIsentos))}) o IPVA não incide: no Paraná, esses veículos não sofrem incidência de IPVA por não possuírem força motriz própria (Lei Estadual nº 14.260/2003) e estão regulares quanto a esse tributo.</p>
  </div>

  <h2><span class="num">2</span> Ordem e urgência dos pagamentos</h2>
  <p class="criterio"><strong>Critério.</strong> Em cada veículo, a guia de licenciamento do DETRAN-PR reúne a taxa em aberto e as multas obrigatórias. A multa imposta tem boleto próprio e entra em pagar agora porque impede a expedição do CRV/ATPV-e. A autuação notificada entra em pagar depois porque o boleto ainda não existe.</p>

  <article class="box box-agora evitar-quebra">
    <p class="olho">Quitação imediata</p>
    <h3>O que será pago agora — <span class="cor-agora">${moeda(totais.agora)}</span></h3>
    <p>Dois grupos compõem este valor, nas placas ${esc(listaPt(placasAgora))}. Os dois bloqueiam a regularização, por motivos diferentes, e por isso não podem esperar. São ${contagens.licenciamento} taxas de licenciamento, ${contagens.obrigatorias} multas obrigatórias e ${contagens.impostas} multas impostas.</p>
    <h4>Taxas de licenciamento 2026 em aberto (${moeda(totais.licenciamento)}) e multas obrigatórias vencidas (${moeda(totais.obrigatorias)})</h4>
    <p>São débitos já vencidos. Impedem a emissão do CRLV 2026 e bloqueiam a circulação regular e a transferência do veículo. No DETRAN-PR, em cada veículo, a taxa de licenciamento e as multas obrigatórias são pagas em guia única de licenciamento.</p>
    <h4>Multas impostas (${moeda(totais.impostas)})</h4>
    <p>São infrações cuja defesa prévia já encerrou e cuja penalidade já foi aplicada, com boleto gerado. Mesmo que o vencimento do boleto ainda esteja no prazo, o DETRAN-PR bloqueia a expedição do novo CRV/ATPV-e (transferência de propriedade) enquanto houver multa imposta em aberto, nos termos do ${esc(META.fundamentoTransferencia)}. Essas multas precisam ser quitadas agora para liberar a transferência.</p>
  </article>

  <article class="box box-depois evitar-quebra">
    <p class="olho">Provisionamento de curto prazo</p>
    <h3>O que será pago depois — <span class="cor-depois">${moeda(totais.depois)}</span></h3>
    <h4>Autuações notificadas</h4>
    <p>São ${contagens.notificadas} infrações cometidas em datas anteriores, ${esc(periodoNotificacoes(modelo))}, nas placas ${esc(listaPt(placasDepois))}. Ainda estão na fase inicial de notificação, com prazo aberto para indicação de condutor ou defesa prévia. Ainda não possuem boleto emitido para pagamento imediato no sistema. Assim que o prazo encerrar e o órgão autuador converter a autuação em penalidade, o valor deverá ser quitado ou reembolsado pelo antigo proprietário. Enquanto o boleto não existe, o valor fica apenas provisionado e não entra na guia de licenciamento desta data-base.</p>
  </article>

  <article class="box box-atencao evitar-quebra">
    <p class="olho">Atenção · fora do total de ${moeda(totais.geral)}</p>
    <h3>Pendências de conferência e restrições administrativas</h3>
    <p>Os pontos abaixo não são débito pecuniário confirmado nesta apuração e não foram somados. O total geral pode aumentar quando a aba Multas for conferida. Ausência de lançamento aqui não significa placa sem débito.</p>
    ${atencao}
    <p>A alienação fiduciária não é multa nem licenciamento. O saldo do contrato com a financeira não está neste relatório.</p>
  </article>

  <h2><span class="num">3</span> Quadro resumo por veículo e conjunto</h2>
  <ul class="legenda evitar-quebra">
    <li>${badge('agora', 'Pagar agora')} Bloqueia CRLV e transferência.</li>
    <li>${badge('depois', 'Pagar depois')} Autuação ainda sem boleto.</li>
    <li>${badge('ok', 'Quitado')} IPVA do cavalo ou licenciamento já pago. Não incide (Isento): reboque e semirreboque, sem IPVA no Paraná.</li>
    <li>${badge('pendente', 'Pendente de verificação')} Aba Multas não lida. Não é zero.</li>
  </ul>
  <table class="resumo">
    <caption>Valores de licenciamento já pagos aparecem só como histórico e não compõem as colunas. “A apurar” fica de fora da linha de total. Data-base ${esc(META.dataBase)}.</caption>
    <thead>
      <tr>
        <th>Veículo</th>
        <th class="centro">IPVA 2026</th>
        <th>Licenciamento 2026</th>
        <th class="num">Pagar agora</th>
        <th class="num">Pagar depois</th>
        <th class="num">Total</th>
      </tr>
    </thead>
    <tbody>
      ${linhasResumo}
      <tr class="total evitar-quebra">
        <td>Total confirmado em ${esc(META.dataBase)}<span class="total-nota">Não inclui placas com valor a apurar.</span></td>
        <td></td>
        <td></td>
        <td class="num">${moeda(totais.agora)}</td>
        <td class="num">${moeda(totais.depois)}</td>
        <td class="num">${moeda(totais.geral)}</td>
      </tr>
    </tbody>
  </table>

  <h2 class="nova-pagina"><span class="num">4</span> Detalhamento analítico por auto de infração</h2>
  <p class="criterio">A ordem das linhas segue o extrato consultado. Em uma mesma placa, pagar agora e pagar depois podem se alternar quando as datas se intercalam. Cada valor abaixo já está incluído no quadro da seção 3 — não some de novo.</p>
  ${detalhe}

  <article class="box box-atencao evitar-quebra">
    <p class="olho">Sem lançamento analítico · não é “sem débito”</p>
    <h3>Placas com a aba Multas ainda não extraída</h3>
    <p>${esc(listaPt(pendentes.map((veiculo) => `${veiculo.placa} (${veiculo.conjunto} · ${veiculo.papel})`)))}. Não há tabela de autos destas placas porque a consulta não trouxe a aba Multas. Isso não confirma ausência de autuação. Elas permanecem como pendência de verificação e fora do total de ${moeda(totais.geral)}.</p>
  </article>

  <h3 class="fechamento-titulo">Conferência da soma</h3>
  <p class="criterio">Soma dos lançamentos da seção 4, na ordem da frota, sem as placas a apurar. O resultado é o dos cartões da seção 1: ${contagens.lancamentos} lançamentos em ${contagens.confirmados} placas.</p>
  <table class="resumo conferencia">
    <thead>
      <tr>
        <th>Placa confirmada</th>
        <th class="num">Lançamentos</th>
        <th class="num">Pagar agora</th>
        <th class="num">Pagar depois</th>
        <th class="num">Total</th>
      </tr>
    </thead>
    <tbody>
      ${conferencia}
      <tr class="total evitar-quebra">
        <td>Total confirmado em ${esc(META.dataBase)}</td>
        <td class="num">${contagens.lancamentos}</td>
        <td class="num">${moeda(totais.agora)}</td>
        <td class="num">${moeda(totais.depois)}</td>
        <td class="num">${moeda(totais.geral)}</td>
      </tr>
    </tbody>
  </table>
  <p class="criterio">Nas placas com multa imposta, pagar agora reúne duas cobranças distintas: a guia de licenciamento (taxa em aberto, se houver, mais multas obrigatórias) e o boleto da multa imposta. ${modelo.confirmados
    .filter((veiculo) => veiculo.totais.impostas > 0)
    .map((veiculo) => `${veiculo.placa}: guia ${moeda(veiculo.totais.guia)} + imposta ${moeda(veiculo.totais.impostas)}`)
    .join('; ')}.</p>

  <article class="box box-limite evitar-quebra">
    <p class="olho">Limites desta apuração</p>
    <h3>O que este relatório é — e o que ele não substitui</h3>
    <p>Data-base e emissão: ${esc(META.dataBase)}. Fontes: consultas aos sistemas do ${esc(META.fontes.join(' e da '))}. Este arquivo é documento de ciência do proprietário cadastral. Não substitui guia de recolhimento, CRLV, CRV, ATPV-e nem certidão de situação do veículo.</p>
    <p>Encargos calculados pelo órgão até o dia do pagamento podem alterar o valor do boleto oficial. O recolhimento é feito nas guias emitidas pelo DETRAN-PR, não por este PDF.</p>
    <p>IPVA 2026 dos cavalos (${esc(listaPt(ipvaQuitado))}) está quitado e não foi somado. Reboques e semirreboques (${esc(listaPt(ipvaIsentos))}) não sofrem incidência de IPVA no Paraná por não possuírem força motriz própria (Lei Estadual nº 14.260/2003). Estão regulares quanto a esse tributo: não há débito nem pendência de IPVA nessas placas.</p>
    <p>Fora da soma: ${esc(listaPt(pendentes.map((veiculo) => veiculo.placa)))}. A alienação fiduciária do BEH-5A07, em favor da Scania Banco S.A., é restrição de gravame. A transferência depende da baixa pela financeira. O contrato não entra nos ${moeda(totais.geral)}.</p>
  </article>
</body>
</html>`
}

const CSS = `
@page {
  size: A4;
  margin: 16mm 12mm 14mm 12mm;
  @top-left {
    content: "DÉBITOS DE FROTA  ·  DETRAN-PR / SEFA-PR";
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 8pt;
    font-weight: 700;
    color: #1E3A5F;
    letter-spacing: 0.03em;
  }
  @top-right {
    content: "Emissão ${META.emissao}  ·  Página " counter(page) " de " counter(pages);
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 8pt;
    color: #1E3A5F;
  }
  @bottom-left {
    content: "${META.proprietario}  ·  ${META.municipio}  ·  Emissão ${META.emissao}";
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 8pt;
    color: #64748B;
  }
  @bottom-right {
    content: "Página " counter(page) " de " counter(pages);
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 8pt;
    font-weight: 700;
    color: #1E3A5F;
  }
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #F8FAFC;
  color: #0F172A;
  font-family: "Segoe UI", Arial, sans-serif;
  font-size: 10pt;
  line-height: 1.45;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
h1, h2, h3, h4, p { margin: 0; }
h2, h3, h4 { break-after: avoid; page-break-after: avoid; }
h2.nova-pagina { break-before: page; page-break-before: always; }
p { orphans: 3; widows: 3; }
.evitar-quebra, .card, .box, .subtotal, .placa-head, .composicao article, .hero, .legenda, tr {
  break-inside: avoid;
  page-break-inside: avoid;
}
.hero {
  background: #1E3A5F;
  color: #fff;
  border-radius: 6pt;
  padding: 12pt 14pt 11pt;
}
.hero-top { display: flex; justify-content: space-between; align-items: center; gap: 8pt; }
.kicker {
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #BFDBFE;
}
.chip {
  font-size: 8pt;
  border: 1px solid rgba(255, 255, 255, 0.4);
  border-radius: 99pt;
  padding: 2pt 8pt;
  white-space: nowrap;
}
h1 {
  margin: 6pt 0 8pt;
  font-size: 13pt;
  line-height: 1.25;
  letter-spacing: 0.01em;
  font-weight: 700;
  color: #fff;
}
.proprietario { font-size: 11pt; font-weight: 600; }
.proprietario span, .fontes {
  display: block;
  margin-top: 2pt;
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #BFDBFE;
}
.fontes { font-weight: 500; letter-spacing: 0.02em; text-transform: none; color: #DBEAFE; margin-top: 6pt; }
.lede { margin: 8pt 0 8pt; color: #334155; font-size: 10pt; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8pt; }
.card {
  background: #fff;
  border: 1px solid #E2E8F0;
  border-radius: 6pt;
  padding: 8pt 10pt 9pt;
}
.card-agora { background: #FEF2F2; border-top: 4pt solid #DC2626; }
.card-depois { background: #FFFBEB; border-top: 4pt solid #D97706; }
.card-total { background: #1E3A5F; border-top: 4pt solid #93C5FD; color: #fff; }
.card-kicker {
  font-size: 7.5pt;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #475569;
}
.card-total .card-kicker, .card-total .card-sub, .card-total p { color: #DBEAFE; }
.card-sub { font-size: 8pt; color: #64748B; margin-top: 1pt; }
.card-valor {
  margin: 3pt 0 2pt;
  font-size: 16pt;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.card-agora .card-valor { color: #991B1B; }
.card-depois .card-valor { color: #92400E; }
.card-total .card-valor { color: #fff; }
.card p { font-size: 8pt; color: #475569; line-height: 1.35; }
.composicao { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6pt; margin-top: 8pt; }
.comp {
  background: #fff;
  border: 1px solid #E2E8F0;
  border-radius: 5pt;
  padding: 6pt 8pt 7pt;
}
.comp span { display: block; font-size: 7.5pt; color: #475569; line-height: 1.3; }
.comp strong {
  display: block;
  margin: 2pt 0 1pt;
  font-size: 11pt;
  font-variant-numeric: tabular-nums;
  color: #1E3A5F;
}
.comp em { display: block; font-style: normal; font-size: 7.5pt; color: #64748B; line-height: 1.3; }
.comp-agora { border-top: 3pt solid #DC2626; }
.comp-imposta { border-top: 3pt solid #DC2626; background: #FEF2F2; }
.comp-depois { border-top: 3pt solid #D97706; background: #FFFBEB; }
.comp-depois strong { color: #92400E; }
.barra-bloco { margin-top: 8pt; }
.barra { display: flex; height: 8pt; border-radius: 99pt; overflow: hidden; background: #E2E8F0; }
.barra .a { background: #DC2626; }
.barra .d { background: #D97706; }
.barra-legenda { display: flex; justify-content: space-between; gap: 8pt; margin-top: 3pt; font-size: 8pt; color: #334155; }
.dot { display: inline-block; width: 7pt; height: 7pt; border-radius: 99pt; margin-right: 3pt; vertical-align: -1pt; }
.dot-agora { background: #DC2626; }
.dot-depois { background: #D97706; }
.nota-barra { margin-top: 3pt; font-size: 8pt; color: #475569; }
h2 {
  margin: 13pt 0 6pt;
  padding-bottom: 3pt;
  border-bottom: 1.5pt solid #1E3A5F;
  color: #1E3A5F;
  font-size: 12pt;
  line-height: 1.3;
}
h2 .num {
  display: inline-block;
  width: 14pt;
  height: 14pt;
  margin-right: 5pt;
  border-radius: 99pt;
  background: #1E3A5F;
  color: #fff;
  font-size: 8pt;
  line-height: 14pt;
  text-align: center;
  vertical-align: 1pt;
}
.criterio { margin: 0 0 6pt; font-size: 9pt; color: #334155; }
.box {
  background: #fff;
  border: 1px solid #E2E8F0;
  border-left: 4pt solid #1E3A5F;
  border-radius: 6pt;
  padding: 8pt 10pt 9pt;
  margin: 0 0 8pt;
}
.box-agora { border-left-color: #DC2626; background: #FEF2F2; }
.box-depois { border-left-color: #D97706; background: #FFFBEB; }
.box-atencao { border-left-color: #64748B; background: #F8FAFC; }
.box-limite { border-left-color: #1E3A5F; margin-top: 6pt; padding: 6pt 9pt 6pt; }
.box-limite h3 { margin-bottom: 2pt; font-size: 11pt; }
.box-limite p { margin-bottom: 2pt; font-size: 8.5pt; line-height: 1.32; }
.olho {
  margin-bottom: 2pt;
  font-size: 7.5pt;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #64748B;
}
.box-agora .olho { color: #991B1B; }
.box-depois .olho { color: #92400E; }
.box h3 { margin-bottom: 4pt; font-size: 11.5pt; color: #1E3A5F; line-height: 1.3; }
.box h4 { margin: 6pt 0 2pt; font-size: 10pt; color: #0F172A; }
.box p { margin-bottom: 4pt; font-size: 9.5pt; color: #1E293B; }
.box p:last-child { margin-bottom: 0; }
.cor-agora { color: #991B1B; }
.cor-depois { color: #92400E; }
.legenda {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4pt 10pt;
  list-style: none;
  margin: 0 0 8pt;
  padding: 7pt 9pt;
  background: #fff;
  border: 1px solid #E2E8F0;
  border-radius: 5pt;
  font-size: 8pt;
  color: #475569;
}
.legenda li { break-inside: avoid; page-break-inside: avoid; }
.badge {
  display: inline-block;
  margin: 0 2pt 1pt 0;
  padding: 0 5pt;
  border-radius: 99pt;
  font-size: 7.5pt;
  font-weight: 700;
  line-height: 1.55;
  letter-spacing: 0.01em;
  white-space: nowrap;
  vertical-align: baseline;
}
.badge-agora { color: #991B1B; background: #FEF2F2; border: 1px solid #DC2626; }
.badge-depois { color: #92400E; background: #FFFBEB; border: 1px solid #D97706; }
.badge-ok { color: #166534; background: #F0FDF4; border: 1px solid #16A34A; }
.badge-longo { white-space: normal; display: inline-block; max-width: 74pt; line-height: 1.25; text-align: center; }
.badge-pendente { color: #334155; background: #F1F5F9; border: 1px solid #64748B; }
.badge-neutro { color: #475569; background: #F8FAFC; border: 1px solid #CBD5E1; }
table { width: 100%; border-collapse: separate; border-spacing: 0; background: #fff; }
thead { display: table-header-group; }
th, td { break-inside: avoid; page-break-inside: avoid; }
table.resumo { border: 1px solid #E2E8F0; border-radius: 5pt; }
table.resumo th {
  background: #1E3A5F;
  color: #fff;
  font-size: 7.5pt;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-align: left;
  padding: 5pt 5pt;
}
table.resumo td {
  padding: 5pt 5pt;
  border-bottom: 1px solid #E2E8F0;
  vertical-align: top;
  font-size: 8pt;
}
table.resumo tbody tr:nth-child(even) td { background: #F8FAFC; }
table.resumo tbody tr.linha-pendente td { background: #F1F5F9; }
table.resumo tr.linha-agora td:first-child { box-shadow: inset 3px 0 0 #DC2626; }
table.resumo tr.linha-depois td:first-child { box-shadow: inset 3px 0 0 #D97706; }
table.resumo tr.linha-pendente td:first-child { box-shadow: inset 3px 0 0 #64748B; }
table.resumo tr.linha-ok td:first-child { box-shadow: inset 3px 0 0 #16A34A; }
table.resumo tbody tr.total td {
  background: #1E3A5F;
  color: #fff;
  font-weight: 700;
  border-bottom: none;
  font-size: 8.5pt;
}
.total-nota { display: block; margin-top: 1pt; font-size: 7.5pt; font-weight: 500; color: #DBEAFE; }
caption {
  caption-side: bottom;
  padding-top: 3pt;
  text-align: left;
  font-size: 8pt;
  color: #64748B;
}
.placa { font-size: 10.5pt; font-weight: 700; color: #1E3A5F; letter-spacing: 0.02em; }
.identidade, .obs, .detalhe-celula { display: block; color: #475569; font-size: 7.5pt; line-height: 1.35; }
.situacao { margin-top: 2pt; }
.obs { margin-top: 2pt; }
.centro, th.centro { text-align: center; }
.num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.apurar { color: #64748B; font-style: italic; font-weight: 600; }
.placa-bloco { margin: 0 0 10pt; }
.placa-head {
  display: flex;
  gap: 8pt;
  align-items: center;
  background: #fff;
  border: 1px solid #E2E8F0;
  border-left: 4pt solid #1E3A5F;
  border-radius: 6pt 6pt 0 0;
  padding: 7pt 8pt;
  break-after: avoid;
  page-break-after: avoid;
}
.indice {
  flex: 0 0 auto;
  width: 18pt;
  height: 18pt;
  border-radius: 99pt;
  background: #1E3A5F;
  color: #fff;
  font-size: 8pt;
  font-weight: 700;
  line-height: 18pt;
  text-align: center;
}
.placa-id { flex: 1; }
.placa-id h3 { font-size: 12pt; color: #1E3A5F; }
.placa-id p { font-size: 8pt; color: #334155; }
.placa-valores { display: flex; flex-direction: column; gap: 1pt; text-align: right; font-size: 8pt; color: #475569; white-space: nowrap; }
.placa-valores strong { color: #1E3A5F; font-variant-numeric: tabular-nums; }
table.detalhe { border: 1px solid #E2E8F0; border-top: none; }
table.detalhe th {
  background: #1E3A5F;
  color: #fff;
  font-size: 7.5pt;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-align: left;
  padding: 4pt 4pt;
}
table.detalhe td {
  padding: 3.5pt 4pt;
  border-bottom: 1px solid #E2E8F0;
  vertical-align: top;
  font-size: 8pt;
  line-height: 1.35;
}
table.detalhe tbody tr:nth-child(even) td { background: #F8FAFC; }
table.detalhe tr.agora td:first-child { box-shadow: inset 3px 0 0 #DC2626; }
table.detalhe tr.depois td:first-child { box-shadow: inset 3px 0 0 #D97706; }
table.detalhe td.auto {
  font-family: Cambria, "Times New Roman", serif;
  font-size: 8pt;
  letter-spacing: 0.01em;
  font-variant-ligatures: none;
  white-space: nowrap;
}
.nowrap { white-space: nowrap; }
.subtotal {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8pt;
  background: #F1F5F9;
  border: 1px solid #E2E8F0;
  border-top: none;
  border-radius: 0 0 6pt 6pt;
  padding: 5pt 7pt;
  break-before: avoid;
  page-break-before: avoid;
}
.subtotal .lbl { display: block; font-size: 8pt; font-weight: 700; color: #1E3A5F; }
.subtotal .guia { display: block; font-size: 7.5pt; color: #475569; }
.subs { display: flex; gap: 9pt; font-size: 8pt; color: #334155; white-space: nowrap; }
.subs strong { color: #1E3A5F; font-variant-numeric: tabular-nums; }
.fechamento-titulo {
  margin: 12pt 0 4pt;
  color: #1E3A5F;
  font-size: 11.5pt;
  break-after: avoid;
  page-break-after: avoid;
}
table.conferencia { margin-bottom: 6pt; }
table.conferencia td.num, table.conferencia th.num { width: 18%; }
`

function acharChrome() {
  const candidatos = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ]
  const achado = candidatos.find((caminho) => fs.existsSync(caminho))
  if (!achado) throw new Error('Chrome ou Edge não encontrado para gerar o PDF.')
  return achado
}

async function gravarPdf(html) {
  const browser = await puppeteer.launch({
    executablePath: acharChrome(),
    headless: true,
    args: ['--disable-gpu', '--font-render-hinting=none'],
  })
  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'load', timeout: 60000 })
    await page.emulateMediaType('print')
    await page.evaluate(() => document.fonts.ready)
    await page.pdf({
      path: DESTINO,
      printBackground: true,
      displayHeaderFooter: false,
      preferCSSPageSize: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    })
  } finally {
    await browser.close()
  }
}

async function aplicarMetadados() {
  const pdf = await PDFDocument.load(fs.readFileSync(DESTINO))
  pdf.setTitle(`${META.titulo} — ${META.dataBase}`)
  pdf.setAuthor(`${META.fontes.join(' / ')} · ciência de ${META.proprietario}`)
  pdf.setSubject(`${META.proprietario} — ${META.municipio} — débitos confirmados em ${META.dataBase}`)
  pdf.setCreator('scripts/gerar-relatorio-debitos-veiculos.mjs')
  pdf.setKeywords(['DETRAN-PR', 'SEFA-PR', 'licenciamento', 'multas', META.proprietario])
  pdf.setCreationDate(new Date(2026, 10, 26, 12, 0, 0))
  pdf.setModificationDate(new Date(2026, 10, 26, 12, 0, 0))
  if (typeof pdf.setLanguage === 'function') pdf.setLanguage('pt-BR')
  fs.writeFileSync(DESTINO, await pdf.save())
  return pdf.getPageCount()
}

function normalizarTexto(texto) {
  return texto.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ')
}

async function conferirTextoPdf() {
  const data = new Uint8Array(fs.readFileSync(DESTINO))
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise
  let texto = ''
  for (let i = 1; i <= doc.numPages; i += 1) {
    const pagina = await doc.getPage(i)
    const conteudo = await pagina.getTextContent()
    texto += conteudo.items.map((item) => ('str' in item ? item.str : '')).join(' ')
    texto += '\n'
  }
  const normalizado = normalizarTexto(texto)
  const esperados = [
    META.titulo,
    META.proprietario,
    META.municipio,
    '6.396,84',
    '1.329,11',
    '7.725,95',
    '189,22',
    '4.590,70',
    '1.616,92',
    'art. 124',
    'Scania Banco S.A.',
    'A apurar',
    'Página 1 de',
    'DÉBITOS DE FROTA',
    'Não incide (Isento)',
    'Lei Estadual nº 14.260/2003',
    'força motriz própria',
  ]
  const autosTrocados = [
    '126200-15 3047053',
    '126200-15 4099482',
    '113200-A109320614',
    '000100-0004873891',
    '113200-A109517335',
    '000100-0006662582',
    '000100-0002986429',
    '000300-5052148073',
    '000100-0000067108',
    '113200-A109420914',
    '113200-A109420913',
    '113200-A109320728',
    '113200-A109550032',
    '116200-7001156880',
    '000100-0005851024',
  ]
  for (const veiculo of VEICULOS) {
    esperados.push(veiculo.placa, veiculo.renavam)
    for (const item of veiculo.debitos) {
      if (item.auto !== '—') esperados.push(item.auto)
      const numerico = moeda(reaisParaCentavos(item.valor)).replace('R$\u00A0', '')
      esperados.push(numerico)
    }
  }
  const faltando = [...new Set(esperados.filter((trecho) => !normalizado.includes(trecho)))]
  for (const trocado of autosTrocados) {
    if (normalizado.includes(trocado)) faltando.push(`código com dígito no lugar da letra: ${trocado}`)
  }
  if (faltando.length) {
    throw new Error(`O PDF não contém trechos obrigatórios:\n${faltando.join('\n')}`)
  }
  return doc.numPages
}

async function main() {
  const modelo = montar()
  validar(modelo)
  await gravarPdf(htmlDocumento(modelo))
  const paginas = await aplicarMetadados()
  const paginasTexto = await conferirTextoPdf()
  const tamanho = fs.statSync(DESTINO).size
  console.log(`PDF gerado: ${DESTINO}`)
  console.log(`Páginas: ${paginas} (texto conferido em ${paginasTexto})`)
  console.log(`Tamanho: ${(tamanho / 1024).toFixed(0)} KB`)
  console.log(`Pagar agora: ${moeda(modelo.totais.agora)}`)
  console.log(`Pagar depois: ${moeda(modelo.totais.depois)}`)
  console.log(`Total geral: ${moeda(modelo.totais.geral)}`)
  console.log(`Lançamentos confirmados: ${modelo.contagens.lancamentos}`)
}

main().catch((erro) => {
  console.error(erro.stack || erro.message)
  process.exitCode = 1
})
