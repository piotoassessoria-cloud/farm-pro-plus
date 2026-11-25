/**
 * Hook de inicialização do Next.js — dispara backup diário se ainda não houver
 * snapshot da data atual (não bloqueia o boot se falhar).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'edge') return

  // Adia para não atrasar o Ready do Next.
  setTimeout(() => {
    void import('@/lib/backup/garantir-diario')
      .then(({ garantirBackupDiario }) => garantirBackupDiario())
      .catch((erro) => {
        console.warn(
          '[backup] instrumentation:',
          erro instanceof Error ? erro.message : erro,
        )
      })
  }, 8_000)
}
