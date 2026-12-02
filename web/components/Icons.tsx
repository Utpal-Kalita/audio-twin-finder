// Authored icon set: 24px grid, 2.25 stroke, round caps.
import type { SVGProps } from 'react';

const base = (p: SVGProps<SVGSVGElement>) => ({
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.25,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p,
});

export const Logo = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 34 34" aria-hidden {...p}>
    <circle cx="12" cy="17" r="10" fill="var(--tangerine)" />
    <circle cx="22" cy="17" r="10" fill="var(--lilac)" style={{ mixBlendMode: 'multiply' }} />
    <path d="M10 17h14M20 13l4 4-4 4M14 13l-4 4 4 4" stroke="var(--ink)" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const ArrowRight = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const ArrowLeft = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
export const Swap = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 9h15M15 5l4 4-4 4M20 15H5M9 11l-4 4 4 4" /></svg>;
export const Note = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>;
export const Lock = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><rect x="4" y="11" width="16" height="10" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
export const EyeOff = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2.5 12 2.5 12S6 19 12 19a9.6 9.6 0 0 0 4-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;
export const Trash = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
export const Hourglass = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9" /></svg>;
export const Handshake = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M12 7 9 4H4v9l8 8 8-8V4h-5l-3 3Z" /><path d="m8 12 3 3 5-5" /></svg>;
export const Plus = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>;
export const Check = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
export const Tilde = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M5 13c2-3 4-3 7 0s5 3 7 0" /></svg>;
export const Alert = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.01" /></svg>;
export const Info = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5v.01" /></svg>;
export const Pin = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
export const Blob = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 160 160" aria-hidden {...p}><path fill="currentColor" d="M80 4c21 0 30 20 47 29s33 18 29 43-24 28-30 48-25 34-46 32-27-22-45-34S2 99 4 77s18-26 30-41S59 4 80 4Z" /></svg>
);
export const Cross = (p: SVGProps<SVGSVGElement>) => <svg {...base(p)}><path d="M7 7l10 10M17 7 7 17" /></svg>;
