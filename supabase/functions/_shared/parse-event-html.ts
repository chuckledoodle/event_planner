// Deno port of lib/parse-event-url.ts's parseEventHtml. Pure regex parsing —
// no JSDOM/DOM required. Kept verbatim for parity with web scraping semantics.

export type ParsedEventData = {
  title?: string;
  description?: string;
  date?: string;
  venue_name?: string;
  borough?: string | null;
  neighborhood?: string | null;
  street_address?: string;
  external_url?: string;
};

type SchemaAddress = {
  streetAddress?: string;
  postalCode?: string;
  addressLocality?: string;
};

type SchemaEvent = {
  '@type'?: string | string[];
  name?: string;
  description?: string;
  startDate?: string;
  location?: {
    name?: string;
    address?: SchemaAddress | string;
  };
};

type SchemaGraph = { '@graph'?: SchemaEvent[] };

const ZIP_BOROUGH: [string, string][] = [
  ['100', 'Manhattan'], ['101', 'Manhattan'], ['102', 'Manhattan'],
  ['104', 'Bronx'], ['103', 'Staten Island'],
  ['112', 'Brooklyn'], ['113', 'Queens'], ['114', 'Queens'], ['116', 'Queens'],
];

const LOCALITY_BOROUGH: Record<string, string> = {
  manhattan: 'Manhattan', brooklyn: 'Brooklyn', queens: 'Queens', bronx: 'Bronx',
  'the bronx': 'Bronx', 'staten island': 'Staten Island',
};

function resolveBorough(addr: SchemaAddress): string | null {
  if (addr.postalCode) {
    const match = ZIP_BOROUGH.find(([p]) => addr.postalCode!.startsWith(p));
    if (match) return match[1];
  }
  if (addr.addressLocality) {
    return LOCALITY_BOROUGH[addr.addressLocality.toLowerCase()] ?? null;
  }
  return null;
}

function isEventType(type: string | string[] | undefined): boolean {
  if (!type) return false;
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => t === 'Event' || t.endsWith('Event'));
}

function extractJsonLd(html: string): SchemaEvent | null {
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(scriptRe)) {
    try {
      const json = JSON.parse(match[1]) as SchemaEvent | SchemaGraph | (SchemaEvent | SchemaGraph)[];
      const candidates = Array.isArray(json) ? json : [json];
      for (const item of candidates) {
        if (isEventType((item as SchemaEvent)['@type'])) return item as SchemaEvent;
        const graph = (item as SchemaGraph)['@graph'];
        if (graph) {
          const found = graph.find((n) => isEventType(n['@type']));
          if (found) return found;
        }
      }
    } catch { /* skip malformed */ }
  }
  return null;
}

function extractMeta(html: string, ...keys: string[]): string | null {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']|` +
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      'i'
    );
    const m = html.match(re);
    if (m) return (m[1] ?? m[2]).trim();
  }
  return null;
}

// The create form treats the result as New York wall-clock. A startDate that
// carries an offset ("...T19:00-07:00", "...Z") is converted; one without is
// assumed already NY-local and truncated as-is.
function toDatetimeLocal(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (m) return m[3] ? toNyWallClock(new Date(raw)) ?? `${m[1]}T${m[2]}` : `${m[1]}T${m[2]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00`;
  return undefined;
}

function toNyWallClock(d: Date): string | undefined {
  if (Number.isNaN(d.getTime())) return undefined;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseEventHtml(html: string, sourceUrl: string): ParsedEventData {
  const result: ParsedEventData = { external_url: sourceUrl };
  const schema = extractJsonLd(html);

  if (schema) {
    if (schema.name) result.title = schema.name;
    if (schema.description) result.description = stripTags(schema.description).slice(0, 500);
    result.date = toDatetimeLocal(schema.startDate);

    const loc = schema.location;
    if (loc) {
      if (loc.name) result.venue_name = loc.name;
      if (typeof loc.address === 'object' && loc.address) {
        result.borough = resolveBorough(loc.address);
        if (loc.address.streetAddress && loc.address.addressLocality) {
          result.street_address = `${loc.address.streetAddress}, ${loc.address.addressLocality}`;
        }
      }
    }
  }

  if (!result.title) result.title = extractMeta(html, 'og:title') ?? undefined;
  if (!result.description) result.description = extractMeta(html, 'og:description', 'description') ?? undefined;

  return result;
}
