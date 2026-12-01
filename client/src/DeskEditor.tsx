import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CLOTHING_COLORS } from './appearance'
import {
  DESK_ITEMS, DESK_STATUSES, DESK_TOPS, MOOD_MAX, NOTE_MAX, PLATE_MAX, WALLPAPERS, limit, loadWallpaper,
  statusColor, validImageURL,
  type Desk, type DeskItem, type DeskNote, type DeskStyle,
} from './desks'
import { validGIFURL } from './gif'
import { send } from './network'
import './appearance.css'
import './desks.css'
import { DESK_PARTS, selectDeskPart, useDeskEditing } from './deskEditing'
import { useI18n } from './i18n'

function NoteList({ desk, canRemove }: { desk: Desk; canRemove: (note: DeskNote) => boolean }) {
  const { t, language } = useI18n()
  if (desk.notes.length === 0) return <p className="desk-empty">{t('No notes yet.')}</p>
  return <ul className="desk-note-list">
    {desk.notes.map(note => <li key={note.id}>
      <p>{note.text}</p>
      <small>{note.author} · {new Date(note.at).toLocaleString(language, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
      {canRemove(note) && <button type="button" aria-label={t('Remove note from {name}', { name: note.author })}
        onClick={() => send({ type: 'desk-note-remove', desk: desk.id, note: note.id })}>{t('Remove')}</button>}
    </li>)}
  </ul>
}

// Owner editor. It keeps a local copy so quick successive edits never build on a stale echo.
export function DeskEditor({ desk }: { desk: Desk }) {
  const { t } = useI18n()
  const part = useDeskEditing(s => s.part)
  const prefix = useId()
  const [style, setStyle] = useState<DeskStyle>(() => desk.style!)
  const [poster, setPoster] = useState(desk.style?.poster ?? '')
  const [posterError, setPosterError] = useState('')
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef(style)
  const [wallpaperURL, setWallpaperURL] = useState(desk.style?.wallpaperURL ?? '')
  const [wallpaperStatus, setWallpaperStatus] = useState<
    { kind: 'idle' | 'loading' | 'applied' } | { kind: 'error'; message: string }>({ kind: 'idle' })
  const [confirmRelease, setConfirmRelease] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => () => {
    // Flush a debounced text edit when the dialog closes.
    if (pending.current) {
      clearTimeout(pending.current)
      send({ type: 'desk-update', desk: desk.id, style: latest.current })
    }
  }, [desk.id])

  function update(change: Partial<DeskStyle>, debounce = false) {
    const next = { ...latest.current, ...change }
    latest.current = next
    setStyle(next)
    clearTimeout(pending.current)
    pending.current = undefined
    const commit = () => {
      pending.current = undefined
      send({ type: 'desk-update', desk: desk.id, style: { ...latest.current,
        plate: latest.current.plate.trim(), mood: latest.current.mood.trim() } })
    }
    if (debounce) pending.current = setTimeout(commit, 500)
    else commit()
  }
  function pinPoster(e: FormEvent) {
    e.preventDefault()
    const url = poster.trim()
    if (url && !validGIFURL(url)) {
      setPosterError('Use a direct HTTPS .gif link from Tenor, GIPHY, or Discord—not a share page.')
      return
    }
    setPosterError('')
    update({ poster: url })
  }
  // Test-load the image in this browser first, so a blocked link never reaches friends.
  async function applyWallpaper(e: FormEvent) {
    e.preventDefault()
    const url = wallpaperURL.trim()
    if (!validImageURL(url)) {
      setWallpaperStatus({ kind: 'error', message: 'Use a full https:// link to an image.' })
      return
    }
    setWallpaperStatus({ kind: 'loading' })
    try {
      await loadWallpaper(url)
    } catch {
      setWallpaperStatus({ kind: 'error', message: "This site doesn't allow embedding its images (or the link is broken). Try Imgur or Unsplash." })
      return
    }
    if (!mounted.current) return
    setWallpaperStatus({ kind: 'applied' })
    update({ wallpaperURL: url })
  }
  const palette = (key: 'chairColor' | 'lampColor' | 'keyboardColor', label: string) =>
    <fieldset className="appearance-palette"><legend>{t(label)}</legend>
      {CLOTHING_COLORS.map(color => <button key={color.value} type="button"
        aria-label={`${t(label)}: ${t(color.label)}`} title={t(color.label)} aria-pressed={style[key] === color.value}
        style={{ backgroundColor: color.value }} onClick={() => update({ [key]: color.value })} />)}
    </fieldset>
  const item = (slot: 0 | 1 | 2, label: string) =>
    <div className="appearance-select"><label htmlFor={`${prefix}-item${slot}`}>{t(label)}</label>
      <select id={`${prefix}-item${slot}`} value={style.items[slot]} onChange={e => {
        const items = [...style.items] as DeskStyle['items']
        items[slot] = e.target.value as DeskItem
        update({ items })
      }}>{DESK_ITEMS.map(({ id, label }) => <option key={id} value={id}>{t(label)}</option>)}</select>
    </div>

  return <section className="desk-editor" aria-label={t('Desk customization')}>
    <p className="desk-touch-intro">{t('Touch a + on your desk, or choose a part below.')}</p>
    <nav className="desk-part-list" aria-label={t('Desk parts')}>
      {DESK_PARTS.map(item => <button key={item.id} type="button" aria-pressed={part === item.id}
        aria-controls={`${prefix}-inspector`} onClick={() => selectDeskPart(item.id)}>{t(item.label)}</button>)}
    </nav>
    <div id={`${prefix}-inspector`}>
    <h3 className="desk-part-heading" aria-live="polite">{t(DESK_PARTS.find(item => item.id === part)?.label ?? '')}</h3>
    <div hidden={part !== 'details'}>
    <div className="desk-fields">
      <label htmlFor={`${prefix}-plate`}>{t('Name plate')}</label>
      <input id={`${prefix}-plate`} value={style.plate} placeholder={t('Your name ✨')}
        onChange={e => update({ plate: limit(e.target.value, PLATE_MAX) }, true)} />
      <label htmlFor={`${prefix}-mood`}>{t('Mood / now playing')}</label>
      <input id={`${prefix}-mood`} value={style.mood} placeholder={t('🎧 lo-fi beats')}
        onChange={e => update({ mood: limit(e.target.value, MOOD_MAX) }, true)} />
    </div>
    <fieldset className="desk-status"><legend>{t('Status light')}</legend>
      {DESK_STATUSES.map(s => <button key={s.id} type="button" aria-pressed={style.status === s.id}
        onClick={() => update({ status: s.id })}><span style={{ backgroundColor: s.color }} />{t(s.label)}</button>)}
    </fieldset>
    </div>
    <div hidden={part !== 'top'}>
    <fieldset className="appearance-palette desk-tops"><legend>{t('Desktop')}</legend>
      {DESK_TOPS.map(top => <button key={top.id} type="button" aria-label={t('Desktop: {name}', { name: t(top.label) })}
        title={t(top.label)} aria-pressed={style.top === top.id} style={{ backgroundColor: top.color }}
        onClick={() => update({ top: top.id })} />)}
    </fieldset>
    </div>
    <div hidden={part !== 'chair'}>{palette('chairColor', 'Chair color')}</div>
    <div hidden={part !== 'screen'}>
    <div className="appearance-selects">
      <div className="appearance-select"><label htmlFor={`${prefix}-wallpaper`}>{t('Preset wallpaper')}</label>
        <select id={`${prefix}-wallpaper`} value={style.wallpaper}
          onChange={e => update({ wallpaper: e.target.value as DeskStyle['wallpaper'] })}>
          {WALLPAPERS.map(({ id, label }) => <option key={id} value={id}>{t(label)}</option>)}
        </select>
      </div>
    </div>
    <form className="desk-poster-form" onSubmit={applyWallpaper}>
      <label htmlFor={`${prefix}-wallpaper-url`}>{t('Wallpaper image link')}</label>
      <div>
        <input id={`${prefix}-wallpaper-url`} maxLength={1500} value={wallpaperURL}
          placeholder="https://i.imgur.com/….jpg" aria-describedby={`${prefix}-wallpaper-status`}
          onChange={e => { setWallpaperURL(e.target.value); setWallpaperStatus({ kind: 'idle' }) }} />
        <button type="submit" disabled={wallpaperStatus.kind === 'loading' || !wallpaperURL.trim()}>{t('Apply')}</button>
        {style.wallpaperURL && <button type="button" onClick={() => {
          setWallpaperURL('')
          setWallpaperStatus({ kind: 'idle' })
          update({ wallpaperURL: '' })
        }}>{t('Remove')}</button>}
      </div>
      <p id={`${prefix}-wallpaper-status`} className={wallpaperStatus.kind === 'error' ? 'gif-error' : 'desk-hint'}
        role={wallpaperStatus.kind === 'error' ? 'alert' : 'status'}>
        {t(wallpaperStatus.kind === 'loading' ? 'Loading…'
          : wallpaperStatus.kind === 'error' ? wallpaperStatus.message
            : wallpaperStatus.kind === 'applied' ? 'Wallpaper applied.'
              : 'Any HTTPS image. Animated GIFs show a still frame; use the poster for animation. The preset shows if the image cannot load.')}
      </p>
    </form>
    </div>
    <div hidden={part !== 'lamp'}>
      {palette('lampColor', 'Lamp color')}
      <label className="appearance-backpack"><input type="checkbox" checked={style.lampOn}
        onChange={e => update({ lampOn: e.target.checked })} /> {t('Lamp on')}</label>
    </div>
    <div hidden={part !== 'keyboard'}>{palette('keyboardColor', 'Keyboard color')}</div>
    <div hidden={part !== 'items'}>
    <div className="appearance-selects">
      {item(0, 'Back left')}
      {item(1, 'Front left')}
      {item(2, 'Front right')}
    </div>
    </div>
    <div hidden={part !== 'poster'}>
    <form className="desk-poster-form" onSubmit={pinPoster}>
      <label htmlFor={`${prefix}-poster`}>{t('Poster GIF')}</label>
      <div>
        <input id={`${prefix}-poster`} maxLength={1500} value={poster} placeholder={t('Direct .gif link (empty to remove)')}
          onChange={e => { setPoster(e.target.value); setPosterError('') }} />
        <button type="submit">{t(poster.trim() ? 'Pin' : 'Remove')}</button>
      </div>
      {posterError && <p className="gif-error" role="alert">{t(posterError)}</p>}
    </form>
    </div>
    <div hidden={part !== 'details'}>
    <h3>{t('Notes from friends')}</h3>
    <NoteList desk={desk} canRemove={() => true} />
    {confirmRelease
      ? <div className="desk-release-confirm" role="group" aria-label={t('Confirm release')}>
        <p>{t('Release this desk? Its style and notes will be deleted.')}</p>
        <button type="button" className="desk-release" onClick={() => {
          if (pending.current) clearTimeout(pending.current)
          pending.current = undefined
          send({ type: 'desk-release', desk: desk.id })
        }}>{t('Yes, release my desk')}</button>
        <button type="button" onClick={() => setConfirmRelease(false)}>{t('Keep it')}</button>
      </div>
      : <button type="button" className="desk-release" onClick={() => setConfirmRelease(true)}>{t('Release desk')}</button>}
    </div>
    </div>
  </section>
}

export function DeskVisit({ desk }: { desk: Desk }) {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const [cooldown, setCooldown] = useState(false)
  useEffect(() => {
    if (!cooldown) return
    const timer = setTimeout(() => setCooldown(false), 5000)
    return () => clearTimeout(timer)
  }, [cooldown])
  const status = desk.style && desk.online ? DESK_STATUSES.find(s => s.id === desk.style!.status)?.label : 'Offline'
  function leave(e: FormEvent) {
    e.preventDefault()
    if (!text.trim() || cooldown) return
    send({ type: 'desk-note', desk: desk.id, text: text.trim() })
    setText('')
    setCooldown(true)
  }
  return <section className="desk-visit" aria-label={t("{name}'s desk", { name: desk.ownerName })}>
    <p className="desk-visit-status"><span style={{ backgroundColor: statusColor(desk) }} />{t(status ?? '')}
      {desk.style?.mood && <> · <i>{desk.style.mood}</i></>}</p>
    <NoteList desk={desk} canRemove={note => note.yours} />
    <form className="desk-note-form" onSubmit={leave}>
      <label htmlFor="desk-note-text">{t('Leave a sticky note')}</label>
      <textarea id="desk-note-text" maxLength={NOTE_MAX} rows={2} value={text}
        onChange={e => setText(limit(e.target.value, NOTE_MAX))} placeholder={t('Coffee later? ☕')} />
      <button type="submit" disabled={!text.trim() || cooldown}>{t(cooldown ? 'Sent' : 'Stick it')}</button>
    </form>
  </section>
}

// Seated at an unclaimed desk: claim it here (one desk per person).
export function DeskFree({ desk, hasDesk }: { desk: Desk; hasDesk: boolean }) {
  const { t } = useI18n()
  return <section className="desk-visit" aria-label={t('Free desk')}>
    {hasDesk
      ? <p className="desk-empty">{t('You already have a desk. Release it first to move here.')}</p>
      : <>
        <p className="desk-empty">{t('Nobody owns this desk yet. Make it yours: colors, wallpaper, plate, and props.')}</p>
        <button type="button" className="primary" onClick={() => send({ type: 'desk-claim', desk: desk.id })}>{t('Claim this desk')}</button>
      </>}
  </section>
}
