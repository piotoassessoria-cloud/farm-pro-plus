import { criarBackupCompleto, jaExisteBackupHoje, listarBackups } from '@/lib/backup/motor'

let verificando: Promise<{ disparou: boolean; nome?: string }> | null = null

/**
 * Se ainda não houver backup com a data de hoje, gera um snapshot.
 * Seguro chamar em paralelo — serializa e no-op se já existir.
 */
export async function garantirBackupDiario(): Promise<{ disparou: boolean; nome?: string; erro?: string }> {
  if (verificando) return verificando

  verificando = (async () => {
    try {
      const lista = await listarBackups()
      if (jaExisteBackupHoje(lista)) {
        return { disparou: false }
      }
      const resultado = await criarBackupCompleto()
      return { disparou: true, nome: resultado.nome }
    } catch (erro) {
      const msg = erro instanceof Error ? erro.message : String(erro)
      console.warn('[backup] falha no backup diário automático:', msg)
      return { disparou: false, erro: msg }
    } finally {
      verificando = null
    }
  })()

  return verificando
}
