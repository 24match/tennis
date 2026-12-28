import { MonthlyBars, MonthlyPanel } from './MonthlyChart'
import { monthlyExpenses, type Expense } from '../utils/expenses'
import { fromCents, money } from '../utils/format'

const price = (cents: number) => money(fromCents(cents))

export function MonthlyExpenses({ entries, undated }: { entries: Expense[]; undated: number }) {
  return (
    <MonthlyPanel title="每月花费" entries={entries}>
      {({ start, end, custom }) => {
        const data = monthlyExpenses(entries, start, end)
        return (
          <>
            {undated > 0 && <p className="hint">另有 {price(undated)} 历史充值待补日期，已计入累计花费。请在「学时账户」中补录后查看月度统计。</p>}
            <div className="monthly-total">{custom ? '区间合计' : '全年合计'} <strong>{price(data.total)}</strong></div>
            <MonthlyBars
              key={start + end}
              months={data.months}
              value={(m) => m.total}
              format={price}
              detail={(month, label) => (
                <>
                  <strong>{label}合计 {price(month.total)}</strong>
                  <span>场地 {price(month.booking)}</span>
                  <span>学时充值 {price(month.hours)}</span>
                  <span>装备 {price(month.equipment)}</span>
                </>
              )}
            />
            <p className="hint" style={{ marginBottom: 0 }}>
              点击月份查看明细。日期筛选包含首尾两天。学时按充值日期、装备按购买日期、场地按打球日期统计，已取消的场地记录不计入。
            </p>
          </>
        )
      }}
    </MonthlyPanel>
  )
}
