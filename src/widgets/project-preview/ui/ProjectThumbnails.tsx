import { useEffect, useRef, useState } from 'react'
import { Blocks, Box } from 'lucide-react'
import type { CustomObjectDef, Project } from '@/entities/project'
import { evaluateCustomObject } from '@/entities/project/catalog'
import { preview } from '../lib/renderPreview'

export function Thumbnail({ p }: { p: Project }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const objs = p.objects ?? []
  useEffect(() => {
    const c = ref.current
    if (!c || (!p.parts.length && !objs.length)) return
    const io = new IntersectionObserver((events) => {
      if (events[0].isIntersecting) {
        try {
          preview(c, p.parts, objs)
        } catch {
          setFailed(true)
        }
        io.disconnect()
      }
    })
    io.observe(c)
    return () => io.disconnect()
  }, [p.parts, objs])
  return (
    <div className="thumbnail">
      {(p.parts.some((x) => !x.hidden) || objs.some((o) => !o.hidden)) && !failed ? (
        <canvas ref={ref} width={920} height={465} />
      ) : (
        <Box size={38} strokeWidth={1} />
      )}
    </div>
  )
}
export function CustomThumbnail({ def }: { def: CustomObjectDef }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const hasVisible = def.items.some((x) => !x.hidden) || def.parts.some((x) => !x.hidden)
  useEffect(() => {
    const c = ref.current
    if (!c || !hasVisible) return
    const io = new IntersectionObserver((events) => {
      if (events[0].isIntersecting) {
        try {
          const ev = evaluateCustomObject(def, undefined, def.defaultColor)
          preview(c, ev.parts, ev.items)
        } catch {
          setFailed(true)
        }
        io.disconnect()
      }
    })
    io.observe(c)
    return () => io.disconnect()
  }, [def, hasVisible])
  return (
    <div className="thumbnail">
      {hasVisible && !failed ? <canvas ref={ref} width={920} height={465} /> : <Blocks size={38} strokeWidth={1} />}
    </div>
  )
}
