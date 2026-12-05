import { estimateRows, specRows } from '../domain/spec';
import type { LayoutResult } from '../domain/types';
import { fmt, fmtMoney } from './format';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function fileBase(result: LayoutResult): string {
  return `kover-${result.params.width}x${result.params.length}-${result.params.octagon}`;
}

export function serializeSvg(svg: SVGSVGElement, widthPx?: number): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const vb = svg.viewBox.baseVal;
  if (vb && vb.width > 0) {
    const maxSide = widthPx ?? 1800;
    const scale = maxSide / Math.max(vb.width, vb.height);
    clone.setAttribute('width', String(Math.round(vb.width * scale)));
    clone.setAttribute('height', String(Math.round(vb.height * scale)));
  }
  return new XMLSerializer().serializeToString(clone);
}

export function downloadSvg(svg: SVGSVGElement | null, result: LayoutResult): void {
  if (!svg) return;
  const data = serializeSvg(svg, 1800);
  downloadBlob(
    new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${data}`], {
      type: 'image/svg+xml;charset=utf-8',
    }),
    `${fileBase(result)}.svg`,
  );
}

export function downloadPng(svg: SVGSVGElement | null, result: LayoutResult): void {
  if (!svg) return;
  const vb = svg.viewBox.baseVal;
  const scale = Math.min(4, 2400 / Math.max(vb.width, vb.height));
  const width = Math.max(1, Math.round(vb.width * scale));
  const height = Math.max(1, Math.round(vb.height * scale));
  const data = serializeSvg(svg, width);
  const blob = new Blob([data], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      return;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    canvas.toBlob((png) => {
      if (png) downloadBlob(png, `${fileBase(result)}.png`);
      URL.revokeObjectURL(url);
    }, 'image/png');
  };
  image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
}

function csvCell(value: string): string {
  if (/[;"\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function csvNum(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',');
}

export function buildCsv(result: LayoutResult): string {
  const rows: string[][] = [];
  rows.push(['Раздел', 'Позиция', 'Размер', 'Кол-во', 'Ед.', 'Площадь, м²', 'Примечание']);
  for (const row of specRows(result)) {
    rows.push([
      'Детали',
      row.name,
      row.size,
      String(row.qty),
      row.unit,
      csvNum(row.areaCm2 / 10000, 3),
      [row.note, row.cutQty ? `подрезных: ${row.cutQty}` : ''].filter(Boolean).join('; '),
    ]);
  }
  rows.push([]);
  rows.push(['Площади', 'Габарит ковра', '', '', 'м²', csvNum(result.areas.carpet / 10000, 3), '']);
  rows.push(['Площади', 'Чистая площадь деталей', '', '', 'м²', csvNum(result.areas.pieces / 10000, 3), '']);
  rows.push(['Площади', 'Припуск на контур', '', '', 'м²', csvNum(result.areas.allowance / 10000, 3), '']);
  rows.push(['Площади', 'Материал с припуском', '', '', 'м²', csvNum(result.areas.material / 10000, 3), '']);
  rows.push(['Площади', 'Швы и зазоры', '', '', 'м²', csvNum(result.areas.seams / 10000, 3), '']);
  rows.push([
    'Площади',
    `Закупка с запасом ${result.params.waste}%`,
    '',
    '',
    'м²',
    csvNum(result.areas.withWaste / 10000, 3),
    '',
  ]);
  rows.push([]);
  rows.push(['Смета', 'Позиция', 'Кол-во', 'Ед.', 'Цена', 'Сумма', '']);
  let total = 0;
  for (const row of estimateRows(result)) {
    total += row.sum;
    rows.push([
      'Смета',
      row.name,
      csvNum(row.qty, 2),
      row.unit,
      csvNum(row.price, 2),
      csvNum(row.sum, 2),
      row.note ?? '',
    ]);
  }
  rows.push(['Смета', 'Итого', '', '', '', csvNum(total, 2), '']);
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
}

export function downloadCsv(result: LayoutResult): void {
  downloadBlob(
    new Blob([buildCsv(result)], { type: 'text/csv;charset=utf-8' }),
    `${fileBase(result)}.csv`,
  );
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildReportHtml(result: LayoutResult, svgMarkup: string): string {
  const { params, field, border, areas, counts } = result;
  const spec = specRows(result);
  const estimate = estimateRows(result);
  const total = estimate.reduce((acc, row) => acc + row.sum, 0);
  const now = new Date().toLocaleString('ru-RU');
  const specHtml = spec
    .map(
      (row) => `<tr>
        <td>${esc(row.name)}</td>
        <td>${esc(row.size)}</td>
        <td class="num">${row.qty}</td>
        <td>${esc(row.unit)}</td>
        <td class="num">${(row.areaCm2 / 10000).toFixed(2)}</td>
        <td>${esc(row.note ?? '')}${row.cutQty ? ` · подрезных ${row.cutQty}` : ''}</td>
      </tr>`,
    )
    .join('');
  const estimateHtml = estimate
    .map(
      (row) => `<tr>
        <td>${esc(row.name)}</td>
        <td class="num">${row.qty.toFixed(2)}</td>
        <td>${esc(row.unit)}</td>
        <td class="num">${row.price.toFixed(2)}</td>
        <td class="num">${row.sum.toFixed(2)}</td>
      </tr>`,
    )
    .join('');
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<title>Ковёр ${params.width}×${params.length} см — раскладка</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; color: #25231f; margin: 0; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  h2 { font-size: 14px; margin: 18px 0 6px; }
  .muted { color: #756d60; font-size: 11px; }
  .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 18px; font-size: 11px; margin: 10px 0 14px; }
  .meta b { font-weight: 600; }
  .art { border: 1px solid #d8cdbb; padding: 6px; }
  .art svg { display: block; width: 100%; height: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th, td { border-bottom: 1px solid #e2d8c8; padding: 4px 5px; text-align: left; vertical-align: top; }
  th { background: #f4eee3; font-weight: 600; }
  .num { text-align: right; white-space: nowrap; }
  .totals { display: flex; justify-content: space-between; border-top: 2px solid #25231f; margin-top: 6px; padding-top: 6px; font-size: 12px; font-weight: 600; }
  .footer { margin-top: 18px; color: #8b8172; font-size: 9.5px; }
</style>
</head>
<body>
  <h1>Ковёр ${params.width} × ${params.length} см</h1>
  <div class="muted">Октагон ${params.octagon}×${params.octagon} см · пятачок ${params.pyatachok.toFixed(1)} см · зазор ${(params.gap * 10).toFixed(1)} мм · припуск ${(params.allowance * 10).toFixed(1)} мм · ${params.layout === 'straight' ? 'прямая сетка' : 'диагональ 45°'}${params.shape === 'L' ? ` · L-образный, вырез ${params.notch.width.toFixed(0)}×${params.notch.height.toFixed(0)} см` : ''}${params.border ? (params.borderMode === 'fixed' ? ' · бордюр фиксированный' : ' · бордюр авто') : ' · без бордюра'}</div>
  <div class="meta">
    <div><b>Поле:</b> ${field.mode === 'straight' ? `${field.cols} × ${field.rows}` : 'диагональ'}${field.clipped ? ' (с подрезкой)' : ''}${field.fieldWidth ? `, ${field.fieldWidth.toFixed(1)} × ${field.fieldHeight.toFixed(1)} см` : ''}</div>
    <div><b>Октагоны:</b> ${counts.octagons} шт</div>
    <div><b>Пятачки:</b> ${counts.pyatachoks} шт</div>
    <div><b>Ромбы бордюра:</b> ${counts.borderDiamonds} шт</div>
    <div><b>Треугольники:</b> ${counts.borderTriangles} шт</div>
    <div><b>Карандаш:</b> ${counts.pencilPieces} шт</div>
    <div><b>Площадь ковра:</b> ${(areas.carpet / 10000).toFixed(2)} м²</div>
    <div><b>Чистая площадь деталей:</b> ${(areas.pieces / 10000).toFixed(2)} м²</div>
    <div><b>Материал с припуском:</b> ${(areas.material / 10000).toFixed(2)} м²</div>
    <div><b>С запасом ${params.waste}%:</b> ${(areas.withWaste / 10000).toFixed(2)} м²</div>
  </div>
  <div class="art">${svgMarkup}</div>
  <h2>Спецификация деталей</h2>
  <table>
    <thead><tr><th>Деталь</th><th>Размер</th><th class="num">Кол-во</th><th>Ед.</th><th class="num">Площадь, м²</th><th>Примечание</th></tr></thead>
    <tbody>${specHtml}</tbody>
  </table>
  <h2>Смета</h2>
  <table>
    <thead><tr><th>Позиция</th><th class="num">Кол-во</th><th>Ед.</th><th class="num">Цена</th><th class="num">Сумма</th></tr></thead>
    <tbody>${estimateHtml}</tbody>
  </table>
  <div class="totals"><span>Итого</span><span>${fmtMoney(total, params.currency)}</span></div>
  <div class="footer">
    Сформировано ${esc(now)}. Расчёт носит справочный характер: бордюрные детали подрезаются по фактической ширине бордюра,
    диагональная раскладка содержит подрезные детали. Проверьте геометрию перед заказом.
  </div>
</body>
</html>`;
}

export function printReport(result: LayoutResult, svgMarkup: string): void {
  const win = window.open('', '_blank');
  if (!win) {
    window.alert('Браузер заблокировал окно печати. Разрешите всплывающие окна для этого сайта.');
    return;
  }
  win.document.open();
  win.document.write(buildReportHtml(result, svgMarkup));
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
}

export function downloadText(text: string, filename: string, mime: string): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function fmtQty(value: number): string {
  return fmt(value, 2);
}
