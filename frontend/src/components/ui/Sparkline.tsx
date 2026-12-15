/** 技术大类的掌握度走势小图 */
export function Sparkline({ history }: { history: Array<{ level: number }> }) {
  if (!history.length) return null

  const pts = history
    .map((h, i) => {
      const x = history.length === 1 ? 39 : 3 + i * (72 / (history.length - 1))
      const y = 20 - (h.level / 5) * 16
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  const last = history[history.length - 1]
  const lx = history.length === 1 ? 39 : 75
  const ly = 20 - (last.level / 5) * 16

  return (
    <svg className="spark" viewBox="0 0 78 22" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1="20" x2="78" y2="20" stroke="#e0d8c1" strokeWidth="1" />
      {history.length > 1 && (
        <polyline points={pts} fill="none" stroke="#1f6b43" strokeWidth="1.6" strokeLinejoin="round" />
      )}
      <circle cx={lx} cy={ly.toFixed(1)} r="2.4" fill="#b18b3f" />
    </svg>
  )
}
