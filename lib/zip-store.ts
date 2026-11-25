/** ZIP sem compressão (método Store) — suficiente para XML. */

const CRC_TAB = (() => {
  const tab = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    tab[i] = c >>> 0
  }
  return tab
})()

function crc32(dados: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < dados.length; i++) c = CRC_TAB[(c ^ dados[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function u16(valor: number): Uint8Array {
  const out = new Uint8Array(2)
  out[0] = valor & 0xff
  out[1] = (valor >>> 8) & 0xff
  return out
}

function u32(valor: number): Uint8Array {
  const out = new Uint8Array(4)
  out[0] = valor & 0xff
  out[1] = (valor >>> 8) & 0xff
  out[2] = (valor >>> 16) & 0xff
  out[3] = (valor >>> 24) & 0xff
  return out
}

function juntar(partes: Uint8Array[]): Uint8Array {
  const total = partes.reduce((acc, item) => acc + item.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const parte of partes) {
    out.set(parte, offset)
    offset += parte.length
  }
  return out
}

export type ArquivoZip = { nome: string; conteudo: string | Uint8Array }

/** Bytes do ZIP (Store) — usável no servidor e no browser. */
export function montarZipStoreBytes(arquivos: ArquivoZip[]): Uint8Array {
  const encoder = new TextEncoder()
  const locais: Uint8Array[] = []
  const centrais: Uint8Array[] = []
  let offset = 0

  for (const arquivo of arquivos) {
    const nome = encoder.encode(arquivo.nome.replace(/\\/g, '/'))
    const dados =
      typeof arquivo.conteudo === 'string' ? encoder.encode(arquivo.conteudo) : arquivo.conteudo
    const crc = crc32(dados)
    const local = juntar([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(dados.length),
      u32(dados.length),
      u16(nome.length),
      u16(0),
      nome,
      dados,
    ])
    const central = juntar([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(dados.length),
      u32(dados.length),
      u16(nome.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nome,
    ])
    locais.push(local)
    centrais.push(central)
    offset += local.length
  }

  const corpoLocal = juntar(locais)
  const diretorio = juntar(centrais)
  const fim = juntar([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(arquivos.length),
    u16(arquivos.length),
    u32(diretorio.length),
    u32(corpoLocal.length),
    u16(0),
  ])

  const bytes = juntar([corpoLocal, diretorio, fim])
  const copia = new Uint8Array(bytes.length)
  copia.set(bytes)
  return copia
}

export function montarZipStore(arquivos: ArquivoZip[]): Blob {
  const copia = montarZipStoreBytes(arquivos)
  const ab = new ArrayBuffer(copia.byteLength)
  new Uint8Array(ab).set(copia)
  return new Blob([ab], { type: 'application/zip' })
}

export function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = nome
  anchor.click()
  URL.revokeObjectURL(url)
}
