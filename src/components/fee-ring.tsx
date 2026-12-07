/** Saffron "% paid" ring for the student portal (D-055, shared by overview and Fees page D-109). */
export function FeeRing({ share }: { share: number }) {
  const c = 2 * Math.PI * 42;
  return (
    <svg viewBox="0 0 100 100" className="size-32 shrink-0" role="img" aria-label={`${share}% of fees paid`}>
      <circle cx="50" cy="50" r="42" fill="none" stroke="var(--muted)" strokeWidth="10" />
      {share > 0 && <circle cx="50" cy="50" r="42" fill="none" stroke="var(--saffron)" strokeWidth="10" strokeLinecap="round"
        strokeDasharray={`${(share / 100) * c} ${c}`} transform="rotate(-90 50 50)" />}
      <text x="50" y="46" textAnchor="middle" dominantBaseline="central" fontSize="20" fontWeight="800" fill="currentColor">{share}%</text>
      <text x="50" y="64" textAnchor="middle" dominantBaseline="central" fontSize="9" fill="var(--muted-foreground)">paid</text>
    </svg>
  );
}
