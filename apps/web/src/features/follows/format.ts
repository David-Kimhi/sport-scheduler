const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

/** "Sat 12 Dec" and "20:30" in the viewer's locale and time zone. */
export const gameDay = (iso: string) => dayFmt.format(new Date(iso));
export const gameTime = (iso: string) => timeFmt.format(new Date(iso));
