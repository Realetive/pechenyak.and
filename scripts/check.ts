import { computeLayout } from '../src/domain/calc';
import { DEFAULT_PARAMS } from '../src/domain/catalog';
import type { Params } from '../src/domain/types';

function run(label: string, patch: Partial<Params>): void {
  const params: Params = { ...DEFAULT_PARAMS, ...patch };
  const r = computeLayout(params);
  const a = r.areas;
  console.log(`\n=== ${label} ===`);
  console.log(
    `поле: ${r.field.cols}×${r.field.rows}${r.field.clipped ? ' (подрезка)' : ''}, размер ${r.field.fieldWidth.toFixed(1)}×${r.field.fieldHeight.toFixed(1)} см`,
  );
  console.log(
    `октагонов: ${r.counts.octagons} (целых ${r.field.octagonsFull}, подрезных ${r.field.octagonsCut})`,
  );
  console.log(
    `пятачков: ${r.counts.pyatachoks} (целых ${r.field.pyatachoksFull}, подрезных ${r.field.pyatachoksCut})`,
  );
  console.log(
    `бордюр: ромбов ${r.counts.borderDiamonds}, треугольников ${r.counts.borderTriangles}, карандаш ${r.border.pencilPieces} шт (${(r.border.pencilLinearCm / 100).toFixed(1)} м), факт. ширина ${r.border.actualX.toFixed(1)}/${r.border.actualY.toFixed(1)} см`,
  );
  console.log(
    `площади: детали ${(a.pieces / 10000).toFixed(2)} м², поле ${(a.field / 10000).toFixed(2)} м², бордюр ${(a.border / 10000).toFixed(2)} м², припуск ${(a.allowance / 10000).toFixed(2)} м², материал ${(a.material / 10000).toFixed(2)} м², швы ${(a.seams / 10000).toFixed(2)} м², с запасом ${(a.withWaste / 10000).toFixed(2)} м²`,
  );
  if (r.warnings.length) console.log('предупреждения:', r.warnings.join(' | '));
  if (r.error) console.log('ОШИБКА:', r.error);
  if (r.error) process.exitCode = 1;
}

run('Прямая, 300×400, 10/3.2', {});
run('Прямая, 400×600, 12/4.8', {
  width: 400,
  length: 600,
  octagon: 12,
  pyatachok: 4.8,
  borderDiamond: 4.8,
});
run('Диагональ, 300×400', { layout: 'diagonal' });
run('L-образный, вырез 80×100 снизу справа', {
  shape: 'L',
  notch: { corner: 'br', width: 80, height: 100 },
});
run('L-образный, вырез 80×100 сверху слева', {
  shape: 'L',
  notch: { corner: 'tl', width: 80, height: 100 },
});
run('L-образный + диагональ', {
  shape: 'L',
  notch: { corner: 'br', width: 80, height: 100 },
  layout: 'diagonal',
});
run('Припуск 2,5 мм (без зазора)', { gap: 0, allowance: 0.25 });
run('Зазор + припуск 2,5 мм', { gap: 0.25, allowance: 0.25 });
run('Фиксированный бордюр 8,5 см', {
  borderMode: 'fixed',
  borderWidth: 8.5,
});
run('Фиксированный бордюр + диагональ', {
  borderMode: 'fixed',
  borderWidth: 8.5,
  layout: 'diagonal',
});
run('Без бордюра', { border: false });
run('Малый ковёр', { width: 25, length: 25 });
