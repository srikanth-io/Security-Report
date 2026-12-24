// Time zones for Settings → Account. The browser's list uses some old IANA
// names (Asia/Calcutta, Asia/Saigon, Europe/Kiev…), so people searching for
// Kolkata or India found nothing: those are shown under their current names.
// Labels come from the browser: "(GMT+05:30) Asia/Kolkata · India Standard Time".

const CURRENT_NAME: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Godthab': 'America/Nuuk',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Louisville': 'America/Kentucky/Louisville',
  'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
  'Asia/Dacca': 'Asia/Dhaka',
  'Asia/Thimbu': 'Asia/Thimphu',
};

/** The current IANA name for a zone (Asia/Calcutta → Asia/Kolkata). */
export function currentZoneName(zone: string): string {
  return CURRENT_NAME[zone] ?? zone;
}

export type ZoneOption = { value: string; label: string };

function describe(zone: string, at: Date): { offset: string; minutes: number; long: string } | null {
  try {
    const part = (style: 'longOffset' | 'long') =>
      new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: style })
        .formatToParts(at)
        .find((x) => x.type === 'timeZoneName')?.value ?? '';
    const offset = part('longOffset') || 'GMT';
    const m = /GMT([+-])(\d{2}):(\d{2})/.exec(offset);
    const minutes = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
    const long = part('long');
    return { offset: offset === 'GMT' ? 'GMT+00:00' : offset, minutes, long: long === offset ? '' : long };
  } catch {
    return null;
  }
}

/** Every zone the browser knows, by UTC offset, labelled with its offset and name. */
export function timeZoneOptions(current?: string | null): ZoneOption[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  let raw: string[] = [];
  try {
    raw = intl.supportedValuesOf?.('timeZone') ?? [];
  } catch {
    raw = [];
  }
  if (raw.length === 0) return [];
  const names = new Set(raw.map(currentZoneName));
  if (current) names.add(currentZoneName(current));
  const now = new Date();
  return [...names]
    .map((zone) => ({ zone, d: describe(zone, now) }))
    .filter((x): x is { zone: string; d: NonNullable<ReturnType<typeof describe>> } => x.d !== null)
    .sort((a, b) => a.d.minutes - b.d.minutes || a.zone.localeCompare(b.zone))
    .map(({ zone, d }) => ({
      value: zone,
      label: `(${d.offset}) ${zone.replace(/_/g, ' ')}${d.long ? ` · ${d.long}` : ''}`,
    }));
}
