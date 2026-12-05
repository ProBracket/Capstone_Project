/** Bud's picture, for whichever Bud the child picked (lib/buds.ts).
 * Decorative by default: the name is always written next to it.
 */
import type { BudId } from "@/lib/buds";

type Props = {
  bud: BudId;
  size?: number; // px; the drawing keeps its shape
};

const INK = "#2b2a27";

export default function BudAvatar({ bud, size = 48 }: Props) {
  return (
    <svg viewBox="0 0 200 220" width={size} height={size * 1.1} aria-hidden="true" className="shrink-0">
      {bud === "sprout" ? <Sprout /> : <Leaf />}
    </svg>
  );
}

/** A round seed with two leaves. */
function Sprout() {
  return (
    <>
      <path d="M100 74 C100 52 96 40 90 32" fill="none" stroke="#3f9a63" strokeWidth={4} strokeLinecap="round" />
      <path d="M92 36 C70 40 58 28 56 14 C76 10 90 20 92 36 Z" fill="#5fb37a" stroke={INK} strokeWidth={3.5} />
      <path d="M94 38 C110 26 128 26 140 34 C130 50 110 52 94 38 Z" fill="#7cc98f" stroke={INK} strokeWidth={3.5} />
      <path
        d="M100 72 C146 72 166 112 162 146 C158 182 132 200 100 200 C68 200 42 182 38 146 C34 112 54 72 100 72 Z"
        fill="#a7e0b5"
        stroke={INK}
        strokeWidth={4}
      />
      <path d="M136 92 C152 106 158 128 154 150 C150 172 136 188 118 194 C140 176 146 140 136 92 Z" fill="#8bd09c" />
      <Face eyeY={130} cheekY={150} mouthY={154} />
    </>
  );
}

/** One big leaf with a face in the middle. */
function Leaf() {
  return (
    <>
      <path d="M100 198 L100 214" fill="none" stroke="#3f9a63" strokeWidth={4} strokeLinecap="round" />
      <path
        d="M100 18 C150 40 172 92 164 136 C156 178 128 200 100 200 C72 200 44 178 36 136 C28 92 50 40 100 18 Z"
        fill="#4ea86c"
        stroke={INK}
        strokeWidth={4}
      />
      <path
        d="M100 30 L100 88 M100 70 L130 54 M100 70 L70 54"
        fill="none"
        stroke="#7cc98f"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <circle cx="100" cy="132" r="44" fill="#a7e0b5" />
      <Face eyeY={126} cheekY={144} mouthY={148} />
    </>
  );
}

/** Eyes, cheeks and smile, shared by every Bud. */
function Face({ eyeY, cheekY, mouthY }: { eyeY: number; cheekY: number; mouthY: number }) {
  return (
    <>
      <ellipse cx="83" cy={eyeY} rx="9" ry="11" fill={INK} />
      <ellipse cx="117" cy={eyeY} rx="9" ry="11" fill={INK} />
      <circle cx="86" cy={eyeY - 4} r="3" fill="#fff" />
      <circle cx="120" cy={eyeY - 4} r="3" fill="#fff" />
      <circle cx="69" cy={cheekY} r="8" fill="#f9a8b8" opacity={0.7} />
      <circle cx="131" cy={cheekY} r="8" fill="#f9a8b8" opacity={0.7} />
      <path
        d={`M88 ${mouthY} Q100 ${mouthY + 12} 112 ${mouthY}`}
        fill="none"
        stroke={INK}
        strokeWidth={4}
        strokeLinecap="round"
      />
    </>
  );
}
