import { useState } from "react";
import { logoUrl, type LogoType } from "../utils/logo.utils";

interface LogoProps {
  type: LogoType;
  id: string | number;
  alt: string;
  /** Shown as initials when there is no logo (api-sports has none for many small clubs). */
  name?: string;
  className?: string;
}

function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** A logo loaded on demand; falls back to the name's initials (or nothing) if missing. */
export function Logo({ type, id, alt, name, className }: LogoProps) {
  const src = logoUrl(type, id);
  // Remember which URL failed (not just "failed"), so a reused component that
  // gets another id tries again instead of staying blank.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === src) {
    if (!name) return null;
    return (
      <span
        role="img"
        aria-label={alt}
        className={`${className ?? ""} inline-flex items-center justify-center rounded-full bg-gray-200 text-gray-600 font-semibold leading-none select-none`}
        style={{ containerType: "size" }}
      >
        {/* sized from the badge (container units), so it fits a 20px chip and a 48px card */}
        <span style={{ fontSize: "38cqw" }}>{initials(name)}</span>
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
}
