import type { ReactNode } from 'react'
import { navigate } from '../lib/router'
import { Icon } from './Icon'
import { t } from '../lib/i18n'

/** Header of the main tab screens: a title, then search and settings. */
export function TopBar({ children }: { children: ReactNode }) {
  return (
    <header className="topbar">
      <div className="brand">{children}</div>
      <button className="icon-button" aria-label={t('بحث')} onClick={() => navigate('search')}>
        <Icon name="search" />
      </button>
      <button className="icon-button" aria-label={t('الإعدادات')} onClick={() => navigate('settings')}>
        <Icon name="settings" />
      </button>
    </header>
  )
}
