import type { ComponentProps } from 'react'
import Editor from '@/widgets/editor'

export default function EditorPage(props: ComponentProps<typeof Editor>) {
  return <Editor {...props} />
}
