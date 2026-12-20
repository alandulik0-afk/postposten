export interface SwedishCityCoord {
  city: string;
  lat: number;
  lng: number;
  terminal: string;
}

export const SWEDISH_CITIES: SwedishCityCoord[] = [
  { city: 'Stockholm', lat: 59.3293, lng: 18.0686, terminal: 'POSTPOSTEN Terminal Stockholm Syd' },
  { city: 'Göteborg', lat: 57.7089, lng: 11.9746, terminal: 'POSTPOSTEN Terminal Göteborg' },
  { city: 'Malmö', lat: 55.605, lng: 13.0038, terminal: 'POSTPOSTEN Terminal Malmö' },
  { city: 'Uppsala', lat: 59.8586, lng: 17.6389, terminal: 'POSTPOSTEN Sortering Uppsala' },
  { city: 'Linköping', lat: 58.4108, lng: 15.6214, terminal: 'POSTPOSTEN Hub Östergötland' },
  { city: 'Örebro', lat: 59.2753, lng: 15.2134, terminal: 'POSTPOSTEN Terminal Örebro' },
  { city: 'Västerås', lat: 59.6099, lng: 16.5448, terminal: 'POSTPOSTEN Hub Västerås' },
  { city: 'Norrköping', lat: 58.5877, lng: 16.1924, terminal: 'POSTPOSTEN Terminal Norrköping' },
  { city: 'Helsingborg', lat: 56.0465, lng: 12.6945, terminal: 'POSTPOSTEN Hub Helsingborg' },
  { city: 'Jönköping', lat: 57.7826, lng: 14.1618, terminal: 'POSTPOSTEN Hub Jönköping' },
  { city: 'Umeå', lat: 63.8258, lng: 20.263, terminal: 'POSTPOSTEN Terminal Umeå' },
  { city: 'Sundsvall', lat: 62.3908, lng: 17.3069, terminal: 'POSTPOSTEN Hub Sundsvall' },
];

export function findCityCoord(cityName: string): { lat: number; lng: number; terminal: string } {
  const norm = cityName.trim().toLowerCase();
  const match = SWEDISH_CITIES.find((c) => norm.includes(c.city.toLowerCase()));
  if (match) {
    return { lat: match.lat, lng: match.lng, terminal: match.terminal };
  }
  return { lat: 59.3293, lng: 18.0686, terminal: `Manuell ort: ${cityName}` };
}
