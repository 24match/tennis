import { test } from 'node:test'
import assert from 'node:assert/strict'
import { playWindow } from '../src/utils/adminStats.ts'

const day = (date, count = 1) => ({ date, count, minutes: count * 30, free: 1 })

test('按自然日补零，跨年聚合同日多条记录，排除未来和窗口外数据', () => {
  const stats = playWindow([
    day('2025-12-20', 50), day('2025-12-21', 2),
    day('2025-12-28'), day('2026-01-03'), day('2026-01-03'), day('2026-01-04', 50),
  ], '2026-01-03', 7)
  assert.deepEqual(stats.count.data, [1, 0, 0, 0, 0, 0, 2])
  assert.equal(stats.minutes.total, 90)
  assert.equal(stats.free.total, 3)
  assert.equal(stats.count.comparison, '+50%')
})

test('空数据、上期为零、持平、下降和闰日', () => {
  const stats = days => playWindow(days, '2024-03-01', 30).count
  assert.equal(stats([]).comparison, '无记录')
  assert.equal(stats([]).labels.at(-2), '02/29')
  assert.equal(stats([day('2024-02-29')]).comparison, '新增')
  assert.equal(stats([day('2024-01-31')]).comparison, '-100%')
  assert.equal(stats([day('2024-01-31'), day('2024-02-01')]).comparison, '持平')
  assert.equal(playWindow([], '2024-03-01', 90).free.data.length, 90)
})
