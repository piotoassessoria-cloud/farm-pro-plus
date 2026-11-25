import { prisma } from '@/lib/db'

export const TIPOS_MAQUINA_AGRICOLA = [
  { value: 'TRATOR', label: 'Trator' },
  { value: 'COLHEITADEIRA', label: 'Colheitadeira' },
  { value: 'PULVERIZADOR', label: 'Pulverizador' },
  { value: 'PLANTADEIRA', label: 'Plantadeira' },
  { value: 'UTILITARIO_RURAL', label: 'Utilitário rural' },
  { value: 'IMPLEMENTO', label: 'Implemento' },
  { value: 'OUTRO', label: 'Outro' },
] as const

export type MaquinaAgricolaDto = {
  id: string
  nome: string
  tipo: string
  marca: string
  modelo: string
  ano: number | null
  horimetroAtual: number
  revisaoCadaHoras: number | null
  horimetroUltimaRevisao: number | null
  ativo: boolean
  contaId: string
}

function idNovo() {
  return crypto.randomUUID()
}

export async function listarMaquinas(contaId: string, soAtivas = false): Promise<MaquinaAgricolaDto[]> {
  const itens = await prisma.maquinaAgricola.findMany({
    where: { contaId, ...(soAtivas ? { ativo: true } : {}) },
    orderBy: [{ ativo: 'desc' }, { nome: 'asc' }],
  })
  return itens.map((m) => ({
    id: m.id,
    nome: m.nome,
    tipo: m.tipo,
    marca: m.marca,
    modelo: m.modelo,
    ano: m.ano,
    horimetroAtual: m.horimetroAtual,
    revisaoCadaHoras: m.revisaoCadaHoras,
    horimetroUltimaRevisao: m.horimetroUltimaRevisao,
    ativo: m.ativo,
    contaId: m.contaId,
  }))
}

export async function upsertMaquina(dado: {
  id?: string
  contaId: string
  nome: string
  tipo: string
  marca?: string
  modelo?: string
  ano?: number | null
  horimetroAtual?: number
  revisaoCadaHoras?: number | null
  horimetroUltimaRevisao?: number | null
  ativo?: boolean
}): Promise<MaquinaAgricolaDto> {
  const nome = String(dado.nome || '').trim()
  if (!nome) throw new Error('Informe o nome da máquina.')
  const tipo = String(dado.tipo || 'OUTRO').toUpperCase()
  const id = dado.id || idNovo()
  const data = {
    nome,
    tipo,
    marca: String(dado.marca || '').trim(),
    modelo: String(dado.modelo || '').trim(),
    ano: dado.ano == null || Number.isNaN(Number(dado.ano)) ? null : Number(dado.ano),
    horimetroAtual: Number(dado.horimetroAtual) || 0,
    revisaoCadaHoras:
      dado.revisaoCadaHoras == null || Number.isNaN(Number(dado.revisaoCadaHoras))
        ? null
        : Number(dado.revisaoCadaHoras),
    horimetroUltimaRevisao:
      dado.horimetroUltimaRevisao == null || Number.isNaN(Number(dado.horimetroUltimaRevisao))
        ? null
        : Number(dado.horimetroUltimaRevisao),
    ativo: dado.ativo !== false,
    contaId: dado.contaId || 'default',
  }
  const item = await prisma.maquinaAgricola.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  })
  return {
    id: item.id,
    nome: item.nome,
    tipo: item.tipo,
    marca: item.marca,
    modelo: item.modelo,
    ano: item.ano,
    horimetroAtual: item.horimetroAtual,
    revisaoCadaHoras: item.revisaoCadaHoras,
    horimetroUltimaRevisao: item.horimetroUltimaRevisao,
    ativo: item.ativo,
    contaId: item.contaId,
  }
}

export async function excluirMaquina(id: string, contaId: string) {
  const item = await prisma.maquinaAgricola.findFirst({ where: { id, contaId } })
  if (!item) throw new Error('Máquina não encontrada.')
  await prisma.maquinaAgricola.delete({ where: { id } })
}

export function rotuloTipoMaquina(tipo: string) {
  return TIPOS_MAQUINA_AGRICOLA.find((t) => t.value === tipo)?.label ?? tipo
}
