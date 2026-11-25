import type { TipoManifestacaoDestinatario } from './tipos'

export function rotuloManifestacao(tipo: TipoManifestacaoDestinatario): string {
  if (tipo === 'ciencia') return 'Ciência da emissão'
  if (tipo === 'confirmacao') return 'Confirmação da operação'
  if (tipo === 'desconhecimento') return 'Desconhecimento da operação'
  return 'Operação não realizada'
}
