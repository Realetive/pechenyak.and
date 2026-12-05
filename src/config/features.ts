function enabled(value: string | boolean | undefined): boolean {
  return value === true || value === 'true';
}

/**
 * Временно отключённые функции.
 *
 * По умолчанию всё выключено. Включается переменными окружения:
 *   VITE_ENABLE_EXPORT=true
 *   VITE_ENABLE_PRINT=true
 *   VITE_ENABLE_PHOTO=true
 *
 * Используются статические обращения к import.meta.env — так Vite
 * подставляет значения и в production-сборке (важно для GitHub Actions).
 */
export const FEATURES = {
  export: enabled(import.meta.env.VITE_ENABLE_EXPORT),
  print: enabled(import.meta.env.VITE_ENABLE_PRINT),
  photoRecognition: enabled(import.meta.env.VITE_ENABLE_PHOTO),
} as const;

export type Features = typeof FEATURES;
