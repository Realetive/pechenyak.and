import { estimateRows } from '../domain/spec';
import type { LayoutResult, Prices } from '../domain/types';
import { fmt, fmtMoney } from '../utils/format';

interface Props {
  result: LayoutResult;
  onChangePrice: (key: keyof Prices, value: number) => void;
}

const PRICE_KEY: Record<string, keyof Prices> = {
  octagon: 'octagon',
  pyatachok: 'pyatachok',
  borderDiamond: 'borderDiamond',
  borderTriangle: 'borderTriangle',
  pencil: 'pencilPerM',
  laying: 'layingPerM2',
};

export default function EstimatePanel({ result, onChangePrice }: Props) {
  const rows = estimateRows(result);
  const total = rows.reduce((acc, row) => acc + (Number.isFinite(row.sum) ? row.sum : 0), 0);
  const materials = rows
    .filter((row) => row.id !== 'laying')
    .reduce((acc, row) => acc + row.sum, 0);
  const work = rows
    .filter((row) => row.id === 'laying')
    .reduce((acc, row) => acc + row.sum, 0);

  return (
    <div className="stack">
      <div className="estimate-head">
        <div>
          <h3 className="block-title">Смета</h3>
          <p className="note-line">
            Введите свои цены — суммы пересчитаются сразу. Ноль скрывает стоимость позиции.
          </p>
        </div>
        <div className="total-card">
          <span>Итого</span>
          <b>{fmtMoney(total, result.params.currency)}</b>
          <em>
            материалы {fmtMoney(materials, result.params.currency)} · укладка{' '}
            {fmtMoney(work, result.params.currency)}
          </em>
        </div>
      </div>

      <table className="table table-estimate">
        <thead>
          <tr>
            <th>Позиция</th>
            <th className="num">Кол-во</th>
            <th>Ед.</th>
            <th className="num">Цена, {result.params.currency}</th>
            <th className="num">Сумма</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = PRICE_KEY[row.id];
            const price = result.params.prices[key];
            return (
              <tr key={row.id}>
                <td>
                  {row.name}
                  {row.note ? <span className="cut-note"> · {row.note}</span> : null}
                </td>
                <td className="num">{fmt(row.qty, 2)}</td>
                <td>{row.unit}</td>
                <td className="num">
                  <input
                    className="price-input"
                    type="number"
                    min={0}
                    step={1}
                    value={price}
                    aria-label={`Цена: ${row.name}`}
                    onChange={(event) => onChangePrice(key, Number(event.target.value))}
                  />
                </td>
                <td className="num">{fmtMoney(row.sum, result.params.currency)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>Итого</td>
            <td className="num">{fmtMoney(total, result.params.currency)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="estimate-note">
        <b>Что входит:</b> количество деталей — из спецификации; карандаш — погонные метры; укладка —
        площадь ковра. Стоимость материалов и работ можно считать отдельно. Цены не зашиты в
        приложение — это ваши данные.
      </div>
    </div>
  );
}
