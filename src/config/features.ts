export const FEATURES = {
  export: true,
  print: true,
  photoRecognition: true,
} as const;

export type Features = typeof FEATURES;
