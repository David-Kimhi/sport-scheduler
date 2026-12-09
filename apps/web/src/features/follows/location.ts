/**
 * The visitor's country, for "Popular in …" on Home. Only asked for when they
 * press "Use my location": the browser gives coordinates, BigDataCloud turns them
 * into a country, and the result stays in this browser (it is not sent to us).
 */

export interface Country { code: string; name: string }

const KEY = "ss.country.v1";

export function savedCountry(): Country | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.code === "string" && typeof v.name === "string" ? v : null;
  } catch {
    return null;
  }
}

function coords(): Promise<GeolocationCoordinates> {
  if (!("geolocation" in navigator)) return Promise.reject(new Error("This browser can't share its location"));
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(p.coords),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? "Location permission was refused" : "Couldn't get your location")),
      // A country needs no precision; a cached fix is fine.
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 24 * 3600_000 },
    ),
  );
}

/** Asks the browser for the location (it may prompt), then saves the country. */
export async function detectCountry(): Promise<Country> {
  const c = await coords();
  const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  url.searchParams.set("latitude", c.latitude.toFixed(2));
  url.searchParams.set("longitude", c.longitude.toFixed(2));
  url.searchParams.set("localityLanguage", "en");
  const res = await fetch(url);
  if (!res.ok) throw new Error("Couldn't look up your country");
  const d = await res.json();
  // Our football data splits the UK: England is GB-ENG, Scotland GB-SCT, and so on.
  const uk = d.countryCode === "GB" && typeof d.principalSubdivisionCode === "string";
  const country: Country = uk
    ? { code: d.principalSubdivisionCode, name: d.principalSubdivision }
    : { code: d.countryCode, name: d.countryName };
  if (!country.code) throw new Error("Couldn't look up your country");
  localStorage.setItem(KEY, JSON.stringify(country));
  return country;
}
