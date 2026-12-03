const DB_NOME = 'farmpro-dados'
const DB_NOME_LEGADO = 'agronota-dados'
const STORE = 'itens'
const VERSAO = 1

/** Chaves grandes: XML, certificados e notas contra. */
export const CHAVES_PESADAS = new Set([
  'notas_fiscais',
  'cad_produtores',
  'chaves_importadas',
])

let dbPromise: Promise<IDBDatabase> | null = null
let dbLegadoPromise: Promise<IDBDatabase | null> | null = null

function abrirDbNome(nome: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open(nome, VERSAO)
    pedido.onupgradeneeded = () => {
      const db = pedido.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    pedido.onsuccess = () => resolve(pedido.result)
    pedido.onerror = () => reject(pedido.error || new Error('Falha ao abrir IndexedDB.'))
  })
}

function abrirDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB indisponível.'))
  }
  if (!dbPromise) {
    dbPromise = abrirDbNome(DB_NOME)
  }
  return dbPromise
}

function abrirDbLegado(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (!dbLegadoPromise) {
    dbLegadoPromise = abrirDbNome(DB_NOME_LEGADO).catch(() => null)
  }
  return dbLegadoPromise
}

async function lerDeDb(db: IDBDatabase, chaveCompleta: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).get(chaveCompleta)
    req.onsuccess = () => {
      const valor = req.result
      resolve(typeof valor === 'string' ? valor : null)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function idbLer(chaveCompleta: string): Promise<string | null> {
  try {
    const db = await abrirDb()
    const atual = await lerDeDb(db, chaveCompleta)
    if (atual != null) return atual

    // Migração: tenta chave farmpro e, se ausente, chave legada equivalente
    const legadoDb = await abrirDbLegado()
    if (!legadoDb) return null
    const chaveLegada = chaveCompleta.startsWith('farmpro:')
      ? `agronota:${chaveCompleta.slice('farmpro:'.length)}`
      : chaveCompleta
    const antigo = await lerDeDb(legadoDb, chaveLegada)
    if (antigo != null) {
      await idbGravar(chaveCompleta, antigo)
      return antigo
    }
    return null
  } catch {
    return null
  }
}

export async function idbGravar(chaveCompleta: string, valor: string | null): Promise<void> {
  try {
    const db = await abrirDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      if (valor == null) tx.objectStore(STORE).delete(chaveCompleta)
      else tx.objectStore(STORE).put(valor, chaveCompleta)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // Mantém o fluxo even se o IDB falhar; o cache em memória cobre a sessão.
  }
}

export async function idbRemover(chaveCompleta: string): Promise<void> {
  return idbGravar(chaveCompleta, null)
}

export function chaveLogicaDe(chaveCompleta: string): string {
  const partes = chaveCompleta.split(':')
  return partes.length >= 3 ? partes.slice(2).join(':') : chaveCompleta
}
