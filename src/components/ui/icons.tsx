/** Minimal inline icon set (stroke icons, 24px grid). Decorative unless a title is given. */
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { title?: string };
function Base({ title, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? "img" : undefined} {...rest}>
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}
export const IconHome = (p: P) => <Base {...p}><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></Base>;
export const IconSearch = (p: P) => <Base {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></Base>;
export const IconCompass = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></Base>;
export const IconRadar = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><path d="M12 12 18 6" /></Base>;
export const IconWallet = (p: P) => <Base {...p}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18M16 14.5h2" /></Base>;
export const IconCalc = (p: P) => <Base {...p}><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" /></Base>;
export const IconSpark = (p: P) => <Base {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></Base>;
export const IconCalendar = (p: P) => <Base {...p}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Base>;
export const IconUser = (p: P) => <Base {...p}><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></Base>;
export const IconPlane = (p: P) => <Base {...p}><path d="M10.5 13.5 3 11l1.5-1.5 8 .5 4-4.5c1-1 2.8-1.3 3.3-.8s.2 2.3-.8 3.3L14.5 12l.5 8-1.5 1.5-2.5-7.5L8 17l.5 2.5L7 21l-1.5-3.5L2 16l1.5-1.5 2.5.5z" /></Base>;
export const IconSwap = (p: P) => <Base {...p}><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" /></Base>;
export const IconShare = (p: P) => <Base {...p}><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6.5h14V13" /></Base>;
export const IconBookmark = (p: P) => <Base {...p}><path d="M6 3.5h12V21l-6-4-6 4z" /></Base>;
export const IconBell = (p: P) => <Base {...p}><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></Base>;
export const IconMore = (p: P) => <Base {...p}><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></Base>;
export const IconChevron = (p: P) => <Base {...p}><path d="m9 6 6 6-6 6" /></Base>;
export const IconClose = (p: P) => <Base {...p}><path d="M6 6l12 12M18 6 6 18" /></Base>;
export const IconCheck = (p: P) => <Base {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Base>;
export const IconInfo = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5h.01" /></Base>;
export const IconAlert = (p: P) => <Base {...p}><path d="M12 4 2.5 20h19z" /><path d="M12 10v4.5M12 17.5h.01" /></Base>;
export const IconGlobe = (p: P) => <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.8 3.5 5.8 3.5 9s-1 6.2-3.5 9c-2.5-2.8-3.5-5.8-3.5-9s1-6.2 3.5-9" /></Base>;
export const IconSettings = (p: P) => <Base {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 14H3.5a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10.2 3.4V3.5a2 2 0 1 1 4 0v-.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.1a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.4 1" /></Base>;
