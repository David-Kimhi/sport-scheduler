const BASE = import.meta.env.BASE_URL || "/"; // usually "/"

export type LogoType = "country" | "league" | "team";

const norm = (id: string | number) =>
  String(id).toLowerCase().replace(/[^a-z0-9_-]/g, "");

/**
 * URL of a downloaded logo. Logos are plain files served by Caddy from
 * /logos (a folder on the server), loaded only when shown, instead of being
 * bundled into the site. Countries are SVG flags keyed by code, the rest PNG by id.
 */
export function logoUrl(type: LogoType, id: string | number) {
  const ext = type === "country" ? "svg" : "png";
  return `${BASE}logos/${type}/${norm(id)}.${ext}`;
}
