import { polyToPoints } from '../domain/geometry';
import type { LayoutResult } from '../domain/types';

interface Props {
  result: LayoutResult;
  svgRef: React.RefObject<SVGSVGElement | null>;
  showDimensions: boolean;
}

export default function LayoutPreview({ result, svgRef, showDimensions }: Props) {
  const { params, pieces, pencilPaths, field } = result;
  const W = params.width;
  const L = params.length;
  const palette = params.palette;
  const maxDim = Math.max(W, L);
  const margin = Math.max(10, maxDim * 0.085);
  const fontSize = Math.max(2.4, maxDim * 0.017);
  const dimOffset = margin * 0.52;
  const tick = fontSize * 0.7;

  if (result.error || pieces.length === 0) {
    return (
      <div className="preview-empty">
        <div>
          <strong>Схема не построена</strong>
          <p>{result.error ?? 'Проверьте размеры и параметры модели.'}</p>
        </div>
      </div>
    );
  }

  return (
    <figure className="preview">
      <svg
        ref={svgRef}
        className="layout-svg"
        viewBox={`${-margin} ${-margin} ${W + margin * 2} ${L + margin * 2}`}
        role="img"
        aria-label={`Раскладка ковра ${W} на ${L} сантиметров`}
      >
        <rect
          x={-margin}
          y={-margin}
          width={W + margin * 2}
          height={L + margin * 2}
          fill={palette.background}
        />
        <polygon points={polyToPoints(result.outline)} fill={palette.grout} />
        {pencilPaths.map((d, index) => (
          <path key={`pencil-${index}`} d={d} fill={palette.pencil} fillRule="evenodd" />
        ))}
        {result.bandPath ? (
          <path
            d={result.bandPath}
            fill={palette.borderTriangle}
            fillRule="evenodd"
          />
        ) : null}
        {pieces.map((piece) => (
          <polygon
            key={piece.id}
            points={polyToPoints(piece.poly)}
            fill={piece.color}
            stroke={palette.grout}
            strokeWidth={0.045}
            strokeLinejoin="round"
          />
        ))}
        {showDimensions ? (
          <g
            stroke="#4b453a"
            strokeWidth={0.12}
            fill="#3a352d"
            fontFamily="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
          >
            <line x1={0} y1={L + dimOffset} x2={W} y2={L + dimOffset} />
            <line x1={0} y1={L + dimOffset - tick} x2={0} y2={L + dimOffset + tick} />
            <line x1={W} y1={L + dimOffset - tick} x2={W} y2={L + dimOffset + tick} />
            <text
              x={W / 2}
              y={L + dimOffset + fontSize * 1.7}
              textAnchor="middle"
              stroke="none"
              fontSize={fontSize}
            >
              Ширина {W} см
            </text>
            <line x1={W + dimOffset} y1={0} x2={W + dimOffset} y2={L} />
            <line x1={W + dimOffset - tick} y1={0} x2={W + dimOffset + tick} y2={0} />
            <line x1={W + dimOffset - tick} y1={L} x2={W + dimOffset + tick} y2={L} />
            <text
              x={W + dimOffset + fontSize * 1.7}
              y={L / 2}
              textAnchor="middle"
              stroke="none"
              fontSize={fontSize}
              transform={`rotate(-90 ${W + dimOffset + fontSize * 1.7} ${L / 2})`}
            >
              Длина {L} см
            </text>
            <text
              x={W / 2}
              y={-margin * 0.45}
              textAnchor="middle"
              stroke="none"
              fontSize={fontSize * 0.85}
              fill="#6d6455"
            >
              {params.shape === 'L'
                ? `L-образный · поле с подрезкой · ${field.fieldWidth.toFixed(0)} × ${field.fieldHeight.toFixed(0)} см`
                : field.mode === 'straight'
                  ? `Поле ${field.cols} × ${field.rows}${field.clipped ? ' (с подрезкой)' : ''} · ${field.fieldWidth.toFixed(0)} × ${field.fieldHeight.toFixed(0)} см`
                  : 'Диагональ 45° · подрезные детали у бордюра'}
            </text>
          </g>
        ) : null}
      </svg>
      <figcaption className="legend">
        <span>
          <i style={{ background: palette.octagonA }} /> Октагон A
        </span>
        <span>
          <i style={{ background: palette.octagonB }} /> Октагон B
        </span>
        <span>
          <i style={{ background: palette.pyatachok }} /> Пятачок
        </span>
        {params.border ? (
          <>
            <span>
              <i style={{ background: palette.pencil }} /> Карандаш
            </span>
            <span>
              <i style={{ background: palette.borderDiamond }} /> Ромб бордюра
            </span>
            <span>
              <i style={{ background: palette.borderTriangle }} /> Треугольник
            </span>
          </>
        ) : null}
        <span>
          <i style={{ background: palette.grout }} /> Шов
        </span>
      </figcaption>
    </figure>
  );
}
