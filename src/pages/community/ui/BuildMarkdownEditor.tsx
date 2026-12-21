import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Bold, Code, Columns2, Eye, Heading2, Italic, Link, List, ListOrdered, Pencil, Table2 } from 'lucide-react'
import { formatSelection, LIMIT, linkAddress, type Command } from '../model/markdownCommands'
import { BuildMarkdown } from './BuildMarkdown'
import './markdown-editor.css'

const commands = [
  ['heading', 'Заголовок', Heading2], ['bold', 'Жирный (Ctrl+B)', Bold],
  ['italic', 'Курсив (Ctrl+I)', Italic], ['bullets', 'Список', List],
  ['steps', 'Нумерованные шаги', ListOrdered], ['code', 'Код или артикул', Code],
  ['link', 'Вставить ссылку (Ctrl+K)', Link], ['table', 'Таблица деталей', Table2],
] as const
const modes = [['write', 'Редактор', Pencil], ['preview', 'Предпросмотр', Eye], ['split', 'Рядом', Columns2]] as const

export function BuildMarkdownEditor({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const id = useId()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<'write' | 'preview' | 'split'>('write')
  const [link, setLink] = useState<{ from: number; to: number; label: string; url: string }>()
  const [notice, setNotice] = useState('')
  function apply(command: Command) {
    const editor = ref.current
    if (!editor) return
    const from = link?.from ?? editor.selectionStart
    const to = link?.to ?? editor.selectionEnd
    let address: string | null = null
    if (command === 'link') {
      if (!link) {
        setNotice('')
        setLink({ from, to, label: value.slice(from, to) || '', url: '' })
        return
      }
      address = linkAddress(link.url)
      if (!address || !link.label.trim()) { setNotice('Введите текст ссылки и адрес http:// или https://.'); return }
    }
    const edit = formatSelection(value, from, to, command, link && address ? { label: link.label.trim(), url: address } : undefined)
    if (value.length - (edit.to - edit.from) + edit.insert.length > LIMIT) {
      setNotice('Вставка превысит лимит в 16 000 символов. Сократите текст.')
      return
    }
    setNotice('')
    setLink(undefined)
    editor.focus()
    editor.setSelectionRange(edit.from, edit.to)
    // Keep formatting operations in the text control's native undo history when supported.
    if (!document.execCommand?.('insertText', false, edit.insert)) {
      editor.setRangeText(edit.insert, edit.from, edit.to)
    }
    onChange(editor.value)
    editor.setSelectionRange(edit.selectAt, edit.selectEnd)
  }
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return
    const cmd = { KeyB: 'bold', KeyI: 'italic', KeyK: 'link' }[event.code] as Command | undefined
    if (cmd) { event.preventDefault(); apply(cmd) }
  }
  function cancelLink() { setLink(undefined); setNotice(''); ref.current?.focus() }
  return <section className="md-studio" aria-label="Редактор инструкции">
    <div className="md-studio-bar">
      <label htmlFor={id}>Описание в Markdown</label>
      <div className="md-modes" role="group" aria-label="Режим редактора">
        {modes.map(([key, title, Icon]) => <button type="button" key={key} aria-pressed={mode === key}
          onClick={() => { setMode(key); setLink(undefined); setNotice('') }}><Icon size={15} />{title}</button>)}
      </div>
    </div>
    {mode !== 'preview' && <div className="md-tools" role="group" aria-label="Форматирование">
      {commands.map(([cmd, title, Icon]) => <button type="button" key={cmd} title={title} aria-label={title} disabled={!!link}
        onMouseDown={e => e.preventDefault()} onClick={() => apply(cmd)}><Icon aria-hidden="true" />
        {(cmd === 'table' || cmd === 'link') && <span>{cmd === 'table' ? 'Таблица' : 'Ссылка'}</span>}</button>)}
    </div>}
    {link && <div className="md-link" role="group" aria-label="Новая ссылка" onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); cancelLink() }
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); apply('link') }
    }}>
      <label>Текст ссылки<input maxLength={500} autoFocus value={link.label} onChange={e => setLink({ ...link, label: e.target.value })} /></label>
      <label>Адрес ссылки<input type="url" inputMode="url" placeholder="https://…" value={link.url} onChange={e => setLink({ ...link, url: e.target.value })} /></label>
      <button type="button" className="btn" onClick={() => apply('link')}>Вставить</button>
      <button type="button" className="btn" onClick={cancelLink}>Отмена</button>
    </div>}
    {notice && <p className="community-error" role="status">{notice}</p>}
    <div className={'md-panes md-' + mode}>
      {mode !== 'preview' && <textarea ref={ref} id={id} rows={13} maxLength={LIMIT}
        readOnly={!!link} placeholder="Расскажите, какие детали нужны и как повторить сборку…"
        onKeyDown={onKey} value={value} onChange={e => { setNotice(''); onChange(e.target.value) }} />}
      {mode !== 'write' && <div className="md-preview" role="region" aria-label="Предпросмотр описания">
        {value.trim() ? <BuildMarkdown value={value} /> : <p className="community-muted">Здесь появится инструкция.</p>}
      </div>}
    </div>
    <div className="md-footer"><span>Markdown · заголовки, ссылки, таблицы</span><span>{value.length.toLocaleString('ru')} / 16 000</span></div>
  </section>
}
