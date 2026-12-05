import type { Palette } from '../domain/types';
import type { Recognition } from '../domain/recognition';

export interface DeepSeekConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

const FALLBACK_COLORS: Record<keyof Palette, string> = {
  octagonA: '#efe8da',
  octagonB: '#b9c3a7',
  pyatachok: '#c8a13b',
  pencil: '#3f3d3a',
  borderDiamond: '#4f7f9e',
  borderTriangle: '#f4efe4',
  grout: '#25241f',
  background: '#e9e2d4',
};

const SYSTEM_PROMPT = `Ты — технолог по наборным коврам из октагонов и пятачков (вставок).
На фотографии — пол или образец ковра. Проанализируй рисунок и верни СТРОГО JSON без markdown и пояснений:
{
  "octagon": 10 | 12 | 14,
  "pyatachok": 3.2 | 3.8 | 4.8 | 5.2,
  "layout": "straight" | "diagonal",
  "border": true | false,
  "colorPattern": "solid" | "checker" | "diagonal",
  "colors": {
    "octagonA": "#rrggbb",
    "octagonB": "#rrggbb",
    "pyatachok": "#rrggbb",
    "pencil": "#rrggbb",
    "borderDiamond": "#rrggbb",
    "borderTriangle": "#rrggbb"
  },
  "confidence": 0.0,
  "notes": "кратко по-русски"
}
Правила:
- octagon — номинальный габарит крупной восьмиугольной плитки в см; допустимо только 10, 12 или 14.
- pyatachok — сторона ромба-вставки в стыке четырёх октагонов, см; допустимо 3.2, 3.8, 4.8 или 5.2.
- layout — "straight" для прямой сетки, "diagonal" для поворота на 45°.
- border — есть ли по периметру узорный бордюр (карандаш + треугольники + ромбы).
- colorPattern — "solid" (один цвет), "checker" (шахматка), "diagonal" (диагональные полосы).
- colors — приблизительные цвета по фото в hex.
- Абсолютный масштаб по фото определить нельзя: оценивай по пропорциям и честно снижай confidence, если неоднозначно.
- Если на фото нет октагонов, всё равно верни ближайший вариант и confidence не выше 0.3.`;

function isHex(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

function normalizeColors(raw: unknown): Recognition['colors'] {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const colors: Recognition['colors'] = {};
  (Object.keys(FALLBACK_COLORS) as Array<keyof Palette>).forEach((key) => {
    const value = source[key];
    if (isHex(value)) colors[key] = value;
  });
  return colors;
}

function normalize(raw: unknown): Recognition {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const octagon = [10, 12, 14].includes(Number(source.octagon))
    ? Number(source.octagon)
    : 10;
  let pyatachok = Number(source.pyatachok);
  if (!Number.isFinite(pyatachok) || pyatachok <= 0) pyatachok = 3.2;
  pyatachok = Math.min(10, Math.max(0.8, pyatachok));
  const layout = source.layout === 'diagonal' ? 'diagonal' : 'straight';
  const colorPattern =
    source.colorPattern === 'checker' || source.colorPattern === 'diagonal'
      ? source.colorPattern
      : 'solid';
  const confidence = Number.isFinite(Number(source.confidence))
    ? Math.min(1, Math.max(0, Number(source.confidence)))
    : 0.3;
  return {
    octagon,
    pyatachok: Number(pyatachok.toFixed(2)),
    layout,
    border: Boolean(source.border),
    colorPattern,
    colors: normalizeColors(source.colors),
    confidence,
    notes: typeof source.notes === 'string' ? source.notes.slice(0, 600) : '',
  };
}

function parseModelJson(content: unknown): unknown {
  if (typeof content !== 'string') return content;
  let text = content.trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    throw new Error('Модель вернула не JSON.');
  }
}

/**
 * Прямой вызов DeepSeek из браузера с ключом пользователя.
 * Ключ не уходит никуда, кроме указанного baseUrl.
 */
export async function recognizeWithDeepSeek(
  image: string,
  config: DeepSeekConfig,
): Promise<Recognition> {
  const apiKey = config.apiKey.trim();
  if (!apiKey) throw new Error('Не задан ключ DeepSeek.');
  if (!image.startsWith('data:image/')) {
    throw new Error('Нужно изображение в data URL (image/*).');
  }
  const baseUrl = (config.baseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
  const model = config.model || 'deepseek-chat';

  const body = {
    model,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Разбери фотографию ковра и верни JSON по заданной схеме.',
          },
          { type: 'image_url', image_url: { url: image } },
        ],
      },
    ],
    temperature: 0.1,
    max_tokens: 900,
    response_format: { type: 'json_object' },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  const send = (payload: Record<string, unknown>) =>
    fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

  try {
    let response = await send(body);
    if (response.status === 400 || response.status === 422) {
      const { response_format: _ignored, ...withoutJsonMode } = body;
      response = await send(withoutJsonMode);
    }
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`DeepSeek API ${response.status}: ${text.slice(0, 600)}`);
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    return normalize(parseModelJson(data.choices?.[0]?.message?.content));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('DeepSeek не ответил за 90 секунд.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
