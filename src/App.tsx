import { useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from './components/Sidebar';
import LayoutPreview from './components/LayoutPreview';
import SpecPanel from './components/SpecPanel';
import EstimatePanel from './components/EstimatePanel';
import PhotoPanel from './components/PhotoPanel';
import { DEFAULT_PARAMS, cloneParams } from './domain/catalog';
import { computeLayout } from './domain/calc';
import { summarize } from './domain/spec';
import type {
  ColorPattern,
  LayoutMode,
  OctagonSize,
  Params,
  Palette,
  Prices,
} from './domain/types';
import type { Recognition } from './domain/recognition';
import {
  downloadCsv,
  downloadPng,
  downloadSvg,
  printReport,
  serializeSvg,
} from './utils/export';
import { fmt } from './utils/format';
import { FEATURES } from './config/features';

const STORAGE_KEY = 'carpet-calc-project-v1';

type Tab = 'scheme' | 'spec' | 'estimate' | 'photo';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'scheme', label: 'Схема' },
  { id: 'spec', label: 'Спецификация' },
  { id: 'estimate', label: 'Смета' },
  { id: 'photo', label: 'Фото' },
];

function loadParams(): Params {
  const base = cloneParams(DEFAULT_PARAMS);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Params>;
    const octagon: OctagonSize = [10, 12, 14].includes(Number(parsed.octagon))
      ? (Number(parsed.octagon) as OctagonSize)
      : base.octagon;
    const layout: LayoutMode = parsed.layout === 'diagonal' ? 'diagonal' : 'straight';
    const colorPattern: ColorPattern =
      parsed.colorPattern === 'checker' || parsed.colorPattern === 'diagonal'
        ? parsed.colorPattern
        : 'solid';
    const palette: Palette = { ...base.palette, ...(parsed.palette ?? {}) };
    const prices: Prices = { ...base.prices, ...(parsed.prices ?? {}) };
    const legacyGap = (parsed as Record<string, unknown>).seam;
    const gap = Number.isFinite(Number(parsed.gap))
      ? Number(parsed.gap)
      : Number.isFinite(Number(legacyGap))
        ? Number(legacyGap)
        : base.gap;
    const allowance = Number.isFinite(Number(parsed.allowance))
      ? Number(parsed.allowance)
      : base.allowance;
    const shape = parsed.shape === 'L' ? 'L' : 'rect';
    const notch = {
      corner: (['tl', 'tr', 'bl', 'br'] as const).includes(
        String(parsed.notch?.corner) as 'tl' | 'tr' | 'bl' | 'br',
      )
        ? (parsed.notch!.corner as 'tl' | 'tr' | 'bl' | 'br')
        : base.notch.corner,
      width: Number.isFinite(Number(parsed.notch?.width))
        ? Number(parsed.notch?.width)
        : base.notch.width,
      height: Number.isFinite(Number(parsed.notch?.height))
        ? Number(parsed.notch?.height)
        : base.notch.height,
    };
    return {
      ...base,
      ...parsed,
      shape,
      notch,
      octagon,
      layout,
      colorPattern,
      palette,
      prices,
      width: Number.isFinite(Number(parsed.width)) ? Number(parsed.width) : base.width,
      length: Number.isFinite(Number(parsed.length)) ? Number(parsed.length) : base.length,
      pyatachok: Number.isFinite(Number(parsed.pyatachok)) ? Number(parsed.pyatachok) : base.pyatachok,
      gap,
      allowance,
      borderMode: parsed.borderMode === 'fixed' ? 'fixed' : 'auto',
      borderWidth: Number.isFinite(Number(parsed.borderWidth))
        ? Number(parsed.borderWidth)
        : base.borderWidth,
      waste: Number.isFinite(Number(parsed.waste)) ? Number(parsed.waste) : base.waste,
    };
  } catch {
    return base;
  }
}

