export type OpcaoIe = {
  ie: string
  digitos: string
  origem: 'produtor' | 'propriedade'
  rotulo: string
}

export function digitosIe(valor: string): string {
  return valor.replace(/\D/g, '')
}

export function rotuloPropriedadeIe(item: { nome?: string; inscricaoEstadual?: string }): string {
  const ie = (item.inscricaoEstadual || '').trim()
  const nome = (item.nome || '').trim()
  if (ie && nome) return `IE ${ie} · ${nome}`
  if (ie) return `IE ${ie}`
  return nome || 'Propriedade sem IE'
}

export function inscricoesDoProdutor(produtor?: { inscricaoEstadual?: string; inscricoesEstaduais?: string[] }): string[] {
  return unicas([produtor?.inscricaoEstadual || '', ...(produtor?.inscricoesEstaduais || [])])
}

export function opcoesIeNota(
  produtor?: { nome?: string; inscricaoEstadual?: string; inscricoesEstaduais?: string[] },
  propriedade?: { nome?: string; inscricaoEstadual?: string },
): OpcaoIe[] {
  const opcoes: OpcaoIe[] = inscricoesDoProdutor(produtor).map((ie) => ({
    ie,
    digitos: digitosIe(ie),
    origem: 'produtor',
    rotulo: `IE ${ie} — ${produtor?.nome || 'produtor'}`,
  }))
  const iePropriedade = propriedade?.inscricaoEstadual?.trim() || ''
  const digitos = digitosIe(iePropriedade)
  if (digitos && !opcoes.some((item) => item.digitos === digitos)) {
    opcoes.push({
      ie: iePropriedade,
      digitos,
      origem: 'propriedade',
      rotulo: `IE ${iePropriedade} — ${propriedade?.nome || 'propriedade'}`,
    })
  }
  return opcoes
}

export function ieDaNota(
  nota: { ieEmitente?: string },
  produtor?: { inscricaoEstadual?: string },
  propriedade?: { inscricaoEstadual?: string },
): string {
  const gravada = nota.ieEmitente?.trim()
  if (gravada) return gravada
  return propriedade?.inscricaoEstadual?.trim() || produtor?.inscricaoEstadual?.trim() || ''
}

function unicas(lista: string[]): string[] {
  const vistas = new Set<string>()
  const saida: string[] = []
  for (const item of lista) {
    const texto = item.trim()
    const digitos = digitosIe(texto)
    if (digitos.length < 2 || vistas.has(digitos)) continue
    vistas.add(digitos)
    saida.push(texto)
  }
  return saida
}
