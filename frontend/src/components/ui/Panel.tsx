import { Icon, type IconName } from './Icon'
import type { CSSProperties, ReactNode } from 'react'

/** 通用面板：标题 + 可选徽标 + 可选右上角操作 */
export function Panel({
  title,
  icon,
  badge,
  actions,
  className = '',
  style,
  children,
}: {
  title: string
  icon: IconName
  badge?: ReactNode
  actions?: ReactNode
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <div className={`panel ${className}`.trim()} style={style}>
      <div className="panel-head">
        <h3><Icon name={icon} size={19} />{title}</h3>
        {badge}
        {actions}
      </div>
      {children}
    </div>
  )
}