export default function App() {
  const [params, setParams] = useState<Params>(loadParams);
  const [tab, setTab] = useState<Tab>('scheme');
  const [showDimensions, setShowDimensions] = useState(true);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const result = useMemo(() => computeLayout(params), [params]);
  const summary = summarize(result);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
    } catch {
      // localStorage может быть недоступен — не мешаем работе.
    }
  }, [params]);

  const patch = (next: Partial<Params>) => setParams((prev) => ({ ...prev, ...next }));

  const patchPalette = (key: keyof Palette, value: string) =>
    setParams((prev) => ({ ...prev, palette: { ...prev.palette, [key]: value } }));

  const patchPrice = (key: keyof Prices, value: number) =>
    setParams((prev) => ({
      ...prev,
      prices: { ...prev.prices, [key]: Number.isFinite(value) ? value : 0 },
    }));

  const reset = () => {
    if (window.confirm('Вернуть параметры по умолчанию? Цены и цвета тоже сбросятся.')) {
      setParams(cloneParams(DEFAULT_PARAMS));
      setTab('scheme');
    }
  };

  const applyRecognition = (recognition: Recognition) => {
    setParams((prev) => {
      const octagon: OctagonSize = [10, 12, 14].includes(Number(recognition.octagon))
        ? (Number(recognition.octagon) as OctagonSize)
        : prev.octagon;
      const palette: Palette = { ...prev.palette };
      (Object.keys(palette) as Array<keyof Palette>).forEach((key) => {
        const value = recognition.colors[key];
        if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
          palette[key] = value;
        }
      });
      return {
        ...prev,
        octagon,
        pyatachok:
          Number.isFinite(recognition.pyatachok) && recognition.pyatachok > 0
            ? recognition.pyatachok
            : prev.pyatachok,
        layout: recognition.layout === 'diagonal' ? 'diagonal' : 'straight',
        border: Boolean(recognition.border),
        colorPattern:
          recognition.colorPattern === 'checker' || recognition.colorPattern === 'diagonal'
            ? recognition.colorPattern
            : 'solid',
        palette,
      };
    });
    setTab('scheme');
  };

  const doPrint = () => {
    if (!svgRef.current) return;
    printReport(result, serializeSvg(svgRef.current));
  };

  const disabled = Boolean(result.error);
  const exportDisabled = disabled || !FEATURES.export;
  const printDisabled = disabled || !FEATURES.print;
  const offFeatures = [
    !FEATURES.export ? 'экспорт' : null,
    !FEATURES.print ? 'печать' : null,
    !FEATURES.photoRecognition ? 'распознавание фото' : null,
  ].filter(Boolean) as string[];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden>
            <polygon
              points="16,3 32,3 45,16 45,32 32,45 16,45 3,32 3,16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <polygon points="24,13 35,24 24,35 13,24" fill="currentColor" opacity="0.9" />
          </svg>
          <div className="brand-text">
            <h1>Ковёр</h1>
            <p>раскладка октагонов и пятачков</p>
          </div>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="btn btn-dark"
            disabled={exportDisabled}
            title={!FEATURES.export ? 'Экспорт временно отключён' : undefined}
            onClick={() => downloadSvg(svgRef.current, result)}
          >
            SVG
          </button>
          <button
            type="button"
            className="btn btn-dark"
            disabled={exportDisabled}
            title={!FEATURES.export ? 'Экспорт временно отключён' : undefined}
            onClick={() => downloadPng(svgRef.current, result)}
          >
            PNG
          </button>
          <button
            type="button"
            className="btn btn-accent"
            disabled={printDisabled}
            title={!FEATURES.print ? 'Печать временно отключена' : undefined}
            onClick={doPrint}
          >
            Печать / PDF
          </button>
          <button
            type="button"
            className="btn btn-dark"
            disabled={exportDisabled}
            title={!FEATURES.export ? 'Экспорт временно отключён' : undefined}
            onClick={() => downloadCsv(result)}
          >
            CSV
          </button>
        </div>
      </header>

      <div className="shell">
        <Sidebar
          params={params}
          onChange={patch}
          onChangePalette={patchPalette}
          onReset={reset}
        />

        <main className="content">
          <div className="stats">
            <div className="stat">
              <span className="stat-label">Октагоны</span>
              <span className="stat-value">{fmt(summary.octagons, 0)}</span>
              <span className="stat-sub">
                шт ·{' '}
                {result.field.clipped
                  ? 'с подрезкой'
                  : result.field.mode === 'straight'
                    ? `${result.field.cols}×${result.field.rows}`
                    : 'диагональ'}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Пятачки</span>
              <span className="stat-value">{fmt(summary.pyatachoks, 0)}</span>
              <span className="stat-sub">шт</span>
            </div>
            <div className="stat">
              <span className="stat-label">Детали бордюра</span>
              <span className="stat-value">
                {fmt(summary.borderDiamonds + summary.borderTriangles + summary.pencilPieces, 0)}
              </span>
              <span className="stat-sub">ромбы, треугольники, карандаш</span>
            </div>
            <div className="stat">
              <span className="stat-label">Площадь ковра</span>
              <span className="stat-value">{fmt(summary.carpetM2, 2)}</span>
              <span className="stat-sub">
                м² · материал с запасом {fmt(summary.withWasteM2, 2)} м²
              </span>
            </div>
          </div>

          {offFeatures.length > 0 ? (
            <div className="feature-notice">
              <b>Временно отключено:</b> {offFeatures.join(', ')}.
            </div>
          ) : null}

          <nav className="tabs" role="tablist" aria-label="Разделы">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`tab${tab === item.id ? ' is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {result.error ? (
            <div className="error-box big">
              <strong>Недостаточно данных для схемы</strong>
              <p>{result.error}</p>
            </div>
          ) : (
            <>
              {result.warnings.length > 0 ? (
                <details className="warnings" open>
                  <summary>Замечания · {result.warnings.length}</summary>
                  <ul>
                    {result.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </details>
              ) : null}

              <section
                className="panel workspace-panel"
                style={{ display: tab === 'scheme' ? undefined : 'none' }}
              >
                  <div className="panel-head">
                    <div>
                      <h2>Схема раскладки</h2>
                      <p className="muted">
                        {params.width} × {params.length} см · октагон {params.octagon}×
                        {params.octagon} · пятачок {params.pyatachok.toFixed(1)}
                        {params.shape === 'L' ? ' · L-образный' : ''} · зазор{' '}
                        {(params.gap * 10).toFixed(1)} мм · припуск{' '}
                        {(params.allowance * 10).toFixed(1)} мм
                      </p>
                    </div>
                    <div className="panel-actions">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={showDimensions}
                          onChange={(event) => setShowDimensions(event.target.checked)}
                        />
                        Размеры
                      </label>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        disabled={!FEATURES.export}
                        title={!FEATURES.export ? 'Экспорт временно отключён' : undefined}
                        onClick={() => downloadSvg(svgRef.current, result)}
                      >
                        Скачать SVG
                      </button>
                    </div>
                  </div>
                  <LayoutPreview
                    result={result}
                    svgRef={svgRef}
                    showDimensions={showDimensions}
                  />
                </section>

              {tab === 'spec' ? <SpecPanel result={result} /> : null}
              {tab === 'estimate' ? (
                <EstimatePanel result={result} onChangePrice={patchPrice} />
              ) : null}
              {tab === 'photo' ? <PhotoPanel onApply={applyRecognition} /> : null}
            </>
          )}

          <footer className="footer">
            <span>
              Прототип 0.1 · расчёт справочный · бордюр и диагональ требуют подрезки
            </span>
            <span>Данные проекта сохраняются в этом браузере</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
