import { fmt } from '@/entities/project'
import type { ProjectReport } from '@/features/manufacturing'

type Props = { report: ProjectReport; onWasteChange: (pct: number) => void }

export function ProfileStockSection({ report, onWasteChange }: Props) {
  const { profiles, stock6m, wastePct } = report
  return (
    <section className="report-section">
      <div className="report-section-head">
        <h2 id="report-profiles-heading">Расход по профилям</h2>
        <label className="report-waste">
          Запас на рез
          <select className="field" value={wastePct} onChange={(e) => onWasteChange(Number(e.target.value))}>
            <option value={0}>0%</option>
            <option value={5}>+5%</option>
            <option value={10}>+10%</option>
            <option value={15}>+15%</option>
            <option value={20}>+20%</option>
          </select>
        </label>
      </div>
      {profiles.length ? (
        <>
          <p className="mb-2 text-sm">
            Приближённая раскладка: {stock6m.kerfMm} мм на пропил между заготовками, без торцевой подрезки.
            Минимум не гарантирован. Запас считается по суммарному метражу, включая остатки.
          </p>
          {stock6m.overlengthQty > 0 && (
            <p className="warning mb-2 text-sm print:text-black" role="status">
              Заготовок длиннее 6 м: {stock6m.overlengthQty} шт. Для них нужны хлысты другой длины;
              в расчёт хлыстов 6 м они не включены.
            </p>
          )}
          <div className="report-table-wrap" tabIndex={0} role="region" aria-labelledby="report-profiles-heading">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Профиль</th>
                  <th>Деталей</th>
                  <th>Частей</th>
                  <th>Чисто, м</th>
                  <th>С запасом, м</th>
                  <th>По раскладке, хлыстов 6 м</th>
                  <th>С запасом, хлыстов 6 м</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((profile, index) => (
                  <tr key={index}>
                    <td><strong>{profile.profile}</strong></td>
                    <td>{profile.parts}</td>
                    <td>{profile.pieces}</td>
                    <td>{fmt(profile.netMm / 1000, 1)}</td>
                    <td>{fmt(profile.withWasteMm / 1000, 1)}</td>
                    <td>{profile.stock6m.packedBars}</td>
                    <td>{profile.bars6m}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="report-empty">В проекте нет видимых деталей.</p>
      )}
    </section>
  )
}
