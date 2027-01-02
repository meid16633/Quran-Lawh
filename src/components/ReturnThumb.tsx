import { MushafPage } from './MushafPage'
import { Icon } from './Icon'
import { arabicDigits } from '../lib/quran'
import { t } from '../lib/i18n'

const NONE: Set<string> = new Set()

interface Props {
  page: number
  /** With the tools showing, the page itself is shown small; otherwise only a slim tab on the edge. */
  open: boolean
  printed: boolean
  onBack: () => void
  onDismiss: () => void
}

/** The way back to the page the reader came from: a small copy of it at the side of the page. */
export function ReturnThumb({ page, open, printed, onBack, onDismiss }: Props) {
  return (
    <div className={'return-thumb' + (open ? ' open' : '')} onClick={(e) => e.stopPropagation()}>
      <button className="return-card" aria-label={t('ارجع إلى صفحة {0}', arabicDigits(page))} onClick={onBack}>
        {open && (
          <span className="return-mini" aria-hidden="true">
            <span className="return-mini-page">
              <MushafPage
                page={page}
                offset={0}
                mini
                mode="off"
                printed={printed}
                tajweed={null}
                mistakes={{}}
                showMistakes={false}
                mark={null}
                noted={{}}
                wirdEnds={false}
                selected={null}
                playing={null}
                revealed={NONE}
                marks={NONE}
                actions={null}
              />
            </span>
          </span>
        )}
        <span className="return-label">
          <Icon name="chevronRight" size={14} />
          {open ? t('رجوع لصفحة {0}', arabicDigits(page)) : t('رجوع إلى ص {0}', arabicDigits(page))}
        </span>
      </button>
      {open && (
        <button className="return-dismiss" aria-label={t('إخفاء')} onClick={onDismiss}>
          <Icon name="close" size={14} />
        </button>
      )}
    </div>
  )
}
