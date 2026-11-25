import type { MotoristaDto, VeiculoDto } from '@/lib/transportes'
import type { VeiculoCadastro } from '@/components/nota-fiscal/veiculo-dialog'

export type MdfeExtras = {
  papel?: 'tracao' | 'reboque'
  uf?: string
  taraKg?: number
  capKg?: number
  tpRod?: string
  tpCar?: string
  proprietarioNome?: string
  proprietarioDocumento?: string
  proprietarioRntrc?: string
  proprietarioTpProp?: string
  proprietarioUf?: string
  proprietarioIe?: string
}

export type VeiculoComMdfe = VeiculoDto & { mdfeJson?: string | null }

export function lerMdfeExtras(mdfeJson?: string | null): MdfeExtras {
  if (!mdfeJson) return {}
  try {
    return JSON.parse(mdfeJson) as MdfeExtras
  } catch {
    return {}
  }
}

export function patchMdfeJson(mdfeJson: string | null | undefined, patch: MdfeExtras): string {
  return JSON.stringify({ ...lerMdfeExtras(mdfeJson), ...patch })
}

export function veiculoApiParaMdfe(v: VeiculoComMdfe): VeiculoCadastro {
  const extra = lerMdfeExtras(v.mdfeJson)
  const papel =
    extra.papel ||
    (v.tipo === 'CARRETA' ? 'reboque' : 'tracao')
  return {
    id: v.id,
    tipo: papel,
    placa: v.placa,
    uf: extra.uf || 'PA',
    taraKg: Number(extra.taraKg) || 0,
    capKg:
      extra.capKg != null
        ? Number(extra.capKg)
        : v.capacidadeCarga
          ? Number(v.capacidadeCarga)
          : undefined,
    tpRod: extra.tpRod || (papel === 'reboque' ? '00' : '03'),
    tpCar: extra.tpCar || '00',
    proprietarioNome: extra.proprietarioNome || '',
    proprietarioDocumento: extra.proprietarioDocumento || '',
    proprietarioRntrc: extra.proprietarioRntrc || '',
    proprietarioTpProp: extra.proprietarioTpProp || '2',
    proprietarioUf: extra.proprietarioUf || extra.uf || 'PA',
    proprietarioIe: extra.proprietarioIe || '',
  }
}

export function veiculoMdfeParaApi(item: VeiculoCadastro) {
  const extras: MdfeExtras = {
    papel: item.tipo,
    uf: item.uf,
    taraKg: item.taraKg,
    capKg: item.capKg,
    tpRod: item.tpRod,
    tpCar: item.tpCar,
    proprietarioNome: item.proprietarioNome,
    proprietarioDocumento: item.proprietarioDocumento,
    proprietarioRntrc: item.proprietarioRntrc,
    proprietarioTpProp: item.proprietarioTpProp,
    proprietarioUf: item.proprietarioUf,
    proprietarioIe: item.proprietarioIe,
  }
  return {
    id: item.id,
    placa: item.placa,
    modelo: item.tipo === 'reboque' ? 'Reboque MDF-e' : 'Tração MDF-e',
    marca: 'Frota',
    tipo: item.tipo === 'reboque' ? 'CARRETA' : 'CAMINHAO',
    capacidadeCarga: item.capKg ?? 0,
    ativo: true,
    mdfeJson: JSON.stringify(extras),
  }
}

export function motoristaApiParaMdfe(m: MotoristaDto) {
  return { id: m.id, nome: m.nome, cpf: m.cpf }
}
