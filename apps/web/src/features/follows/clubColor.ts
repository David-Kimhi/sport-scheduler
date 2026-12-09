import { useEffect, useState } from "react";
import { logoUrl } from "../../shared/utils/logo.utils";

/**
 * A club's colour, read from its crest: the most common strongly coloured pixel
 * hue. We have no colour data yet, and crests carry the club colours.
 * Cached per team in memory and localStorage.
 */

export interface ClubColor { bg: string; fg: string }

const FALLBACK: ClubColor = { bg: "#33414D", fg: "#FFFFFF" };

/** Known club colours (api-sports team ids). Crests mislead for some, e.g. gold trims. */
const W = "#FFFFFF", INK = "#14202B";
const KNOWN: Record<number, ClubColor> = {
  // England
  33: { bg: "#DA291C", fg: W }, 34: { bg: "#241F20", fg: W }, 40: { bg: "#C8102E", fg: W }, 42: { bg: "#EF0107", fg: W },
  47: { bg: "#132257", fg: W }, 49: { bg: "#034694", fg: W }, 50: { bg: "#6CABDD", fg: INK }, 66: { bg: "#670E36", fg: W },
  // Spain
  529: { bg: "#A50044", fg: W }, 530: { bg: "#CB3524", fg: W }, 531: { bg: "#EE2523", fg: W }, 532: { bg: "#EE7814", fg: W },
  536: { bg: "#D4021D", fg: W }, 541: { bg: "#3D195B", fg: W },
  // Germany, Italy, France, Netherlands, Portugal
  157: { bg: "#DC052D", fg: W }, 165: { bg: "#FDE100", fg: INK }, 489: { bg: "#FB090B", fg: W }, 492: { bg: "#12A0D7", fg: W },
  496: { bg: "#111111", fg: W }, 497: { bg: "#8E1F2F", fg: W }, 505: { bg: "#0068A8", fg: W }, 85: { bg: "#004170", fg: W },
  194: { bg: "#D2122E", fg: W }, 211: { bg: "#E30613", fg: W }, 212: { bg: "#00428C", fg: W }, 228: { bg: "#008057", fg: W },
  // Israel
  604: { bg: "#FFD200", fg: "#10264A" }, 657: { bg: "#F2C200", fg: "#111111" }, 4195: { bg: "#0B7A3E", fg: W },
  563: { bg: "#D0202E", fg: W }, 4501: { bg: "#C8102E", fg: W }, 2253: { bg: "#D71920", fg: W },
};
const CACHE_KEY = "ss.clubColors.v1";
const memory = new Map<number, ClubColor>(Object.entries(readCache()).map(([k, v]) => [Number(k), v]));
const pending = new Map<number, Promise<ClubColor>>();

function readCache(): Record<string, ClubColor> {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}"); } catch { return {}; }
}

function remember(id: number, c: ClubColor) {
  memory.set(id, c);
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(memory))); } catch { /* full */ }
}

const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Dark text on light colours (yellows), white on the rest. */
function textOn(r: number, g: number, b: number) {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? "#14202B" : "#FFFFFF";
}

function dominant(img: HTMLImageElement): ClubColor {
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return FALLBACK;
  ctx.drawImage(img, 0, 0, size, size);
  const px = ctx.getImageData(0, 0, size, size).data;

  // Bucket by hue (24 buckets); only opaque, saturated, not-too-dark pixels count.
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let opaque = 0;
  const dark = { n: 0, r: 0, g: 0, b: 0 };
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
    if (a < 200) continue;
    opaque++;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    if (max < 50 || sat < 0.35) {
      if (max < 90 && max >= 15) { dark.n++; dark.r += r; dark.g += g; dark.b += b; }
      continue;
    }
    let h = 0;
    const d = max - min;
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    const key = Math.floor((((h * 60) + 360) % 360) / 15);
    const bk = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bk.n++; bk.r += r; bk.g += g; bk.b += b;
    buckets.set(key, bk);
  }
  const best = [...buckets.values()].sort((a, b) => b.n - a.n)[0];
  // A crest that is mostly black/navy and white: use its dark colour.
  if (!best || best.n < opaque * 0.06) {
    if (dark.n > opaque * 0.1) {
      const [r, g, b] = [dark.r / dark.n, dark.g / dark.n, dark.b / dark.n];
      return { bg: hex(r, g, b), fg: "#FFFFFF" };
    }
    return FALLBACK;
  }
  const [r, g, b] = [best.r / best.n, best.g / best.n, best.b / best.n];
  return { bg: hex(r, g, b), fg: textOn(r, g, b) };
}

function load(id: number): Promise<ClubColor> {
  let p = pending.get(id);
  if (!p) {
    p = new Promise<ClubColor>((resolve) => {
      const img = new Image();
      img.onload = () => {
        let c = FALLBACK;
        try { c = dominant(img); } catch { /* tainted canvas etc. */ }
        remember(id, c);
        resolve(c);
      };
      img.onerror = () => resolve(FALLBACK);
      img.src = logoUrl("team", id);
    });
    pending.set(id, p);
  }
  return p;
}

export function useClubColor(teamId: number): ClubColor {
  const [color, setColor] = useState<ClubColor>(() => KNOWN[teamId] ?? memory.get(teamId) ?? FALLBACK);
  useEffect(() => {
    const known = KNOWN[teamId] ?? memory.get(teamId);
    if (known) { setColor(known); return; }
    let alive = true;
    void load(teamId).then((c) => alive && setColor(c));
    return () => { alive = false; };
  }, [teamId]);
  return color;
}
