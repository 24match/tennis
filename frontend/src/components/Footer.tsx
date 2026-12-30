import { useAppStore } from '../store/useAppStore'

export function Footer() {
  const appVersion = useAppStore((s) => s.appVersion)

  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <span>
          THE GRASS COURT NOTEBOOK · 网球课记{' '}
          <span className="footer-ver">{appVersion ? `· ${appVersion}` : ''}</span>
        </span>
      </div>
    </footer>
  )
}
