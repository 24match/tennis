/** 掌握度小方块：1~5 格，最后一格在 gold 模式下为金色 */
export function Pips({ level, gold = false }: { level: number; gold?: boolean }) {
  const n = Number(level) || 0
  return (
    <span className="level-pips">
      {[1, 2, 3, 4, 5].map((i) => (
        <i
          key={i}
          className={`pip${i <= n ? ' on' : ''}${gold && i === 5 && i <= n ? ' gold' : ''}`}
        />
      ))}
    </span>
  )
}
