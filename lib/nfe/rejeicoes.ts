/** Mensagens amigáveis para rejeições frequentes da SEFAZ (cStat). */

export type RejeicaoAmigavel = {
  codigo: string
  titulo: string
  mensagem: string
  acao?: string
}

const MAPA: Record<string, Omit<RejeicaoAmigavel, 'codigo'>> = {
  '204': {
    titulo: 'Duplicidade de NF-e/MDF-e',
    mensagem: 'Já existe um documento com esta chave/número na SEFAZ (pode ser emissão antiga).',
    acao: 'Não use a chave/protocolo da rejeição. Avance o último número em Numeração e retransmita com numeração nova.',
  },
  '205': {
    titulo: 'NF-e está denegada',
    mensagem: 'A SEFAZ denegou o uso desta NF-e.',
    acao: 'Revise o cadastro do emitente/destinatário e emita uma nova nota.',
  },
  '213': {
    titulo: 'CNPJ/CPF do emitente divergente',
    mensagem: 'O documento do emitente no XML não confere com o certificado ou com o cadastro na SEFAZ.',
    acao: 'Confira o certificado A1 e os dados do produtor.',
  },
  '225': {
    titulo: 'Falha no Schema XML',
    mensagem: 'O XML da NF-e não passou na validação do leiaute da SEFAZ.',
    acao: 'Revise totais, impostos, NCM/CST/CFOP e campos obrigatórios; depois retransmita.',
  },
  '539': {
    titulo: 'Duplicidade de NF-e',
    mensagem: 'Já foi autorizada uma NF-e com o mesmo número e série para este emitente.',
    acao: 'Use o próximo número disponível ou consulte a nota já autorizada.',
  },
  '563': {
    titulo: 'Já existe pedido de inutilização',
    mensagem: 'Esta numeração foi inutilizada ou está em processo de inutilização.',
    acao: 'Avance a numeração e emita novamente.',
  },
  '610': {
    titulo: 'Total da NF diverge',
    mensagem: 'O valor total da NF-e não confere com o somatório dos itens e demais valores.',
    acao: 'Recalcule produtos, desconto, frete e impostos antes de retransmitir.',
  },
  '629': {
    titulo: 'Valor do produto diverge',
    mensagem: 'O valor do item (vProd) não confere com quantidade × valor unitário (qCom × vUnCom).',
    acao: 'Retransmita: o XML agora arredonda quantidade, unitário e total juntos. Se persistir, ajuste quantidade ou valor do item.',
  },
  '778': {
    titulo: 'Rejeição de informação de pagamento',
    mensagem: 'Os dados de pagamento da NF-e estão inconsistentes.',
    acao: 'Revise a forma e o valor de pagamento informados.',
  },
}

export function rejeicaoAmigavel(cStat?: string, xMotivo?: string): RejeicaoAmigavel | null {
  const codigo = String(cStat || '').replace(/\D/g, '')
  if (!codigo) return null
  const base = MAPA[codigo]
  if (!base) return null
  const motivo = xMotivo || ''
  if (codigo === '225' && /infCpl/i.test(motivo)) {
    return {
      codigo,
      titulo: base.titulo,
      mensagem:
        'A informação complementar (infCpl) estava vazia ou com caracteres inválidos para o leiaute da NF-e.' +
        (motivo ? ` (SEFAZ: ${motivo})` : ''),
      acao: 'Ajuste as observações da nota e retransmita. Se não houver texto, o campo deixa de ir no XML.',
    }
  }
  return { codigo, ...base, mensagem: base.mensagem + (motivo ? ` (SEFAZ: ${motivo})` : '') }
}

export function mensagemRejeicaoSefaz(numero: string | number, cStat?: string, xMotivo?: string): string {
  const amigavel = rejeicaoAmigavel(cStat, xMotivo)
  if (!amigavel) {
    const codigo = cStat ? `${cStat} ` : ''
    return `SEFAZ não autorizou a nota ${numero}: ${codigo}${xMotivo || 'sem motivo informado'}`
  }
  const acao = amigavel.acao ? ` ${amigavel.acao}` : ''
  return `Nota ${numero} rejeitada (${amigavel.codigo} — ${amigavel.titulo}). ${amigavel.mensagem}${acao}`
}

export function ehRejeicaoTransmissao(cStat?: string, autorizado?: boolean): boolean {
  if (autorizado) return false
  const codigo = String(cStat || '').replace(/\D/g, '')
  if (!codigo) return true
  // Códigos de autorização/denegação especiais
  if (codigo === '100' || codigo === '150') return false
  return true
}
