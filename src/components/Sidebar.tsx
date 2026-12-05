import { OCTAGON_PYATACHOK, PYATACHOK_OPTIONS } from '../domain/catalog';
import { SQRT2 } from '../domain/geometry';
import type { OctagonSize, Params, Palette } from '../domain/types';

interface Props {
  params: Params;
  onChange: (patch: Partial<Params>) => void;
  onChangePalette: (key: keyof Palette, value: string) => void;
  onReset: () => void;
}

function NumberField(props: {
  label: string;
  value: number;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { label, value, unit, min, max, step, hint, disabled, onChange } = props;
  return (
    <label className={`field${disabled ? ' is-disabled' : ''}`}>
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <input
          type="number"
          value={Number.isFinite(value) ? value : ''}
          min={min}
          max={max}
          step={step ?? 1}
          disabled={disabled}
          inputMode="decimal"
          onChange={(event) => onChange(Number(event.target.value))}
        />
        {unit ? <span className="unit">{unit}</span> : null}
      </span>
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const { label, value, options, onChange } = props;
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={option.value === value ? 'is-active' : ''}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ColorField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="color-field">
      <span className="color-swatch" style={{ background: props.value }} aria-hidden />
      <span className="color-meta">
        <span className="color-name">{props.label}</span>
        <span className="color-hex">{props.value.toUpperCase()}</span>
      </span>
      <input
        type="color"
        value={props.value}
        aria-label={props.label}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}

export default function Sidebar({ params, onChange, onChangePalette, onReset }: Props) {
  const borderNominal = params.border ? 2 * params.pencilWidth + SQRT2 * params.borderDiamond : 0;

  return (
    <aside className="sidebar panel" aria-label="Параметры расчёта">
      <section className="section">
        <h2 className="section-title">Ковёр</h2>
        <div className="grid-2">
          <NumberField
            label="Ширина"
            value={params.width}
            unit="см"
            min={10}
            step={1}
            onChange={(width) => onChange({ width })}
          />
          <NumberField
            label="Длина"
            value={params.length}
            unit="см"
            min={10}
            step={1}
            onChange={(length) => onChange({ length })}
          />
        </div>
        <Segmented
          label="Форма"
          value={params.shape}
          options={[
            { value: 'rect', label: 'Прямоугольник' },
            { value: 'L', label: 'L-образный' },
          ]}
          onChange={(shape) => onChange({ shape })}
        />
        {params.shape === 'L' ? (
          <div className="grid-2">
            <label className="field">
              <span className="field-label">Вырез</span>
              <span className="input-wrap">
                <select
                  value={params.notch.corner}
                  onChange={(event) =>
                    onChange({
                      notch: {
                        ...params.notch,
                        corner: event.target.value as Params['notch']['corner'],
                      },
                    })
                  }
                >
                  <option value="br">Снизу справа</option>
                  <option value="bl">Снизу слева</option>
                  <option value="tr">Сверху справа</option>
                  <option value="tl">Сверху слева</option>
                </select>
              </span>
            </label>
            <NumberField
              label="Ширина выреза"
              value={params.notch.width}
              unit="см"
              min={1}
              max={params.width}
              step={1}
              onChange={(width) => onChange({ notch: { ...params.notch, width } })}
            />
            <NumberField
              label="Глубина выреза"
              value={params.notch.height}
              unit="см"
              min={1}
              max={params.length}
              step={1}
              onChange={(height) => onChange({ notch: { ...params.notch, height } })}
            />
          </div>
        ) : null}
        <div className="note-line">
          {params.shape === 'L'
            ? 'L-образный: поле и бордюр идут по контуру, краевые детали подрезаются. Вырез не должен пересекать бордюр.'
            : 'Прямоугольный ковёр.'}
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">Модель</h2>
        <div className="grid-2">
          <label className="field">
            <span className="field-label">Октагон</span>
            <span className="input-wrap">
              <select
                value={params.octagon}
                onChange={(event) => {
                  const octagon = Number(event.target.value) as OctagonSize;
                  onChange({ octagon, pyatachok: OCTAGON_PYATACHOK[octagon] });
                }}
              >
                <option value={10}>10 × 10 см</option>
                <option value={12}>12 × 12 см</option>
                <option value={14}>14 × 14 см</option>
              </select>
            </span>
          </label>
          <NumberField
            label="Пятачок"
            value={params.pyatachok}
            unit="см"
            min={0.5}
            max={10}
            step={0.1}
            onChange={(pyatachok) => onChange({ pyatachok })}
          />
        </div>
        <div className="chips" role="group" aria-label="Быстрый выбор пятачка">
          {PYATACHOK_OPTIONS.map((value) => (
            <button
              key={value}
              type="button"
              className={`chip${Math.abs(params.pyatachok - value) < 0.01 ? ' is-active' : ''}`}
              onClick={() => onChange({ pyatachok: value })}
            >
              {value.toFixed(1).replace('.', ',')}
            </button>
          ))}
        </div>
        <div className="note-line">
          Каталог: 10 → 3,2 · 12 → 4,8 · 14 → 5,2 см. Средний уточните: 3,8 или 4,8.
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">Раскладка и швы</h2>
        <Segmented
          label="Геометрия поля"
          value={params.layout}
          options={[
            { value: 'straight', label: 'Прямая' },
            { value: 'diagonal', label: 'Диагональ 45°' },
          ]}
          onChange={(layout) => onChange({ layout })}
        />
        <Segmented
          label="Рисунок цвета"
          value={params.colorPattern}
          options={[
            { value: 'solid', label: 'Однотонный' },
            { value: 'checker', label: 'Шахматка' },
            { value: 'diagonal', label: 'Полосы' },
          ]}
          onChange={(colorPattern) => onChange({ colorPattern })}
        />
        <div className="grid-3">
          <NumberField
            label="Зазор"
            value={Number((params.gap * 10).toFixed(2))}
            unit="мм"
            min={0}
            max={10}
            step={0.1}
            onChange={(mm) => onChange({ gap: mm / 10 })}
          />
          <NumberField
            label="Припуск"
            value={Number((params.allowance * 10).toFixed(2))}
            unit="мм"
            min={0}
            max={10}
            step={0.1}
            onChange={(mm) => onChange({ allowance: mm / 10 })}
          />
          <NumberField
            label="Запас"
            value={params.waste}
            unit="%"
            min={0}
            max={50}
            step={0.5}
            onChange={(waste) => onChange({ waste })}
          />
        </div>
        <div className="note-line">
          Зазор — видимый шов и шаг сетки. Припуск — запас на контур каждой детали: входит в
          материал и спецификацию, но не в геометрию. Запас % — на подрезку.
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Бордюр</h2>
          <label className="switch">
            <input
              type="checkbox"
              aria-label="Бордюр"
              checked={params.border}
              onChange={(event) => onChange({ border: event.target.checked })}
            />
            <span className="switch-track" aria-hidden />
            <span className="switch-text">{params.border ? 'есть' : 'нет'}</span>
          </label>
        </div>
        {params.border ? (
          <>
            <Segmented
              label="Режим бордюра"
              value={params.borderMode}
              options={[
                { value: 'auto', label: 'Авто' },
                { value: 'fixed', label: 'Фиксированный' },
              ]}
              onChange={(borderMode) => onChange({ borderMode })}
            />
            {params.borderMode === 'fixed' ? (
              <div className="grid-2">
                <NumberField
                  label="Ширина бордюра"
                  value={params.borderWidth}
                  unit="см"
                  min={1}
                  max={100}
                  step={0.5}
                  onChange={(borderWidth) => onChange({ borderWidth })}
                />
                <NumberField
                  label="Карандаш"
                  value={params.pencilWidth}
                  unit="см"
                  min={0}
                  max={20}
                  step={0.1}
                  onChange={(pencilWidth) => onChange({ pencilWidth })}
                />
              </div>
            ) : (
              <div className="grid-2">
                <NumberField
                  label="Карандаш"
                  value={params.pencilWidth}
                  unit="см"
                  min={0}
                  max={20}
                  step={0.1}
                  onChange={(pencilWidth) => onChange({ pencilWidth })}
                />
                <NumberField
                  label="Ромб бордюра"
                  value={params.borderDiamond}
                  unit="см"
                  min={0.2}
                  max={20}
                  step={0.1}
                  onChange={(borderDiamond) => onChange({ borderDiamond })}
                />
              </div>
            )}
            <div className="note-line">
              {params.shape === 'L'
                ? `L-образный: ширина бордюра ${(params.borderMode === 'fixed' ? params.borderWidth : borderNominal).toFixed(1)} см; поле подрезается по контуру.`
                : params.borderMode === 'fixed'
                  ? `Фиксированная ширина ${params.borderWidth.toFixed(1)} см; полоса ${Math.max(
                      0,
                      params.borderWidth - 2 * params.pencilWidth,
                    ).toFixed(1)} см. Краевые детали поля подрезаются; ромб подстраивается под полосу.`
                  : `Номинал: ${borderNominal.toFixed(1)} см (2 × карандаш + √2 × ромб). Фактическая ширина подстраивается под целое поле.`}
            </div>
          </>
        ) : (
          <div className="note-line">Бордюр выключен — поле занимает всю площадь.</div>
        )}
      </section>

      <section className="section">
        <h2 className="section-title">Цвета</h2>
        <div className="color-grid">
          <ColorField
            label="Октагон A"
            value={params.palette.octagonA}
            onChange={(v) => onChangePalette('octagonA', v)}
          />
          <ColorField
            label="Октагон B"
            value={params.palette.octagonB}
            onChange={(v) => onChangePalette('octagonB', v)}
          />
          <ColorField
            label="Пятачок"
            value={params.palette.pyatachok}
            onChange={(v) => onChangePalette('pyatachok', v)}
          />
          <ColorField
            label="Карандаш"
            value={params.palette.pencil}
            onChange={(v) => onChangePalette('pencil', v)}
          />
          <ColorField
            label="Ромб бордюра"
            value={params.palette.borderDiamond}
            onChange={(v) => onChangePalette('borderDiamond', v)}
          />
          <ColorField
            label="Треугольник"
            value={params.palette.borderTriangle}
            onChange={(v) => onChangePalette('borderTriangle', v)}
          />
          <ColorField
            label="Шов"
            value={params.palette.grout}
            onChange={(v) => onChangePalette('grout', v)}
          />
          <ColorField
            label="Фон"
            value={params.palette.background}
            onChange={(v) => onChangePalette('background', v)}
          />
        </div>
      </section>

      <div className="sidebar-footer">
        <button type="button" className="btn btn-ghost btn-small" onClick={onReset}>
          Сбросить параметры
        </button>
        <span className="muted">Прототип 0.1</span>
      </div>
    </aside>
  );
}
