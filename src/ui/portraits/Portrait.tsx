import type { ReactNode } from 'react';

interface PortraitProps {
  id: string;
  accent: string;
  className?: string;
}

/** Original SVG portraits; no external image assets. */
export function Portrait({ id, accent, className }: PortraitProps) {
  const art = portraits[id] ?? fallback;
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={`${id} portrait`}>
      <defs>
        <radialGradient id={`bg-${id}`} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.35" />
          <stop offset="100%" stopColor="#0b0d18" stopOpacity="1" />
        </radialGradient>
        <clipPath id={`clip-${id}`}>
          <rect width="120" height="120" rx="14" />
        </clipPath>
      </defs>
      <g clipPath={`url(#clip-${id})`}>
        <rect width="120" height="120" fill={`url(#bg-${id})`} />
        {art(accent)}
      </g>
      <rect x="1" y="1" width="118" height="118" rx="13" fill="none" stroke={accent} strokeOpacity="0.6" strokeWidth="2" />
    </svg>
  );
}

const portraits: Record<string, (accent: string) => ReactNode> = {
  // Ren: wind-swept undercut, bandaged brow, seal mark on the cheek.
  ren: (accent) => (
    <>
      <path d="M22 120 Q26 92 46 86 L74 86 Q94 92 98 120 Z" fill="#1b2038" />
      <path d="M50 86 L60 98 L70 86 Z" fill={accent} opacity="0.85" />
      <path d="M40 52 Q40 84 60 90 Q80 84 80 52 Q80 34 60 34 Q40 34 40 52 Z" fill="#e9c9a8" />
      <path d="M34 54 Q30 24 62 20 Q78 18 92 30 Q82 30 78 36 Q88 40 86 56 Q80 44 70 42 Q56 46 44 40 Q38 44 38 58 Z" fill="#2a2f52" />
      <path d="M62 20 Q78 18 92 30 Q80 28 72 31 Z" fill={accent} opacity="0.8" />
      <rect x="41" y="46" width="38" height="5" rx="2" fill="#f3f1ea" opacity="0.9" />
      <path d="M46 60 L56 62" stroke="#1b2038" strokeWidth="3" strokeLinecap="round" />
      <path d="M64 62 L74 60" stroke="#1b2038" strokeWidth="3" strokeLinecap="round" />
      <path d="M54 76 Q60 79 67 75" stroke="#7a4a3a" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M70 66 l5 3 l-5 3 l-5 -3 Z" fill="none" stroke={accent} strokeWidth="1.5" />
    </>
  ),
  // Pyre: a cracked basalt mask with ember seams and a crown of jagged horns.
  pyre: (accent) => (
    <>
      <path d="M14 120 Q20 88 44 84 L76 84 Q100 88 106 120 Z" fill="#17131a" />
      <path d="M30 40 L22 10 L42 30 Z M90 40 L98 10 L78 30 Z M52 28 L60 6 L68 28 Z" fill="#2a2126" stroke={accent} strokeWidth="1.5" />
      <path d="M32 44 Q32 26 60 26 Q88 26 88 44 L84 76 Q72 94 60 94 Q48 94 36 76 Z" fill="#2a2126" />
      <path d="M60 26 L56 44 L64 56 L58 70 L60 94" stroke={accent} strokeWidth="2" fill="none" />
      <path d="M36 60 L48 64 M84 60 L72 64" stroke={accent} strokeWidth="1.5" opacity="0.7" />
      <path d="M40 48 L54 54 L42 58 Z" fill={accent} />
      <path d="M80 48 L66 54 L78 58 Z" fill={accent} />
      <path d="M46 78 L52 74 L56 79 L60 74 L64 79 L68 74 L74 78 L68 84 L52 84 Z" fill="#0b0d18" stroke={accent} strokeWidth="1.2" />
      <circle cx="26" cy="70" r="2" fill={accent} opacity="0.8" />
      <circle cx="96" cy="58" r="1.5" fill={accent} opacity="0.6" />
      <circle cx="18" cy="46" r="1.2" fill={accent} opacity="0.5" />
    </>
  ),
  // Victor: cropped silver hair, dark skin, high collar, a scar through one brow.
  victor: (accent) => (
    <>
      <path d="M18 120 Q24 90 46 86 L74 86 Q96 90 102 120 Z" fill="#20242f" />
      <path d="M44 84 L44 98 L60 106 L76 98 L76 84 Z" fill="#2c3242" stroke={accent} strokeWidth="1.5" />
      <path d="M40 54 Q40 84 60 90 Q80 84 80 54 Q80 34 60 34 Q40 34 40 54 Z" fill="#8a5a3c" />
      <path d="M38 50 Q38 28 60 28 Q82 28 82 50 Q76 40 60 39 Q44 40 38 50 Z" fill="#cfd4dc" />
      <path d="M45 57 L56 57" stroke="#1a1410" strokeWidth="3" strokeLinecap="round" />
      <path d="M64 57 L75 57" stroke="#1a1410" strokeWidth="3" strokeLinecap="round" />
      <path d="M71 47 L67 66" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M52 76 L68 76" stroke="#3d2618" strokeWidth="2" strokeLinecap="round" />
      <path d="M92 22 L98 50" stroke={accent} strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      <path d="M89 50 L101 48" stroke="#cfd4dc" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // Mira: long teal hair with a side braid, calm closed eyes, a spirit wisp at the shoulder.
  mira: (accent) => (
    <>
      <path d="M32 46 Q28 96 38 120 L82 120 Q92 96 88 46 Q84 24 60 24 Q36 24 32 46 Z" fill="#1d4a4f" />
      <path d="M24 120 Q28 94 46 88 L74 88 Q92 94 96 120 Z" fill="#232a44" />
      <path d="M41 54 Q41 84 60 90 Q79 84 79 54 Q79 36 60 36 Q41 36 41 54 Z" fill="#f0d5bd" />
      <path d="M40 52 Q44 32 62 32 Q80 34 80 54 Q72 42 58 42 Q48 44 40 52 Z" fill="#256068" />
      <path d="M82 58 q5 8 0 16 q-5 8 0 16 q5 8 0 14" stroke={accent} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M46 60 Q51 64 56 60" stroke="#3a2a2a" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M64 60 Q69 64 74 60" stroke="#3a2a2a" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M55 76 Q60 79 65 76" stroke="#a8645a" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M18 78 Q10 66 20 58 Q30 62 26 72 Q24 78 18 78 Z" fill={accent} opacity="0.75" />
      <circle cx="19" cy="67" r="1.6" fill="#0b0d18" />
      <circle cx="24" cy="68" r="1.6" fill="#0b0d18" />
    </>
  ),
  // Kael: slicked-back dark hair, a high collar, one eye covered by a glowing lens.
  kael: (accent) => (
    <>
      <path d="M18 120 Q22 90 44 84 L76 84 Q98 90 102 120 Z" fill="#141c28" />
      <path d="M42 84 L46 70 L60 80 L74 70 L78 84 L60 100 Z" fill="#1d2a3a" stroke={accent} strokeWidth="1.2" />
      <path d="M41 54 Q41 84 60 90 Q79 84 79 54 Q79 34 60 34 Q41 34 41 54 Z" fill="#c9a27e" />
      <path d="M36 52 Q34 24 60 22 Q86 24 84 52 Q80 38 66 36 Q50 34 40 42 Z" fill="#161a24" />
      <path d="M44 30 Q60 20 78 30" stroke="#2c3446" strokeWidth="2" fill="none" />
      <circle cx="70" cy="58" r="7" fill="#0b0d18" stroke={accent} strokeWidth="2" />
      <circle cx="70" cy="58" r="3" fill={accent} />
      <path d="M77 58 L84 54" stroke={accent} strokeWidth="1.5" />
      <path d="M45 58 L56 59" stroke="#161a24" strokeWidth="3" strokeLinecap="round" />
      <path d="M53 76 L67 76" stroke="#6a4a3a" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // Soren: short wind-swept pale hair, a hooded cloak, and his spirit spark drifting at his shoulder.
  iris: (accent) => (
    <>
      <path d="M14 120 Q18 86 42 82 L78 82 Q102 86 106 120 Z" fill="#2a1d40" />
      <path d="M30 62 Q26 26 60 22 Q94 26 90 62 Q92 80 82 88 L38 88 Q28 80 30 62 Z" fill="#3b2a55" />
      <path d="M42 56 Q42 84 60 90 Q78 84 78 56 Q78 38 60 38 Q42 38 42 56 Z" fill="#f0d9c8" />
      <path d="M41 56 Q36 32 60 30 Q84 32 79 56 L74 44 L68 50 L62 42 L55 50 L49 43 L45 52 Z" fill="#e9e4f5" />
      <path d="M46 55 L52 53 M66 53 L73 55" stroke="#2a1d40" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="52" cy="62" rx="3" ry="4" fill="#2a1d40" />
      <ellipse cx="69" cy="62" rx="3" ry="4" fill="#2a1d40" />
      <circle cx="53" cy="61" r="1" fill={accent} />
      <circle cx="70" cy="61" r="1" fill={accent} />
      <path d="M55 78 L66 78" stroke="#8a5a5a" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="98" cy="48" r="9" fill={accent} opacity="0.25" />
      <path d="M98 38 L101 46 L109 48 L101 51 L98 59 L95 51 L87 48 L95 46 Z" fill={accent} />
      <circle cx="98" cy="48" r="2.5" fill="#fff" />
    </>
  ),
  // Ashe: a blind master. Close-cropped grey hair, a scar across both closed eyes, a high dark collar.
  ashe: (accent) => (
    <>
      <path d="M12 120 Q18 88 42 84 L78 84 Q102 88 108 120 Z" fill="#20242e" />
      <path d="M44 84 L60 100 L76 84 L72 78 L48 78 Z" fill="#2c323f" />
      <path d="M41 56 Q41 86 60 92 Q79 86 79 56 Q79 34 60 34 Q41 34 41 56 Z" fill="#b98a66" />
      <path d="M40 54 Q38 30 60 28 Q82 30 80 54 Q76 40 60 38 Q44 40 40 54 Z" fill="#8a8f9c" />
      <path d="M46 62 Q52 65 57 62 M63 62 Q68 65 74 62" stroke="#3a2a22" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M42 57 L78 66" stroke="#e7c3a8" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
      <path d="M54 79 L66 79" stroke="#6a4636" strokeWidth="2" strokeLinecap="round" />
      <circle cx="24" cy="46" r="7" fill={accent} opacity="0.9" />
      <circle cx="98" cy="38" r="5" fill="#ff5d73" opacity="0.9" />
      <circle cx="100" cy="62" r="4" fill="#ffe23b" opacity="0.9" />
    </>
  ),
  // Vesper: a smooth, shifting pale form with mismatched eyes that never sit still.
  vesper: (accent) => (
    <>
      <path d="M10 120 Q22 84 40 88 Q52 96 60 86 Q72 94 84 86 Q104 88 110 120 Z" fill="#2a2440" />
      <path d="M34 50 Q28 26 52 22 Q70 16 84 34 Q96 50 84 72 Q78 92 58 92 Q36 90 34 68 Q30 60 34 50 Z" fill="#d9d2e6" />
      <path d="M84 34 Q100 28 98 44 Q94 50 88 46 Z" fill="#d9d2e6" />
      <path d="M36 70 Q24 74 28 86 Q36 88 40 80 Z" fill="#d9d2e6" />
      <ellipse cx="48" cy="48" rx="7" ry="9" fill="#0b0d18" />
      <circle cx="49" cy="49" r="3" fill={accent} />
      <ellipse cx="72" cy="56" rx="4" ry="5" fill="#0b0d18" />
      <circle cx="72" cy="56" r="1.8" fill={accent} />
      <ellipse cx="62" cy="34" rx="3" ry="2" fill="#0b0d18" />
      <circle cx="62" cy="34" r="1" fill={accent} />
      <path d="M46 74 Q58 82 74 72" stroke="#0b0d18" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="94" cy="44" r="1.5" fill={accent} />
    </>
  ),
};

const fallback = (accent: string) => (
  <>
    <circle cx="60" cy="50" r="22" fill="#1b2038" stroke={accent} strokeWidth="2" />
    <path d="M22 120 Q26 86 60 84 Q94 86 98 120 Z" fill="#1b2038" />
  </>
);
