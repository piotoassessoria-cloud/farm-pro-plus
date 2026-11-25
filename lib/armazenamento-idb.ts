const DB_NOME = 'agronota-dados'
const STORE = 'itens'
const VERSAO = 1

/** Chaves grandes: XML, certificados e notas contra. */
export const CHAVES_PESADAS = new Set([
  'notas_fiscais',
  'cad_produtores',
  'chaves_importadas',
])

let dbPromise: Promise<IDBDatabase> | null = null

function abrirDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB indisponível.'))
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const pedido = indexedDB.open(DB_NOME, VERSAO)
      pedido.onupgradeneeded = () => {
        const db = pedido.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      }
      pedido.onsuccess = () => resolve(pedido.result)
      pedido.onerror = () => reject(pedido.error || new Error('Falha ao abrir IndexedDB.'))
    })
  }
  return dbPromise
}

export async function idbLer(chaveCompleta: string): Promise<string | null> {
  try {
    const db = await abrirDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(chaveCompleta)
      req.onsuccess = () => {
        const valor = req.result
        resolve(typeof valor === 'string' ? valor : null)
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    return null
  }
}

export async function idbGravar(chaveCompleta: string, valor: string): Promise<void> {
  try {
    const db = await abrirDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(valor, chaveCompleta)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // Mantém o fluxo even se o IDB falhar; o cache em memória cobre a sessão.
  }
}

export async function idbRemover(chaveCompleta: string): Promise<void> {
  try {
    const db = await abrirDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(chaveCompleta)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore
  }
}

export function chaveLogicaDe(chaveCompleta: string): string {
  const partes = chaveCompleta.split(':')
  return partes.length >= 3 ? partes.slice(2).join(':') : chaveCompleta
}
