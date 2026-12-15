import type { ReactNode } from 'react'
import { VIEW_META, type ViewKey } from '../constants'

/** 页签标题区：英文小标 + 中文标题 + 说明 + 右侧主按钮 */
export function SectionHead({
  view,
  action,
}: {
  view: ViewKey
  action?: ReactNode
}) {
  const meta = VIEW_META[view]
  return (
    <div className="section-head">
      <div>
        <p className="eyebrow dark">{meta.eyebrow}</p>
        <h2>{meta.label}</h2>
        <p className="section-desc">{meta.desc}</p>
      </div>
      {action}
    </div>
  )
}
