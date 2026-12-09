// Everywhere Liam has lived, in order. Every stretch away ends back on the Kenai Peninsula.

export type PlaceId = 'kenai' | 'aniak' | 'valdez' | 'nome' | 'anchorage';

export const places: Record<PlaceId, { name: string; region: string; lon: number; lat: number }> = {
  kenai: { name: 'Kenai Peninsula', region: 'Southcentral Alaska', lon: -151.26, lat: 60.55 },
  aniak: { name: 'Aniak', region: 'Kuskokwim River, Southwest Alaska', lon: -159.54, lat: 61.58 },
  valdez: { name: 'Valdez', region: 'Prince William Sound', lon: -146.35, lat: 61.13 },
  nome: { name: 'Nome', region: 'Seward Peninsula, on the Bering Sea', lon: -165.41, lat: 64.5 },
  anchorage: { name: 'Anchorage', region: 'Southcentral Alaska', lon: -149.9, lat: 61.22 },
};

export const HOME: PlaceId = 'kenai';

export const timeline: { year: number; place: PlaceId; note?: string }[] = [
  { year: 1998, place: 'kenai', note: 'Where it started' },
  { year: 2000, place: 'aniak' },
  { year: 2002, place: 'kenai', note: 'Back home' },
  { year: 2004, place: 'valdez' },
  { year: 2010, place: 'nome' },
  { year: 2012, place: 'kenai', note: 'Back home' },
  { year: 2017, place: 'anchorage' },
  { year: 2023, place: 'kenai', note: 'Back home, and here today' },
];
