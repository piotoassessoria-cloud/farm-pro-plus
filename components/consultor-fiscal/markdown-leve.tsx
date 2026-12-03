'use client'

/** Markdown mínimo (negrito, código, listas, tabelas simples) sem dependência extra. */
export function MarkdownLeve({ texto }: { texto: string }) {
  const blocos = dividirBlocos(texto)
  return (
    <div className="space-y-2 text-sm leading-relaxed text-[#2b2f2d]">
      {blocos.map((bloco, i) => {
        if (bloco.tipo === 'code') {
          return (
            <pre
              key={i}
              className="overflow-x-auto rounded-lg bg-[#f4f5f4] px-3 py-2 font-mono text-xs text-[#1d201f]"
            >
              {bloco.conteudo}
            </pre>
          )
        }
        if (bloco.tipo === 'table') {
          return <TabelaMd key={i} linhas={bloco.linhas} />
        }
        if (bloco.tipo === 'ul') {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {bloco.itens.map((item, j) => (
                <li key={j}>{inlineMd(item)}</li>
              ))}
            </ul>
          )
        }
        if (bloco.tipo === 'ol') {
          return (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {bloco.itens.map((item, j) => (
                <li key={j}>{inlineMd(item)}</li>
              ))}
            </ol>
          )
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {inlineMd(bloco.conteudo)}
          </p>
        )
      })}
    </div>
  )
}

function inlineMd(texto: string) {
  const partes: Array<string | { tipo: 'code' | 'bold'; valor: string }> = []
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g
  let ultimo = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index))
    const raw = m[0]
    if (raw.startsWith('`')) partes.push({ tipo: 'code', valor: raw.slice(1, -1) })
    else partes.push({ tipo: 'bold', valor: raw.slice(2, -2) })
    ultimo = m.index + raw.length
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo))
  return partes.map((p, i) => {
    if (typeof p === 'string') return <span key={i}>{p}</span>
    if (p.tipo === 'code') {
      return (
        <code key={i} className="rounded bg-[#eef1ef] px-1 py-0.5 font-mono text-[12px]">
          {p.valor}
        </code>
      )
    }
    return (
      <strong key={i} className="font-semibold text-[#1d201f]">
        {p.valor}
      </strong>
    )
  })
}

type Bloco =
  | { tipo: 'p'; conteudo: string }
  | { tipo: 'code'; conteudo: string }
  | { tipo: 'ul'; itens: string[] }
  | { tipo: 'ol'; itens: string[] }
  | { tipo: 'table'; linhas: string[][] }

function dividirBlocos(texto: string): Bloco[] {
  const linhas = String(texto || '').replace(/\r\n/g, '\n').split('\n')
  const saida: Bloco[] = []
  let i = 0
  while (i < linhas.length) {
    const linha = linhas[i]
    if (linha.startsWith('```')) {
      const buf: string[] = []
      i += 1
      while (i < linhas.length && !linhas[i].startsWith('```')) {
        buf.push(linhas[i])
        i += 1
      }
      i += 1
      saida.push({ tipo: 'code', conteudo: buf.join('\n') })
      continue
    }
    if (/^\|/.test(linha) && i + 1 < linhas.length && /^\|?\s*-+/.test(linhas[i + 1])) {
      const rows: string[][] = []
      while (i < linhas.length && /^\|/.test(linhas[i])) {
        if (!/^\|?\s*-+/.test(linhas[i])) {
          rows.push(
            linhas[i]
              .split('|')
              .slice(1, -1)
              .map((c) => c.trim()),
          )
        }
        i += 1
      }
      saida.push({ tipo: 'table', linhas: rows })
      continue
    }
    if (/^\s*[-*]\s+/.test(linha)) {
      const itens: string[] = []
      while (i < linhas.length && /^\s*[-*]\s+/.test(linhas[i])) {
        itens.push(linhas[i].replace(/^\s*[-*]\s+/, ''))
        i += 1
      }
      saida.push({ tipo: 'ul', itens })
      continue
    }
    if (/^\s*\d+\.\s+/.test(linha)) {
      const itens: string[] = []
      while (i < linhas.length && /^\s*\d+\.\s+/.test(linhas[i])) {
        itens.push(linhas[i].replace(/^\s*\d+\.\s+/, ''))
        i += 1
      }
      saida.push({ tipo: 'ol', itens })
      continue
    }
    if (!linha.trim()) {
      i += 1
      continue
    }
    const buf = [linha]
    i += 1
    while (
      i < linhas.length &&
      linhas[i].trim() &&
      !linhas[i].startsWith('```') &&
      !/^\s*[-*]\s+/.test(linhas[i]) &&
      !/^\s*\d+\.\s+/.test(linhas[i]) &&
      !/^\|/.test(linhas[i])
    ) {
      buf.push(linhas[i])
      i += 1
    }
    saida.push({ tipo: 'p', conteudo: buf.join('\n') })
  }
  return saida
}

function TabelaMd({ linhas }: { linhas: string[][] }) {
  if (linhas.length === 0) return null
  const [cab, ...corpo] = linhas
  return (
    <div className="overflow-x-auto rounded-lg border border-[#e7ebe9]">
      <table className="min-w-full text-left text-xs">
        <thead className="bg-[#eaf7ef] text-[#1a8f40]">
          <tr>
            {cab.map((c, i) => (
              <th key={i} className="px-2 py-1.5 font-bold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {corpo.map((row, ri) => (
            <tr key={ri} className="border-t border-[#e7ebe9]">
              {row.map((c, ci) => (
                <td key={ci} className="px-2 py-1.5">
                  {inlineMd(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
