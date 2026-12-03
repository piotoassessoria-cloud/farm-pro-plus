import { CHAVES_PESADAS, idbLer } from '@/lib/armazenamento-idb'
import { chaveUsuario, gravarItem, hidratarArmazenamento, lerItem, lerSessao } from '@/lib/sessao'
import { baixarBlob, montarZipStore } from '@/lib/zip-store'

const CHAVES_BACKUP = [
  'notas_fiscais',
  'cad_produtores',
  'cad_propriedades',
  'cad_clientes',
  'cad_produtos',
  'cad_proprietarios_veiculo',
  'numeracao_fiscal',
  'numeracao_inutilizada',
  'ambiente_emissao',
  'contigencia_emissao',
  'funrural',
  'contador',
  'emails_notas',
  'dfe_nsu',
  'chaves_importadas',
  'conta_empresa',
  'integracao_dominio',
] as const

export type BackupFarmPro = {
  versao: 1
  app: 'farmpro' | 'agronota'
  userId: string
  em: string
  itens: Record<string, string>
}

/** @deprecated Alias legado de BackupFarmPro (pacotes antigos). */
export type BackupAgroNota = BackupFarmPro

export async function montarBackup(): Promise<BackupFarmPro> {
  await hidratarArmazenamento()
  const sessao = lerSessao()
  const itens: Record<string, string> = {}
  for (const chave of CHAVES_BACKUP) {
    let valor = lerItem(chave)
    if (valor == null && CHAVES_PESADAS.has(chave)) {
      valor = await idbLer(chaveUsuario(chave))
    }
    if (valor != null) itens[chave] = valor
  }
  return {
    versao: 1,
    app: 'farmpro',
    userId: sessao?.id || 'sem-sessao',
    em: new Date().toISOString(),
    itens,
  }
}

export async function exportarBackupZip(): Promise<{ ok: true; chaves: number } | { ok: false; erro: string }> {
  try {
    const backup = await montarBackup()
    const qtd = Object.keys(backup.itens).length
    if (qtd === 0) return { ok: false, erro: 'Não há dados desta conta para exportar.' }
    const data = new Date()
    const carimbo = `${data.getFullYear()}${String(data.getMonth() + 1).padStart(2, '0')}${String(data.getDate()).padStart(2, '0')}`
    baixarBlob(
      montarZipStore([{ nome: 'farmpro-backup.json', conteudo: JSON.stringify(backup) }]),
      `farmpro-backup-${carimbo}.zip`,
    )
    return { ok: true, chaves: qtd }
  } catch (error) {
    return { ok: false, erro: error instanceof Error ? error.message : 'Falha ao montar o backup.' }
  }
}

export async function importarBackup(arquivo: File): Promise<{ ok: true; chaves: number } | { ok: false; erro: string }> {
  try {
    const texto = await lerConteudoBackup(arquivo)
    const bruto = JSON.parse(texto) as BackupFarmPro
    const appOk = bruto?.app === 'farmpro' || bruto?.app === 'agronota'
    if (bruto?.versao !== 1 || !appOk || !bruto.itens || typeof bruto.itens !== 'object') {
      return { ok: false, erro: 'O arquivo não é um backup válido do Farm Pro+.' }
    }
    let gravadas = 0
    for (const [chave, valor] of Object.entries(bruto.itens)) {
      if (!CHAVES_BACKUP.includes(chave as (typeof CHAVES_BACKUP)[number])) continue
      if (typeof valor !== 'string') continue
      gravarItem(chave, valor)
      gravadas += 1
    }
    if (gravadas === 0) return { ok: false, erro: 'O backup não trouxe nenhuma chave reconhecida.' }
    await hidratarArmazenamento()
    return { ok: true, chaves: gravadas }
  } catch (error) {
    return { ok: false, erro: error instanceof Error ? error.message : 'Não foi possível ler o backup.' }
  }
}

async function lerConteudoBackup(arquivo: File): Promise<string> {
  const nome = arquivo.name.toLowerCase()
  if (nome.endsWith('.json')) return arquivo.text()
  if (nome.endsWith('.zip')) {
    const buffer = new Uint8Array(await arquivo.arrayBuffer())
    const json = extrairJsonDoZip(buffer)
    if (!json) throw new Error('O ZIP não contém farmpro-backup.json (nem o manifesto legado).')
    return json
  }
  const texto = await arquivo.text()
  if (texto.trim().startsWith('{')) return texto
  throw new Error('Use um arquivo .json ou .zip de backup do Farm Pro+.')
}

/** Extrator mínimo Store (sem deflate) para o nosso ZIP de backup. */
function extrairJsonDoZip(bytes: Uint8Array): string | null {
  const encoder = new TextDecoder()
  let offset = 0
  while (offset + 30 < bytes.length) {
    if (bytes[offset] !== 0x50 || bytes[offset + 1] !== 0x4b || bytes[offset + 2] !== 0x03 || bytes[offset + 3] !== 0x04) break
    const metodo = bytes[offset + 8]! | (bytes[offset + 9]! << 8)
    const compSize = u32(bytes, offset + 18)
    const nomeLen = bytes[offset + 26]! | (bytes[offset + 27]! << 8)
    const extraLen = bytes[offset + 28]! | (bytes[offset + 29]! << 8)
    const nome = encoder.decode(bytes.subarray(offset + 30, offset + 30 + nomeLen))
    const inicio = offset + 30 + nomeLen + extraLen
    const dados = bytes.subarray(inicio, inicio + compSize)
    if (
      nome.endsWith('farmpro-backup.json') ||
      nome === 'farmpro-backup.json' ||
      nome.endsWith('agronota-backup.json') ||
      nome === 'agronota-backup.json'
    ) {
      if (metodo !== 0) throw new Error('Este ZIP usa compressão; exporte de novo pelo Farm Pro+.')
      return encoder.decode(dados)
    }
    offset = inicio + compSize
  }
  return null
}

function u32(bytes: Uint8Array, i: number) {
  return (bytes[i]! | (bytes[i + 1]! << 8) | (bytes[i + 2]! << 16) | (bytes[i + 3]! << 24)) >>> 0
}
