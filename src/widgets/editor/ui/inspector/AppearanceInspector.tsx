import { palette } from '@/entities/project'

type Props = {
  color: string
  onColor: (value: string) => void
  opacity?: number | undefined
  onOpacity?: ((value: number | undefined) => void) | undefined
}

export function AppearanceInspector({ color: selectedColor, onColor, opacity, onOpacity }: Props) {
  return (
    <section>
      <h3>Цвет</h3>
      <div className="colors">
        {palette.map((color) => (
          <button
            key={color}
            title={color}
            aria-label={'Цвет ' + color}
            className={color === selectedColor ? 'colored' : ''}
            style={{ background: color }}
            onClick={() => onColor(color)}
          />
        ))}
        <label title="Свой цвет">
          <input type="color" value={selectedColor} onChange={(e) => onColor(e.target.value)} />
        </label>
      </div>
      {onOpacity && (
        <div className="switch opacity-seg mt-3">
          {[
            [1, '100%'],
            [0.6, '60%'],
            [0.3, '30%'],
          ].map(([val, lbl]) => (
            <button
              key={String(val)}
              type="button"
              className={Math.abs((opacity ?? 1) - Number(val)) < 0.02 ? 'on' : ''}
              onClick={() => onOpacity(Number(val) < 0.999 ? Number(val) : undefined)}
            >
              {lbl}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
