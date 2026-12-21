export const LIMIT = 16_000
export type Command = 'bold' | 'italic' | 'heading' | 'bullets' | 'steps' | 'code' | 'table' | 'link'
export type TextChange = { from: number; to: number; insert: string; selectAt: number; selectEnd: number }

export function formatSelection(text: string, from: number, to: number, cmd: Command, link?: { label: string; url: string }): TextChange {
  const selected = text.slice(from, to)
  function change(insert: string, at: number, end = at): TextChange {
    return { from, to, insert, selectAt: from + at, selectEnd: from + end }
  }
  if (cmd === 'link' && link) {
    const label = link.label.replace(/[\\[\]]/g, '\\$&')
    const insert = '[' + label + '](' + link.url.replace(/[()]/g, c => c === '(' ? '%28' : '%29') + ')'
    return change(insert, insert.length)
  }
  if (cmd === 'table') {
    // A block belongs between lines, not inside the currently selected text.
    from = to
    const before = !from || text.slice(0, from).endsWith('\n\n') ? '' : text[from - 1] === '\n' ? '\n' : '\n\n'
    const table = '| Деталь | Количество | Артикул | Где купить |\n| --- | ---: | --- | --- |\n| Название детали | 1 | — | — |'
    const insert = before + table + '\n\n'
    const at = insert.indexOf('Название детали')
    return change(insert, at, at + 'Название детали'.length)
  }
  if (cmd === 'heading' || cmd === 'bullets' || cmd === 'steps') {
    from = text.slice(0, from).lastIndexOf('\n') + 1
    if (selected.endsWith('\n')) to--
    const nextBreak = text.indexOf('\n', to)
    to = nextBreak === -1 ? text.length : nextBreak
    const fallback = cmd === 'heading' ? 'Название раздела' : 'Пункт'
    const lines = (text.slice(from, to) || fallback).split('\n')
    const prefix = (i: number) => cmd === 'heading' ? '## ' : cmd === 'bullets' ? '- ' : (i + 1) + '. '
    const insert = lines.map((line, i) => prefix(i) + line.replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+)/, '')).join('\n')
    return change(insert, prefix(0).length, insert.length)
  }
  const mark = cmd === 'bold' ? '**' : cmd === 'code' ? '`' : '*'
  const value = selected || (cmd === 'code' ? 'артикул' : 'текст')
  return change(mark + value + mark, mark.length, mark.length + value.length)
}

export function linkAddress(raw: string): string | null {
  try {
    const url = new URL(raw.trim())
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : null
  } catch { return null }
}
