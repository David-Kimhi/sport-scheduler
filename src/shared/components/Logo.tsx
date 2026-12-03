import { useState } from "react";
import { logoUrl, type LogoType } from "../utils/logo.utils";

interface LogoProps {
  type: LogoType;
  id: string | number;
  alt: string;
  className?: string;
}

/** A logo loaded on demand; renders nothing if that logo isn't on the server. */
export function Logo({ type, id, alt, className }: LogoProps) {
  const [missing, setMissing] = useState(false);
  if (missing) return null;
  return (
    <img
      src={logoUrl(type, id)}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setMissing(true)}
    />
  );
}
