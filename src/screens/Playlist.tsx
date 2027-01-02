import { useState } from 'react'
import { Icon } from '../components/Icon'
import { ReciterPicker } from '../components/ReciterPicker'
import { Sheet } from '../components/Sheet'
import { useQuran } from '../lib/context'
import { type PlaylistItem, player, playerSettings, playerState, playlist } from '../lib/player'
import { arabicDigits } from '../lib/quran'
import { reciterById } from '../lib/reciters'
import { back } from '../lib/router'
import { normalize } from '../lib/search'
import { useStore } from '../lib/store'
import { t } from '../lib/i18n'

/** Surahs to hear one after another, each with the reciter chosen for it. */
export function Playlist() {
  const q = useQuran()
  const list = useStore(playlist)
  const state = useStore(playerState)
  const settings = useStore(playerSettings)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)

  const update = (f: (l: PlaylistItem[]) => PlaylistItem[]) => playlist.set(f)
  const move = (k: number, d: -1 | 1) =>
    update((l) => {
      const j = k + d
      if (j < 0 || j >= l.length) return l
      const c = [...l]
      ;[c[k], c[j]] = [c[j], c[k]]
      return c
    })
  const playing = state.list !== null && state.status !== 'idle'

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-button" aria-label={t('رجوع')} onClick={back}>
          <Icon name="chevronRight" />
        </button>
        <h1 className="topbar-title">{t('قائمة التشغيل')}</h1>
      </header>
      <main className="content">
        <section className="card playlist-head">
          <p className="muted">
            {t('أضف السور التي تريد سماعها، لكل سورة قارئها، فتُتلى كلها متتالية. تعمل بدون إنترنت للسور التي حمّلتها.')}</p>
          <div className="button-row">
            <button className="button" disabled={!list.length} onClick={() => player.playList(q, 0)}>
              <Icon name="play" size={18} /> {t('تشغيل القائمة')}</button>
            <button className="button secondary" onClick={() => setAdding(true)}>
              {t('إضافة سورة')}</button>
            {list.length > 0 && (
              <button className="button ghost" onClick={() => update(() => [])}>
                {t('تفريغ')}</button>
            )}
          </div>
        </section>

        {!list.length ? (
          <p className="muted empty-note">{t('القائمة فارغة. ابدأ بإضافة سورة.')}</p>
        ) : (
          <ul className="list">
            {list.map((item, k) => {
              const now = playing && state.list === k
              return (
                <li key={`${k}-${item.surah}-${item.reciter}`} className={'row-with-action playlist-row' + (now ? ' now' : '')}>
                  <button className="row" onClick={() => player.playList(q, k)}>
                    <span className="badge">{now ? '▶' : arabicDigits(k + 1)}</span>
                    <span className="row-main">
                      <span className="row-title quran-font">{q.surahs[item.surah].name}</span>
                      <span className="row-sub">{reciterById(item.reciter).name}</span>
                    </span>
                  </button>
                  <button className="icon-button" aria-label={t('تغيير القارئ')} onClick={() => setEditing(k)}>
                    <Icon name="mic" size={18} />
                  </button>
                  <button className="icon-button" aria-label={t('تقديم')} disabled={k === 0} onClick={() => move(k, -1)}>
                    <Icon name="chevronUp" size={18} />
                  </button>
                  <button className="icon-button" aria-label={t('تأخير')} disabled={k === list.length - 1} onClick={() => move(k, 1)}>
                    <Icon name="chevronDown" size={18} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={t('حذف {0}', q.surahs[item.surah].name)}
                    onClick={() => update((l) => l.filter((_, j) => j !== k))}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </main>

      {adding && (
        <AddSurah
          reciter={settings.reciter}
          onAdd={(item) => update((l) => [...l, item])}
          onClose={() => setAdding(false)}
        />
      )}
      {editing !== null && list[editing] && (
        <Sheet title={t('قارئ {0}', q.surahs[list[editing].surah].name)} onClose={() => setEditing(null)}>
          <ReciterPicker
            value={list[editing].reciter}
            onChange={(reciter) => {
              update((l) => l.map((x, j) => (j === editing ? { ...x, reciter } : x)))
              setEditing(null)
            }}
          />
        </Sheet>
      )}
    </div>
  )
}

function AddSurah({
  reciter: initial,
  onAdd,
  onClose,
}: {
  reciter: string
  onAdd: (item: PlaylistItem) => void
  onClose: () => void
}) {
  const q = useQuran()
  const [reciter, setReciter] = useState(initial)
  const [query, setQuery] = useState('')
  const [added, setAdded] = useState<number[]>([])
  const [pickReciter, setPickReciter] = useState(false)
  const n = normalize(query)
  const shown = q.surahs
    .map((s, i) => ({ s, i }))
    .filter(({ s, i }) => !n || normalize(s.name).includes(n) || String(i + 1) === query.trim())

  return (
    <Sheet title={t('إضافة سورة')} onClose={onClose}>
      <button className="row reciter-choice" onClick={() => setPickReciter((v) => !v)}>
        <span className="row-main">
          <span className="row-sub">{t('بصوت')}</span>
          <span className="row-title">{reciterById(reciter).name}</span>
        </span>
        <span className="row-end">{pickReciter ? t('تم') : t('تغيير')}</span>
      </button>
      {pickReciter ? (
        <ReciterPicker
          value={reciter}
          onChange={(id) => {
            setReciter(id)
            setPickReciter(false)
          }}
        />
      ) : (
        <>
          <input
            className="input"
            placeholder={t('ابحث باسم السورة أو رقمها')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="list compact-list">
            {shown.map(({ s, i }) => (
              <li key={i}>
                <button
                  className="row"
                  onClick={() => {
                    onAdd({ surah: i, reciter })
                    setAdded((a) => [...a, i])
                  }}
                >
                  <span className="badge">{arabicDigits(i + 1)}</span>
                  <span className="row-main">
                    <span className="row-title quran-font">{s.name}</span>
                  </span>
                  <span className="row-end">{added.includes(i) ? t('أُضيفت ✓') : '+'}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
