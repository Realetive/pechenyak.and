import { useRef, useState } from 'react';
import { FEATURES } from '../config/features';
import type { Palette } from '../domain/types';
import type { Recognition } from '../domain/recognition';
import { recognizeWithDeepSeek } from '../services/deepseek';

interface Props {
  onApply: (recognition: Recognition) => void;
}

const KEY_STORAGE = 'carpet-calc-deepseek-key';
const MODEL_STORAGE = 'carpet-calc-deepseek-model';
const BASE_STORAGE = 'carpet-calc-deepseek-base';
const DEFAULT_MODEL = 'deepseek-chat';
const DEFAULT_BASE = 'https://api.deepseek.com';
const SAMPLE_BASE = `${import.meta.env.BASE_URL}samples/`;

const SAMPLES = [
  { src: `${SAMPLE_BASE}pattern-1.jpg`, label: 'Поле с тёмным бордюром' },
  { src: `${SAMPLE_BASE}pattern-2.jpg`, label: 'Образец в коробке' },
  { src: `${SAMPLE_BASE}pattern-3.jpg`, label: 'Панель с ромбами' },
  { src: `${SAMPLE_BASE}pattern-4.jpg`, label: 'Большой зал' },
  { src: `${SAMPLE_BASE}pattern-5.jpg`, label: 'Ковёр с нишей' },
];

const COLOR_LABELS: Array<{ key: keyof Palette; label: string }> = [
  { key: 'octagonA', label: 'Октагон A' },
  { key: 'octagonB', label: 'Октагон B' },
  { key: 'pyatachok', label: 'Пятачок' },
  { key: 'pencil', label: 'Карандаш' },
  { key: 'borderDiamond', label: 'Ромб' },
  { key: 'borderTriangle', label: 'Треугольник' },
];

function readStorage(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // приватный режим — просто игнорируем
  }
}

