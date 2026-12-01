import { CITY_NAMES } from "./timezones.cities";
import { ZONE_COUNTRY } from "./timezones.countries";

/**
 * Human description of an IANA time zone: the city name plus the current UTC
 * offset (`Asia/Bishkek` → `Бишкек (UTC+06:00)`). The raw id stays the stored
 * value; this is for display only.
 */

export interface TimeZoneInfo {
  city: string;
  offset: string;
}

export function describeTimeZone(
  zone: string,
  locale: "en" | "ru" = "en",
  now: Date = new Date(),
): TimeZoneInfo | null {
  if (!zone) return null;

  const canonical = normalizeZoneId(zone);

  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: canonical,
      timeZoneName: "longOffset",
    });
    const parts = formatter.formatToParts(now);
    const raw = parts.find((part) => part.type === "timeZoneName")?.value;

    if (!raw) return null;

    const fallbackCity = (canonical.split("/").pop() ?? canonical).replaceAll("_", " ");
    const city = CITY_NAMES[locale][canonical] ?? fallbackCity;

    return { city, offset: raw === "GMT" ? "UTC" : raw.replace("GMT", "UTC") };
  } catch {
    return null;
  }
}

/** `Бишкек (UTC+06:00)`, or null when the id is not a known zone. */
export function formatTimeZone(
  zone: string,
  locale: "en" | "ru" = "en",
  now?: Date,
): string | null {
  const info = describeTimeZone(zone, locale, now);
  return info ? `${info.city} (${info.offset})` : null;
}

export interface TimeZoneOption {
  zone: string;
  /** ISO 3166 code when tzdb knows one; null for `UTC`, `Etc/*` and friends. */
  countryCode: string | null;
  /** Localized country name, the picker's first searchable word. */
  country: string;
  /** Extra names and spellings the picker also matches. */
  aliases: string[];
  city: string;
  offset: string;
  /** What the field shows: `Бишкек (UTC+06:00)`. */
  label: string;
}

/** Local usage differs from CLDR for some countries; the picker shows this. */
const COUNTRY_DISPLAY_RU: Record<string, string> = {
  KG: "Кыргызстан",
};

/** What people actually type for a country, on top of its display name. */
const COUNTRY_ALIASES: Record<string, string[]> = {
  KG: ["Кыргызстан", "Киргизия", "Kyrgyzstan"],
  US: ["США", "USA", "Америка"],
  AE: ["ОАЭ", "UAE"],
  GB: ["Англия", "Britain", "UK"],
};

const regionNameCache = new Map<"en" | "ru", Intl.DisplayNames | null>();

function countryName(code: string | null, locale: "en" | "ru"): string {
  if (!code) return "UTC";
  if (locale === "ru" && COUNTRY_DISPLAY_RU[code]) return COUNTRY_DISPLAY_RU[code];

  let names = regionNameCache.get(locale);
  if (names === undefined) {
    names =
      typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames([locale], { type: "region" }) : null;
    regionNameCache.set(locale, names);
  }

  try {
    return names?.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Canonical ids the picker offers. Some engines report zones by legacy ids
 * (\`Asia/Calcutta\`); canonical ids still format everywhere, so the catalogue
 * stays the IANA list and stored legacy values are normalized on read.
 */
const ZONES = Object.keys(ZONE_COUNTRY).sort();
const ZONE_SET = new Set(ZONES);

const RENAMED_ZONES: Record<string, string> = {
  "Africa/Asmera": "Africa/Asmara",
  "America/Godthab": "America/Nuuk",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
};

const BY_LAST_SEGMENT = new Map<string, string>();
for (const zone of ZONES) {
  const last = zone.split("/").pop() ?? zone;
  if (!BY_LAST_SEGMENT.has(last)) BY_LAST_SEGMENT.set(last, zone);
}

/** \`America/Indianapolis\` → \`America/Indiana/Indianapolis\`, \`Europe/Kiev\` → \`Europe/Kyiv\`. */
export function normalizeZoneId(zone: string): string {
  if (ZONE_SET.has(zone)) return zone;
  if (RENAMED_ZONES[zone]) return RENAMED_ZONES[zone];

  const last = zone.split("/").pop() ?? zone;
  return BY_LAST_SEGMENT.get(last) ?? zone;
}

const listCache = new Map<"en" | "ru", TimeZoneOption[]>();

export function listTimeZones(locale: "en" | "ru" = "en"): TimeZoneOption[] {
  const cached = listCache.get(locale);
  if (cached) return cached;

  const now = new Date();
  const options = ZONES.map((zone): TimeZoneOption | null => {
    const info = describeTimeZone(zone, locale, now);
    if (!info) return null;

    const countryCode: string | null = ZONE_COUNTRY[zone] ?? null;
    return {
      zone,
      countryCode,
      country: countryName(countryCode, locale),
      aliases: countryCode ? COUNTRY_ALIASES[countryCode] ?? [] : [],
      city: info.city,
      offset: info.offset,
      label: `${info.city} (${info.offset})`,
    };
  })
    .filter((option): option is TimeZoneOption => option !== null)
    .sort((a, b) => a.country.localeCompare(b.country, locale) || a.city.localeCompare(b.city, locale));

  listCache.set(locale, options);
  return options;
}

/** Resolves what the user typed - an id, a city or a label - to one zone. */
export function resolveTimeZone(
  input: string,
  options: TimeZoneOption[] = listTimeZones("en"),
): string | null {
  const query = input.trim().toLowerCase();
  if (!query) return null;

  const canonicalQuery = normalizeZoneId(input.trim()).toLowerCase();
  const byId = options.find((option) => option.zone.toLowerCase() === canonicalQuery);
  if (byId) return byId.zone;

  const exact = options.filter(
    (option) => option.label.toLowerCase() === query || option.city.toLowerCase() === query,
  );
  if (exact.length === 1) return exact[0].zone;

  const prefix = options.filter((option) => option.city.toLowerCase().startsWith(query));
  if (prefix.length === 1) return prefix[0].zone;

  // A country name (or its usual spelling) picks a zone only when unique.
  const byCountry = options.filter(
    (option) =>
      option.country.toLowerCase() === query ||
      option.aliases.some((alias) => alias.toLowerCase() === query),
  );
  return byCountry.length === 1 ? byCountry[0].zone : null;
}
