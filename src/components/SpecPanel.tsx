import { specRows } from '../domain/spec';
import type { LayoutResult } from '../domain/types';
import { fmt, fmtM2, fmtPct } from '../utils/format';

interface Props {
  result: LayoutResult;
}

export default function SpecPanel({ result }: Props) {
  const rows = specRows(result);
  const { field, border, areas, params } = result;
  const total = Math.max(1, areas.carpet);

  return (
    <div className="stack">
      <div className="facts">
        <div>
          <span>Поле</span>
          <b>
            {params.shape === 'L'
              ? 'L-образный'
              : field.clipped
                ? field.mode === 'straight'
                  ? `${field.cols} × ${field.rows} с подрезкой`
                  : 'диагональ, подрезка'
                : field.mode === 'straight'
                  ? `${field.cols} × ${field.rows}`
                  : 'диагональ 45°'}
          </b>
          <em>
            {params.shape === 'L'
              ? `вырез ${params.notch.width.toFixed(0)}×${params.notch.height.toFixed(0)} см · подрезка`
              : `${field.fieldWidth.toFixed(1)} × ${field.fieldHeight.toFixed(1)} см`}
          </em>
        </div>
        <div>
          <span>Октагон</span>
          <b>
            {params.octagon} × {params.octagon} см
          </b>
          <em>
            сторона {field.octagonSide.toFixed(1)} см · срез {field.cut.toFixed(1)} см
          </em>
        </div>
        <div>
          <span>Пятачок / шаг</span>
          <b>{params.pyatachok.toFixed(1)} см</b>
          <em>шаг сетки {field.pitch.toFixed(2)} см</em>
        </div>
        <div>
          <span>Бордюр</span>
          <b>
            {border.enabled
              ? `${border.actualX.toFixed(1)} / ${border.actualY.toFixed(1)} см`
              : 'выключен'}
          </b>
          <em>
            {border.enabled
              ? `режим ${params.borderMode === 'fixed' ? 'фикс.' : 'авто'} · полоса ${border.bandWidthX.toFixed(1)} / ${border.bandWidthY.toFixed(1)} см · ромб ${border.diamondSideX.toFixed(1)} / ${border.diamondSideY.toFixed(1)} см`
              : '—'}
          </em>
        </div>
        <div>
          <span>Карандаш</span>
          <b>{border.enabled ? `${(border.pencilLinearCm / 100).toFixed(1)} м` : '—'}</b>
          <em>{border.enabled ? `${border.pencilPieces} шт по 20 см` : '—'}</em>
        </div>
        <div>
          <span>Зазор / припуск</span>
          <b>
            {(params.gap * 10).toFixed(1)} / {(params.allowance * 10).toFixed(1)} мм
          </b>
          <em>запас {fmtPct(params.waste)}</em>
        </div>
      </div>

      <section>
        <h3 className="block-title">Площади</h3>
        <table className="table">
          <tbody>
            <tr>
              <td>Габарит ковра</td>
              <td className="num">{fmtM2(areas.carpet)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i style={{ width: '100%' }} />
                </span>
              </td>
            </tr>
            <tr>
              <td>Поле</td>
              <td className="num">{fmtM2(areas.field)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i style={{ width: `${(areas.field / total) * 100}%` }} />
                </span>
              </td>
            </tr>
            <tr>
              <td>Бордюр (карандаш + детали)</td>
              <td className="num">{fmtM2(areas.border)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i style={{ width: `${(areas.border / total) * 100}%` }} />
                </span>
              </td>
            </tr>
            <tr className="is-strong">
              <td>Чистая площадь деталей</td>
              <td className="num">{fmtM2(areas.pieces)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i style={{ width: `${(areas.pieces / total) * 100}%` }} />
                </span>
              </td>
            </tr>
            <tr>
              <td>Припуск на контур</td>
              <td className="num">{fmtM2(areas.allowance)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i
                    style={{
                      width: `${Math.min(100, (areas.allowance / total) * 100)}%`,
                    }}
                  />
                </span>
              </td>
            </tr>
            <tr className="is-strong">
              <td>Материал с припуском</td>
              <td className="num">{fmtM2(areas.material)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i
                    style={{
                      width: `${Math.min(100, (areas.material / total) * 100)}%`,
                    }}
                  />
                </span>
              </td>
            </tr>
            <tr>
              <td>Швы и зазоры</td>
              <td className="num">{fmtM2(areas.seams)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i style={{ width: `${(areas.seams / total) * 100}%` }} />
                </span>
              </td>
            </tr>
            <tr className="is-accent">
              <td>Закупка с запасом {fmtPct(params.waste)}</td>
              <td className="num">{fmtM2(areas.withWaste)}</td>
              <td className="bar-cell">
                <span className="bar">
                  <i
                    style={{
                      width: `${Math.min(100, (areas.withWaste / total) * 100)}%`,
                    }}
                  />
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h3 className="block-title">Спецификация деталей</h3>
        <table className="table table-spec">
          <thead>
            <tr>
              <th>Деталь</th>
              <th>Размер</th>
              <th className="num">Кол-во</th>
              <th>Ед.</th>
              <th className="num">Площадь</th>
              <th>Примечание</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.size}</td>
                <td className="num">
                  {fmt(row.qty, 0)}
                  {row.cutQty > 0 ? (
                    <span className="cut-note"> · подрезных {row.cutQty}</span>
                  ) : null}
                </td>
                <td>{row.unit}</td>
                <td className="num">{fmtM2(row.areaCm2)}</td>
                <td className="muted">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note-line">
          Зазор входит в геометрию; припуск — только в материал и спецификацию. L-образный
          контур и фиксированный бордюр подрезают краевые детали поля; при диагонали они тоже
          подрезаются. Подрезные входят в количество, но режутся из целых плиток.
        </p>
      </section>
    </div>
  );
}
