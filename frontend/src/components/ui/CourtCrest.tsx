/** 网球场徽记：两条弧线代表球场边线 */
export function CourtCrest({ ticks = false }: { ticks?: boolean }) {
  return (
    <svg viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle cx="48" cy="48" r="44" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="48" cy="48" r="38" stroke="currentColor" strokeWidth="0.7" opacity=".65" />
      <circle cx="48" cy="48" r="27" stroke="currentColor" strokeWidth="1.1" opacity=".9" />
      <path
        d="M31 22c11 8 11 44 0 52M65 22c-11 8-11 44 0 52"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {ticks && (
        <>
          <path d="M48 9v6M48 81v6" stroke="currentColor" strokeWidth="1.2" />
          <path d="M12 48h6M78 48h6" stroke="currentColor" strokeWidth="1.2" />
        </>
      )}
    </svg>
  )
}