export default function PhotoPanel({ onApply }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [recognition, setRecognition] = useState<Recognition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [dragging, setDragging] = useState(false);

  const [savedKey, setSavedKey] = useState(() => readStorage(KEY_STORAGE));
  const [keyDraft, setKeyDraft] = useState(savedKey);
  const [model, setModel] = useState(() => readStorage(MODEL_STORAGE) || DEFAULT_MODEL);
  const [baseUrl, setBaseUrl] = useState(() => readStorage(BASE_STORAGE) || DEFAULT_BASE);
  const [keyNotice, setKeyNotice] = useState<string | null>(null);

  const recognitionDisabled = !FEATURES.photoRecognition;

  function resetResult() {
    setRecognition(null);
    setError(null);
    setApplied(false);
  }

  function handleFile(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Нужен файл изображения (JPG, PNG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImage(typeof reader.result === 'string' ? reader.result : null);
      resetResult();
    };
    reader.onerror = () => setError('Не удалось прочитать файл.');
    reader.readAsDataURL(file);
  }

  async function loadSample(src: string) {
    try {
      setError(null);
      const res = await fetch(src);
      if (!res.ok) throw new Error(`Не удалось загрузить пример (${res.status})`);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = () => {
        setImage(typeof reader.result === 'string' ? reader.result : null);
        resetResult();
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function saveSettings() {
    const key = keyDraft.trim();
    const nextModel = model.trim() || DEFAULT_MODEL;
    const nextBase = baseUrl.trim() || DEFAULT_BASE;
    try {
      new URL(nextBase);
    } catch {
      setKeyNotice('Base URL выглядит некорректно.');
      return;
    }
    if (key) writeStorage(KEY_STORAGE, key);
    else removeStorage(KEY_STORAGE);
    writeStorage(MODEL_STORAGE, nextModel);
    writeStorage(BASE_STORAGE, nextBase);
    setSavedKey(key);
    setKeyDraft(key);
    setModel(nextModel);
    setBaseUrl(nextBase);
    setKeyNotice(key ? 'Ключ сохранён в этом браузере.' : 'Ключ удалён.');
  }

  function clearKey() {
    removeStorage(KEY_STORAGE);
    setSavedKey('');
    setKeyDraft('');
    setKeyNotice('Ключ удалён из этого браузера.');
  }

  async function recognize() {
    if (recognitionDisabled) {
      setError('Распознавание фото временно отключено.');
      return;
    }
    if (!image) return;
    if (!savedKey) {
      setError('Сначала сохраните ключ DeepSeek в настройках.');
      return;
    }
    setLoading(true);
    resetResult();
    try {
      const result = await recognizeWithDeepSeek(image, {
        apiKey: savedKey,
        model,
        baseUrl,
      });
      setRecognition(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function apply() {
    if (!recognition) return;
    onApply(recognition);
    setApplied(true);
  }

  return (
    <div className="stack">
      <div className="photo-grid">
        <div className="photo-main">
          <div
            className={`dropzone${dragging ? ' is-dragging' : ''}${image ? ' has-image' : ''}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              handleFile(event.dataTransfer.files?.[0]);
            }}
          >
            {image ? (
              <img src={image} alt="Загруженный узор" className="photo-preview" />
            ) : (
              <div className="dropzone-inner">
                <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden>
                  <path
                    d="M4 7h3l1.5-2h7L17 7h3v12H4V7Zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
                <strong>Перетащите фото узора</strong>
                <span>или выберите файл — JPG, PNG, WebP</span>
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={() => inputRef.current?.click()}
                >
                  Выбрать фото
                </button>
              </div>
            )}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => handleFile(event.target.files?.[0])}
            />
          </div>

          <div className="photo-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={recognitionDisabled || !image || loading || !savedKey}
              title={
                recognitionDisabled
                  ? 'Распознавание временно отключено'
                  : !savedKey
                    ? 'Сначала сохраните ключ DeepSeek'
                    : undefined
              }
              onClick={recognize}
            >
              {loading ? 'Распознаём…' : 'Распознать узор'}
            </button>
            {image ? (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => inputRef.current?.click()}
                >
                  Заменить
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setImage(null);
                    resetResult();
                  }}
                >
                  Убрать
                </button>
              </>
            ) : null}
          </div>

          {recognitionDisabled ? (
            <div className="feature-inline">
              Распознавание фото временно отключено. Ключ можно сохранить заранее — он понадобится,
              когда функцию включат.
            </div>
          ) : null}

          {error ? <div className="error-box">{error}</div> : null}

          <div className="sample-block">
            <span className="field-label">Примеры из проекта</span>
            <div className="samples">
              {SAMPLES.map((sample) => (
                <button
                  key={sample.src}
                  type="button"
                  className="sample"
                  title={sample.label}
                  onClick={() => loadSample(sample.src)}
                >
                  <img src={sample.src} alt={sample.label} loading="lazy" />
                  <span>{sample.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside className="photo-result">
          <div className="result-head">
            <h3 className="block-title">Результат распознавания</h3>
            {recognitionDisabled ? <span className="badge">временно отключено</span> : null}
          </div>

          {!recognition && !loading ? (
            <p className="note-line">
              {recognitionDisabled
                ? 'Функция выключена в этой сборке. Загрузить фото и сохранить ключ можно уже сейчас.'
                : 'Загрузите фото и нажмите «Распознать». Модель определит тип раскладки, бордюр и цвета, а геометрию построит детерминированный движок.'}
            </p>
          ) : null}

          {loading ? (
            <div className="loading-line">
              <span className="spinner" aria-hidden />
              Анализируем изображение…
            </div>
          ) : null}

          {recognition ? (
            <div className="recognition">
              <div className="confidence">
                <span>Уверенность</span>
                <b>{Math.round(recognition.confidence * 100)}%</b>
                <span className="confidence-bar">
                  <i style={{ width: `${recognition.confidence * 100}%` }} />
                </span>
              </div>
              <dl className="recog-list">
                <div>
                  <dt>Октагон</dt>
                  <dd>
                    {recognition.octagon} × {recognition.octagon} см
                  </dd>
                </div>
                <div>
                  <dt>Пятачок</dt>
                  <dd>{recognition.pyatachok.toFixed(1)} см</dd>
                </div>
                <div>
                  <dt>Раскладка</dt>
                  <dd>{recognition.layout === 'diagonal' ? 'диагональ 45°' : 'прямая сетка'}</dd>
                </div>
                <div>
                  <dt>Бордюр</dt>
                  <dd>{recognition.border ? 'есть' : 'нет'}</dd>
                </div>
                <div>
                  <dt>Цвет</dt>
                  <dd>
                    {recognition.colorPattern === 'checker'
                      ? 'шахматка'
                      : recognition.colorPattern === 'diagonal'
                        ? 'полосы'
                        : 'однотонный'}
                  </dd>
                </div>
              </dl>
              <div className="swatches">
                {COLOR_LABELS.map(({ key, label }) => {
                  const color = recognition.colors[key];
                  if (!color) return null;
                  return (
                    <span key={key} className="swatch" title={`${label}: ${color}`}>
                      <i style={{ background: color }} />
                      {label}
                    </span>
                  );
                })}
              </div>
              {recognition.notes ? <p className="recog-notes">{recognition.notes}</p> : null}
              <button type="button" className="btn btn-primary" onClick={apply}>
                {applied ? 'Применено — пересчитать ещё раз' : 'Применить к расчёту'}
              </button>
              <p className="note-line">
                Абсолютный размер по фото не определяется: после применения проверьте октагон и
                пятачок.
              </p>
            </div>
          ) : null}

          <section className="key-settings">
            <div className="result-head">
              <h3 className="block-title">DeepSeek API</h3>
              <span className={`badge${savedKey ? ' is-ok' : ''}`}>
                {savedKey ? 'ключ сохранён' : 'ключ не задан'}
              </span>
            </div>
            <p className="note-line">
              Ключ хранится только в этом браузере (localStorage) и отправляется напрямую в
              api.deepseek.com. У каждого пользователя — свой ключ.
            </p>
            <label className="field">
              <span className="field-label">API key</span>
              <input
                type="password"
                value={keyDraft}
                autoComplete="off"
                spellCheck={false}
                placeholder="sk-..."
                onChange={(event) => setKeyDraft(event.target.value)}
              />
            </label>
            <div className="grid-2">
              <label className="field">
                <span className="field-label">Модель</span>
                <input
                  type="text"
                  value={model}
                  spellCheck={false}
                  onChange={(event) => setModel(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Base URL</span>
                <input
                  type="text"
                  value={baseUrl}
                  spellCheck={false}
                  onChange={(event) => setBaseUrl(event.target.value)}
                />
              </label>
            </div>
            <div className="key-actions">
              <button type="button" className="btn btn-ghost btn-small" onClick={saveSettings}>
                Сохранить настройки
              </button>
              {savedKey ? (
                <button type="button" className="btn btn-ghost btn-small" onClick={clearKey}>
                  Удалить ключ
                </button>
              ) : null}
            </div>
            {keyNotice ? <p className="note-line">{keyNotice}</p> : null}
            <p className="note-line">
              Модель должна принимать изображения (image_url). Не вшивайте общий ключ в сборку:
              на статическом сайте его сможет прочитать любой.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
