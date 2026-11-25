import { statusPorDias, type InfoCertificadoA1 } from '@/lib/nfe/certificado'
import type { ProdutorCadastro } from '@/components/nota-fiscal/types'

export type StatusCertConta = {
  produtores: Array<{
    id: string
    nome: string
    documento: string
    status: 'ok' | 'a-vencer' | 'vencido' | 'ausente'
    validadeFim: string | null
    diasRestantes: number | null
    titular: string | null
    docDiverge: boolean
  }>
  pior: 'ok' | 'a-vencer' | 'vencido' | 'ausente'
  mensagem: string | null
}

function diasDeProdutor(p: ProdutorCadastro): number | null {
  if (typeof p.diasVencimento === 'number' && Number.isFinite(p.diasVencimento)) {
    return p.diasVencimento
  }
  if (p.certificadoValidadeIso) {
    const fim = new Date(p.certificadoValidadeIso)
    if (!Number.isNaN(fim.getTime())) {
      const hoje = new Date()
      const a = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
      const b = Date.UTC(fim.getFullYear(), fim.getMonth(), fim.getDate())
      return Math.floor((b - a) / 86_400_000)
    }
  }
  return null
}

export function statusCertDeProdutor(p: ProdutorCadastro): StatusCertConta['produtores'][number]['status'] {
  if (!p.certificadoPfx?.trim()) return 'ausente'
  if (p.certificado === 'vencido') return 'vencido'
  if (p.certificado === 'a-vencer') return 'a-vencer'
  const dias = diasDeProdutor(p)
  if (dias == null) {
    if (p.certificado === 'cadastrado') return 'ok'
    return 'ausente'
  }
  const s = statusPorDias(dias)
  if (s === 'vencido') return 'vencido'
  if (s === 'a-vencer') return 'a-vencer'
  return 'ok'
}

export function avaliarCertificadosConta(produtores: ProdutorCadastro[]): StatusCertConta {
  const ativos = produtores.filter((p) => p.ativo !== false)
  const lista = ativos.map((p) => {
    const status = statusCertDeProdutor(p)
    return {
      id: p.id,
      nome: p.nome,
      documento: p.documento,
      status,
      validadeFim: p.vencimento || null,
      diasRestantes: diasDeProdutor(p),
      titular: p.certificadoTitular || null,
      docDiverge: Boolean(p.certificadoDocDiverge),
    }
  })

  const temVencido = lista.some((p) => p.status === 'vencido')
  const temAusente = lista.some((p) => p.status === 'ausente')
  const temAVencer = lista.some((p) => p.status === 'a-vencer')
  const pior: StatusCertConta['pior'] = temVencido
    ? 'vencido'
    : temAusente
      ? 'ausente'
      : temAVencer
        ? 'a-vencer'
        : 'ok'

  let mensagem: string | null = null
  if (temVencido) {
    const nomes = lista.filter((p) => p.status === 'vencido').map((p) => p.nome)
    mensagem = `Certificado A1 vencido: ${nomes.join(', ')}. Atualize o .pfx para emitir NF-e ou consultar a SEFAZ.`
  } else if (temAusente && lista.length > 0) {
    const nomes = lista.filter((p) => p.status === 'ausente').map((p) => p.nome)
    mensagem = `Sem certificado A1: ${nomes.join(', ')}. Cadastre o .pfx em Produtores / Certificados.`
  } else if (temAVencer) {
    const itens = lista
      .filter((p) => p.status === 'a-vencer')
      .map((p) => `${p.nome} (${p.diasRestantes ?? '?'} dias)`)
    mensagem = `Certificado A1 a vencer: ${itens.join(', ')}.`
  }

  return { produtores: lista, pior, mensagem }
}

export function infoParaPersistencia(info: InfoCertificadoA1, documentoProdutor: string) {
  return {
    certificado: info.status as 'cadastrado' | 'a-vencer' | 'vencido',
    certificadoTitular: info.titular,
    certificadoDocumento: info.documento,
    certificadoValidadeIso: info.validadeFimIso,
    certificadoDocDiverge: !info.confereDocumento && Boolean(documentoProdutor.replace(/\D/g, '')),
    vencimento: info.validadeFim,
    diasVencimento: info.diasRestantes,
  }
}
