import { useAppStore } from '../store/useAppStore'

/** 页脚：版本号与连接状态 */
export function Footer() {
  const online = useAppStore((s) => s.online)
  const appVersion = useAppStore((s) => s.appVersion)

  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <span>
          THE GRASS COURT NOTEBOOK · 网球课记{' '}
          <span className="footer-ver">{appVersion ? `· ${appVersion}` : ''}</span>
        </span>
        <span>{online ? '所有记录实时读写 PostgreSQL' : '未连接数据库 · 请启动 Go 服务'}</span>
      </div>
    </footer>
  )
}
