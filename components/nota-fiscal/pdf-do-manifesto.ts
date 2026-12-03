/** Impressão DAMDFE → único layout em `lib/damdfe-pdf.ts` (pdf-lib, blocos Sem bordas). */
import { mensagemErroResposta } from '@/lib/api-cliente'
import { gerarDamdfePdf } from '@/lib/damdfe-pdf'
import { ieDaNota } from '@/lib/ie-emitente'
import { motoristaApiParaMdfe, veiculoApiParaMdfe } from '@/lib/mdfe-frota'
import type { MotoristaDto, VeiculoDto } from '@/lib/transportes'
import { lerNotasEmitidas } from './transmitir'
import {
  loadCadastro,
  type NotaFiscalEmitida,
  type ProdutorCadastro,
  type PropriedadeCadastro,
  CAD_PRODUTORES_KEY,
  CAD_PROPRIEDADES_KEY,
  produtoresIniciais,
  propriedadesIniciais,
} from './types'
import type { VeiculoCadastro } from './veiculo-dialog'

export async function pdfDoManifesto(nota: NotaFiscalEmitida): Promise<File> {
  const manifesto = nota.manifesto
  if (!manifesto?.chave) throw new Error('Essa nota não tem manifesto para imprimir.')
  const notas = lerNotasEmitidas()
  const ids = manifesto.rascunho?.notaIds?.length ? manifesto.rascunho.notaIds : [nota.id]
  const carga = ids
    .map((id) => notas.find((item) => item.id === id))
    .filter((item): item is NotaFiscalEmitida => Boolean(item))

  const [resV, resM] = await Promise.all([
    fetch('/api/transportes/veiculos', { cache: 'no-store' }),
    fetch('/api/transportes/motoristas', { cache: 'no-store' }),
  ])
  if (!resV.ok) {
    throw new Error(await mensagemErroResposta(resV, 'Não foi possível carregar os veículos.'))
  }
  if (!resM.ok) {
    throw new Error(await mensagemErroResposta(resM, 'Não foi possível carregar os motoristas.'))
  }
  const jsonV = (await resV.json()) as { veiculos?: Array<VeiculoDto & { mdfeJson?: string | null }> }
  const jsonM = (await resM.json()) as { motoristas?: MotoristaDto[] }
  const veiculos = (jsonV.veiculos || []).map(veiculoApiParaMdfe)
  const motoristas = (jsonM.motoristas || []).map(motoristaApiParaMdfe)

  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const propriedades = loadCadastro<PropriedadeCadastro>(CAD_PROPRIEDADES_KEY, propriedadesIniciais)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  const propriedade = propriedades.find((item) => item.id === nota.propriedadeId)
  const tracao = veiculos.find((item) => item.id === manifesto.rascunho?.veiculoId)
  const reboques = (
    manifesto.rascunho?.reboqueIds ||
    (manifesto.rascunho?.reboqueId ? [manifesto.rascunho.reboqueId] : [])
  )
    .map((id) => veiculos.find((item) => item.id === id))
    .filter((item): item is VeiculoCadastro => Boolean(item))
  const motorista = motoristas.find((item) => item.id === manifesto.rascunho?.motoristaId)

  const ufOrigem = ufDe(manifesto.rascunho?.cidadeOrigem) || produtor?.uf || ''
  const ufDestino = ufDe(manifesto.rascunho?.cidadeDestino) || ufOrigem
  const percursoUfs = manifesto.rascunho?.ufsPercurso?.length
    ? manifesto.rascunho.ufsPercurso.join(' - ')
    : [ufOrigem, ufDestino].filter(Boolean).join(' - ')

  const rntrcTracao = (tracao?.proprietarioRntrc || '').replace(/\D/g, '') || '00000000'
  const listaVeiculos = [
    ...(tracao ? [{ placa: tracao.placa, rntrc: rntrcTracao }] : []),
    ...reboques.map((item) => ({
      placa: item.placa,
      rntrc: (item.proprietarioRntrc || '').replace(/\D/g, '') || rntrcTracao || '00000000',
    })),
  ]

  const municipioProp = propriedade?.municipioUf?.split(/[|/]/)[0]?.trim() || ''
  const ufProp = ufDe(propriedade?.municipioUf || '') || produtor?.uf || ''

  const bytes = await gerarDamdfePdf({
    numero: manifesto.numero,
    serie: manifesto.serie,
    chave: manifesto.chave,
    status: manifesto.status,
    protocolo: manifesto.protocolo,
    dhEmissao: formatarData(manifesto.dhAutorizacao),
    dhAutorizacao: formatarData(manifesto.dhAutorizacao),
    protocoloEvento: manifesto.protocoloEvento,
    dhEvento: formatarData(manifesto.dhEvento),
    emitente: produtor?.nome || '',
    documento: produtor?.documento || '',
    inscricaoEstadual: ieDaNota(nota, produtor, propriedade),
    logradouro: produtor?.endereco || '',
    numeroEndereco: produtor?.numero || 'SN',
    bairro: produtor?.bairro || '',
    municipio: produtor?.municipio || municipioProp || '',
    uf: produtor?.uf || ufProp || '',
    cep: produtor?.cep || '',
    origem: manifesto.rascunho?.cidadeOrigem || '',
    destino: manifesto.rascunho?.cidadeDestino || '',
    ufCarregamento: ufOrigem,
    ufDescarregamento: ufDestino,
    percurso: percursoUfs,
    placa: tracao?.placa || '',
    ufPlaca: tracao?.uf || '',
    rntrc: rntrcTracao,
    veiculos: listaVeiculos,
    reboques: reboques.map((item) => item.placa),
    condutor: motorista?.nome || '',
    cpfCondutor: motorista?.cpf || '',
    pesoKg: manifesto.rascunho?.peso || '',
    valorCarga: carga.reduce((soma, item) => soma + item.total, 0),
    seguradora: manifesto.rascunho?.seguradora || '',
    apolice: manifesto.rascunho?.apolice || '',
    notas: carga.map((item) => ({
      numero: item.numeroNota,
      serie: item.serie,
      chave: item.chaveAcesso,
      valor: item.total,
    })),
    qCte: manifesto.rascunho?.chavesCte?.length || manifesto.rascunho?.cteIds?.length || 0,
    homologacao: manifesto.ambiente !== 'producao',
  })
  return new File([new Uint8Array(bytes)], `DAMDFE-${manifesto.chave}.pdf`, { type: 'application/pdf' })
}

function formatarData(valor?: string) {
  if (!valor) return ''
  try {
    return new Date(valor).toLocaleString('pt-BR')
  } catch {
    return valor
  }
}

function ufDe(valor?: string) {
  if (!valor) return ''
  const parts = valor.split(/[|/]/).map((p) => p.trim().toUpperCase())
  const uf = parts.find((p) => /^[A-Z]{2}$/.test(p))
  if (uf) return uf
  const m = valor.toUpperCase().match(/\b([A-Z]{2})\b/)
  return m?.[1] || ''
}
