import { Blocks, Group, Ungroup } from 'lucide-react'

type Props = {
  onCreateGroup: () => void
  ungroup?: () => void
  saveAsTemplate?: { disabled: boolean; run: () => void }
}

export function InspectorGroupActions({ onCreateGroup, ungroup, saveAsTemplate }: Props) {
  return (
    <section>
      <button className="btn wide" onClick={onCreateGroup}>
        <Group />В новую группу
      </button>
      {ungroup && (
        <button className="btn wide" onClick={ungroup}>
          <Ungroup />
          Убрать из группы
        </button>
      )}
      {saveAsTemplate && (
        <button className="btn wide" disabled={saveAsTemplate.disabled} onClick={saveAsTemplate.run}>
          <Blocks size={16} />
          Сохранить как свой объект
        </button>
      )}
    </section>
  )
}
