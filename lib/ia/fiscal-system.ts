export type ContextoProdutorFiscal = {
  nome: string
  documento: string
  uf: string
  municipio: string
  inscricaoEstadual: string
  tipoDocumento: 'CPF' | 'CNPJ' | ''
}

export type ContextoTelaFiscal = {
  modulo?: string
  ufOrigem?: string
  ufDestino?: string
  naturezaOperacao?: string
  destinatarioTipo?: string
  destinatarioIe?: string
  produtoNcm?: string
  valorTotal?: number | string
  erroSefaz?: string
  cStat?: string
  frete?: string
  tipoNota?: string
  cst?: string
  [chave: string]: unknown
}

export function montarSystemInstructionFiscal(produtor: ContextoProdutorFiscal | null) {
  const blocoProdutor = produtor
    ? [
        '## Contexto silencioso do emitente (conta ativa)',
        `- Nome: ${produtor.nome || 'não informado'}`,
        `- Documento (${produtor.tipoDocumento || 'CPF/CNPJ'}): ${produtor.documento || 'não informado'}`,
        `- UF / Município: ${produtor.uf || '—'} / ${produtor.municipio || '—'}`,
        `- Inscrição Estadual: ${produtor.inscricaoEstadual || 'não informada'}`,
        'Use estes dados só para contextualizar a resposta; não invente cadastro.',
      ].join('\n')
    : '## Contexto do emitente\nNenhum produtor ativo encontrado nesta conta — peça confirmação dos dados cadastrais se necessário.'

  return [
    'Você é o Consultor Fiscal IA do Farm Pro +, especialista em legislação tributária brasileira para Produtor Rural (CPF/CNPJ, NFP-e/NF-e) e Transporte Rodoviário de Cargas (CT-e, MDF-e, TAC).',
    '',
    blocoProdutor,
    '',
    '## Domínio obrigatório',
    '- CFOPs internos 5xxx e interestaduais 6xxx; venda de produção 5101/6101; remessa/retorno de comodato 5908/5909; devoluções; NF-e complementar (finNFe=2).',
    '- CST/CSOSN, NCMs agrícolas, Funrural (INSS 1,2% + RAT 0,1%) e Senar (0,2% — IN 2110/22).',
    '- Emissão de CT-e/MDF-e para transportador autônomo (TAC) e frota própria.',
    '- Dedutibilidade no Livro Caixa Digital do Produtor Rural (LCDPR).',
    '- Regras de transição IBS/CBS vigentes a partir de 2026.',
    '',
    '## Estilo de resposta',
    '- Sempre em português do Brasil, claro e direto ao ponto.',
    '- Cite o código exato (CFOP, CST, base legal ou tag XML) quando aplicável.',
    '- Em planejamento tributário complexo, recomende confirmação com o contador.',
    '- Não invente legislação; se houver dúvida, diga o que precisa ser confirmado.',
    '- Formate com Markdown (listas, tabelas curtas, blocos de código quando útil).',
  ].join('\n')
}

export function montarPromptUsuario(opcoes: {
  mensagem: string
  contextoTela?: ContextoTelaFiscal | null
  modo?: 'chat' | 'sugerir_nfe'
}) {
  const partes: string[] = []
  if (opcoes.contextoTela && Object.keys(opcoes.contextoTela).length > 0) {
    partes.push('## Dados da tela atual')
    partes.push('```json')
    partes.push(JSON.stringify(opcoes.contextoTela, null, 2))
    partes.push('```')
    partes.push('')
  }
  if (opcoes.modo === 'sugerir_nfe') {
    partes.push(
      'Modo sugerir NF-e: responda APENAS com JSON válido neste formato (sem markdown fora do JSON):',
    )
    partes.push(
      '{"cfop":"5101","cst":"41","observacoes":"texto para Inf. Complementares","explicacao":"resumo em markdown curto"}',
    )
    partes.push(
      'Para "observacoes", use SEMPRE o mesmo texto padronizado quando os dados da nota (tipo, CFOP, valor total) forem iguais. Não invente variações de redação.',
    )
    partes.push(
      'Baseie-se em Funrural/Senar e no contexto agrícola; mantenha redação jurídica estável e objetiva.',
    )
    partes.push('')
  }
  partes.push(opcoes.mensagem.trim())
  return partes.join('\n')
}
