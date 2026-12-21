import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

function webUrl(url: string) {
  try {
    const parsed = new URL(url)
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password ? parsed.href : ''
  } catch {
    return ''
  }
}

export function BuildMarkdown({ value }: { value: string }) {
  return (
    <div className="build-markdown">
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        urlTransform={webUrl}
        components={{
          a: ({ href, children }) => href
            ? <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc">{children}</a>
            : <span>{children}</span>,
          // Do not fetch author-controlled image URLs on behalf of readers.
          img: ({ src, alt }) => src
            ? <a href={src} target="_blank" rel="noopener noreferrer nofollow ugc">{alt || 'Открыть изображение'}</a>
            : <span>{alt}</span>,
        }}
      >{value}</ReactMarkdown>
    </div>
  )
}
