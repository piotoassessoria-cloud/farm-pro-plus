/** Extrai textos XML de arquivos .xml e .zip no navegador. */

export async function lerXmlsDeArquivos(files: FileList | File[]): Promise<{
  xmls: string[]
  nomes: string[]
  avisos: string[]
}> {
  const xmls: string[] = []
  const nomes: string[] = []
  const avisos: string[] = []
  const lista = Array.from(files)

  for (const file of lista) {
    const nome = file.name || 'arquivo'
    const lower = nome.toLowerCase()
    if (lower.endsWith('.xml')) {
      xmls.push(await file.text())
      nomes.push(nome)
      continue
    }
    if (lower.endsWith('.zip')) {
      try {
        const extraidos = await extrairXmlsDoZip(await file.arrayBuffer())
        if (extraidos.length === 0) {
          avisos.push(`${nome}: nenhum XML encontrado no ZIP.`)
        } else {
          for (const item of extraidos) {
            xmls.push(item.conteudo)
            nomes.push(`${nome}/${item.nome}`)
          }
        }
      } catch (error) {
        avisos.push(
          `${nome}: ${error instanceof Error ? error.message : 'não foi possível ler o ZIP.'}`,
        )
      }
      continue
    }
    avisos.push(`${nome}: formato não suportado (use .xml ou .zip).`)
  }

  return { xmls, nomes, avisos }
}

async function extrairXmlsDoZip(buffer: ArrayBuffer): Promise<Array<{ nome: string; conteudo: string }>> {
  // Preferência: fflate se instalado; senão falha com mensagem clara.
  try {
    const fflate = await import('fflate')
    const unzipped = fflate.unzipSync(new Uint8Array(buffer))
    const saida: Array<{ nome: string; conteudo: string }> = []
    const decoder = new TextDecoder('utf-8')
    for (const [nome, bytes] of Object.entries(unzipped)) {
      if (!nome.toLowerCase().endsWith('.xml')) continue
      if (nome.includes('__MACOSX')) continue
      saida.push({ nome, conteudo: decoder.decode(bytes) })
    }
    return saida
  } catch {
    throw new Error('Suporte a ZIP indisponível. Envie os XMLs soltos ou instale a dependência fflate.')
  }
}
