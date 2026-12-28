export function monthBuckets<T>(start: string, end: string, empty: (key: string) => T) {
  const months = new Map<string, T>()
  // 常规范围补齐空月份。超长范围只展示有记录的月份。
  const ordinal = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1
  const first = ordinal(start)
  const last = ordinal(end)
  if (last - first < 120) {
    for (let i = first; i <= last; i++) {
      const key = String(Math.floor(i / 12)).padStart(4, '0') + '-' + String(i % 12 + 1).padStart(2, '0')
      months.set(key, empty(key))
    }
  }
  return months
}
