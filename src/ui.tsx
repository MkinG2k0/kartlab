import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Logo({ back }: { back?: () => void }) {
  return (
    <button className="logo flex items-center" onClick={back} title="KartLab · Проекты">
      <img src="/mark.svg" alt="" />
      Kart<span>Lab</span>
    </button>
  )
}
export function Modal({
  title,
  close,
  wide = false,
  full = false,
  children,
}: {
  title: string
  close: () => void
  wide?: boolean
  full?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [close])
  return (
    <div
      className="cover"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section
        className={'modal' + (wide ? ' wide' : '') + (full ? ' full' : '')}
        role="dialog"
        aria-modal
        aria-label={title}
      >
        <header className="flex items-center justify-between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}
export function NameForm({
  initial,
  close,
  save,
  title,
  action,
}: {
  initial: string
  close: () => void
  save: (n: string) => void
  title: string
  action: string
}) {
  return (
    <Modal title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const n = String(new FormData(e.currentTarget).get('name')).trim()
          if (n) save(n)
        }}
      >
        <input
          className="field w-full"
          aria-label="Название"
          name="name"
          required
          maxLength={70}
          autoFocus
          onFocus={(e) => e.target.select()}
          defaultValue={initial}
        />
        <div className="actions">
          <button type="button" className="btn" onClick={close}>
            Отмена
          </button>
          <button className="btn primary">{action}</button>
        </div>
      </form>
    </Modal>
  )
}
export function Help({ close, keys = false }: { close: () => void; keys?: boolean }) {
  return (
    <Modal title={keys ? 'Горячие клавиши' : 'Как работать в KartLab'} close={close}>
      {!keys && (
        <div className="guide">
          <p>
            <b>Начните с рамы.</b> Создайте пустой проект или выберите шаблон. Три стартовых проекта — учебные
            примеры. На иллюстрации показан собранный карт, в редакторе доступны трубы рамы.
          </p>
          <p>
            <b>Постройте деталь.</b> Выберите плоскость или нажмите на ось X/Y/Z на гизмо-кубе в углу. При
            рисовании из существующего узла следующая точка держит его высоту. Нажмите X, Y или Z для фиксации
            оси и введите длину с клавиатуры + Enter.
          </p>
          <p>
            <b>Перо (P) и разрыв в узле.</b> Щелчок ставит угол, потягивание — плавный изгиб. Замкнутый контур
            можно разомкнуть точно в выбранном узле («Разомкнуть в узле»), а открытый — разделить на две части.
          </p>
          <p>
            <b>Симметрия и перемещение.</b> Кнопка «Симметрия» создаёт зависимую зеркальную деталь относительно
            центра или указанной точки: перемещение, поворот, форма и профиль обновляются синхронно с двух
            сторон (отвязать связь можно в инспекторе). Для сдвига потяните 3D-стрелки или переключите их
            режим «Вдоль грани» / «Указать грань» (клавиша E при сдвиге G).
          </p>
          <p>
            <b>Привязка узлов и авто-врез.</b> Кликните по точке пересечения труб и нажмите «Привязать» — все
            совпадающие концы и узлы в этой точке свяжутся и будут перемещаться вместе (подсвечены мятным
            кольцом). Чтобы перенести деталь отдельно, нажмите «Разделить привязку». Магнитная привязка к
            узлам, серединам и осям труб работает всегда при включённой «Привязке» (S), «Все линии» (J)
            показывают оси сквозь трубы, а «Авто-врез» автоматически подрезает трубы при врезке в стенку.
          </p>
          <p>
            <b>Размеры в мм.</b> Размеры профиля указаны по внешним граням. Длина измеряется по осевой линии.
            Подрезка сохраняет длину оси. Перед изготовлением проверьте стыки, пересечения и радиусы гибки в
            CAD.
          </p>
          <p>
            <b>Поворот (R).</b> Выберите плоскость или нажмите X, Y либо Z. Второе нажатие R поворачивает
            сечение каждой выбранной трубы вдоль её оси. Задайте угол в градусах и нажмите Enter. В свойствах
            прямоугольной трубы можно задать абсолютный угол в поле «Поворот профиля».
          </p>
          <p>
            <b>Стыки.</b> Выделите трубы с Shift или выберите «Вся рама». В режиме «На ус» первыми поставьте
            две трубы, образующие угол. В режиме «Под основную» первой поставьте трубу, которую нужно
            сохранить. В Т-стыке проходная труба всегда остаётся целой. Для отмены используйте Ctrl+Z или
            «Сбросить всё».
          </p>
          <p>
            <b>Примитивы и объекты (O).</b> Кнопка «Добавить» открывает каталог с двумя разделами: «Примитивы»
            (параллелепипед, цилиндр, пончик/тор, сфера, конус, капсула, призма, пластина с настраиваемыми
            размерами) и «Объекты» (узлы карта — колёса, амортизаторы, мотор, бак и др.). Параметры, позиция,
            поворот, цвет и прозрачность редактируются в инспекторе, работают сдвиг, вращение, симметрия и
            экспорт в STEP/GLB/STL.
          </p>
          <p>
            <b>Хранение.</b> Проекты сохраняются автоматически в этом браузере по текущему адресу. До очистки
            данных выгрузите копии JSON через меню проекта. Их можно открыть кнопкой «Импорт».
          </p>
        </div>
      )}
      <div className="keys">
        {[
          ['Выбор, линия, Безье', 'V / L / B'],
          ['Перо', 'P'],
          ['Добавить примитив или объект', 'O / Shift + A'],
          ['Расстояние между точками', 'M'],
          ['Ось при рисовании', 'X / Y / Z'],
          ['Перемещение, вращение', 'G / R'],
          ['Ось после G или R', 'X / Y / Z'],
          ['Вдоль грани после G', 'E'],
          ['Поворот вдоль трубы', 'R → R'],
          ['Точный сдвиг или длина', 'Число ↵'],
          ['Подтвердить, отменить', '↵ / Esc'],
          ['Несколько деталей', 'Shift + клик'],
          ['Выделить видимые', 'Ctrl + A'],
          ['Группа, разгруппировать', 'Ctrl + G / Ctrl + Shift + G'],
          ['Копия со сдвигом', 'Shift + D'],
          ['Удалить', 'Delete'],
          ['Отмена, повтор', 'Ctrl + Z / Ctrl + Y'],
          ['Вписать выделенное / всё', 'F'],
          ['Орбита вокруг детали', 'ПКМ'],
          ['Панорама', 'СКМ'],
          ['Масштаб', 'Колесо'],
          ['Привязка', 'S'],
          ['Скрыть выбранное / показать всё', 'H / Alt + H'],
          ['Все линии', 'J'],
        ].map(([label, key]) => (
          <div key={label} className="flex justify-between gap-2">
            <span>{label}</span>
            <kbd>{key}</kbd>
          </div>
        ))}
      </div>
    </Modal>
  )
}
