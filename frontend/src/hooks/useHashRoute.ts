import { useCallback, useEffect, useState } from 'react'
import { VIEWS, type ViewKey } from '../constants'

/**
 * 轻量 hash 路由。
 * 沿用旧版的 `#lessons` 形式（而不是 `#/lessons`），已有书签与部署方式都不需要改。
 */
export function useHashRoute(): [ViewKey, (v: ViewKey) => void] {
  const read = (): ViewKey => {
    const raw = window.location.hash.replace(/^#\/?/, '')
    return (VIEWS as readonly string[]).includes(raw) ? (raw as ViewKey) : 'overview'
  }

  const [view, setView] = useState<ViewKey>(read)

  useEffect(() => {
    const onHash = () => setView(read())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const navigate = useCallback((v: ViewKey) => {
    setView(v)
    if (window.location.hash !== '#' + v) {
      window.history.replaceState(null, '', '#' + v)
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  return [view, navigate]
}
