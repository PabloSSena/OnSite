import { useEffect, useRef, useState, type FormEvent } from 'react'
import Office, { useSeatHint, useSeatedDesk, type ViewMode } from './Office'
import { DeskEditor, DeskFree, DeskVisit } from './DeskEditor'
import Webcams, { WebcamSelfPreview } from './Webcams'
import { connect, send, useNetwork } from './network'
import { enableVoicePlayback, joinVoice, leaveVoice, toggleMicrophone, useVoice } from './voice'
import GIFPicker from './GIFPicker'
import { useInteraction } from './interaction'
import AppearanceEditor from './AppearanceEditor'
import { loadAppearance, saveAppearance, type Appearance } from './appearance'
import { useDeskEditing } from './deskEditing'
import PoolHUD from './PoolHUD'
import { closePool, usePool } from './pool'
import { useI18n } from './i18n'
import LanguagePicker from './LanguagePicker'

// Subscribes only to the hint store, which the render loop updates on change.
function InteractionPrompt() {
  const { t } = useI18n()
  const { prompt, holding } = useInteraction()
  if (!prompt && !holding) return null
  return <div className="interaction-prompt" role="status" aria-label={t('Interaction')}>
    {prompt && <span><kbd>E</kbd> {t(prompt)}</span>}
    {holding && <span><kbd>R</kbd> {t('Sip')} <span aria-hidden="true">·</span> <kbd>G</kbd> {t('Drop')}</span>}
  </div>
}

const labels = { offline: 'Offline', connecting: 'Connecting…', online: 'Live', reconnecting: 'Reconnecting… (room may be full)' }

export default function App() {
  const { t } = useI18n()
  const [name, setName] = useState(() => sessionStorage.getItem('office-name') ?? '')
  const [joined, setJoined] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('first-person')
  const poolOpen = usePool(s => s.open)
  const carryingCue = useNetwork(s => !!s.id && s.players[s.id]?.holding === 'cue')
  useEffect(() => { if (poolOpen) setViewMode('first-person') }, [poolOpen])
  useEffect(() => { if (!joined) closePool() }, [joined])
  const [menuOpen, setMenuOpen] = useState(false)
  const [appearance, setAppearance] = useState(loadAppearance)
  const [editingAppearance, setEditingAppearance] = useState(false)
  const appearanceRef = useRef(appearance)
  const customization = useRef<HTMLDialogElement>(null)
  const { status, players } = useNetwork()
  const voice = useVoice()
  const seatHint = useSeatHint(s => s.hint)
  const hintDesk = useSeatHint(s => s.desk)
  const seatedDesk = useSeatedDesk(s => s.desk)
  const desks = useNetwork(s => s.desks)
  const myDesk = useNetwork(s => s.myDesk)
  // Sitting in a desk chair opens that desk's panel; Done/Esc closes it while you stay seated.
  const [deskPanel, setDeskPanel] = useState<number | null>(null)
  const deskDialog = useRef<HTMLDialogElement>(null)
  const panelDesk = deskPanel === null ? undefined : desks.find(d => d.id === deskPanel)
  const panelMode = !panelDesk ? null : !panelDesk.style ? 'free' : panelDesk.id === myDesk ? 'edit' : 'visit'
  useEffect(() => {
    useDeskEditing.setState({ desk: panelMode === 'edit' ? deskPanel : null, part: 'top' })
    return () => { useDeskEditing.setState({ desk: null }) }
  }, [deskPanel, panelMode])

  useEffect(() => {
    if (seatedDesk === null) {
      deskDialog.current?.close() // Standing up closes the panel.
      return
    }
    if (document.pointerLockElement) document.exitPointerLock()
    setMenuOpen(false)
    setDeskPanel(seatedDesk)
  }, [seatedDesk])
  useEffect(() => {
    // Non-modal, so the desk stays visible (and live) beside the panel.
    if (deskPanel === null) return
    if (!deskDialog.current?.open) deskDialog.current?.show()
    const escape = (e: KeyboardEvent) => {
      if (e.code === 'Escape') deskDialog.current?.close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [deskPanel])
  const hinted = hintDesk === null ? undefined : desks.find(d => d.id === hintDesk)
  const seatPrompt = !seatHint ? '' : seatHint === 'stand' ? t('Press E to stand up')
    : !hinted ? t('Press E to sit')
      : !hinted.style ? (myDesk === null ? t('Press E to sit and claim this desk') : t('Press E to sit'))
        : hinted.id === myDesk ? t('Press E to sit at your desk') : t("Press E to sit at {name}'s desk", { name: hinted.ownerName })

  useEffect(() => {
    if (joined) return connect(name, () => appearanceRef.current)
  }, [joined, name])

  function changeAppearance(next: Appearance) {
    appearanceRef.current = next
    setAppearance(next)
    saveAppearance(next)
    if (joined) send({ type: 'appearance', appearance: next })
  }

  function enter(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    sessionStorage.setItem('office-name', trimmed)
    setName(trimmed)
    setMenuOpen(false)
    setJoined(true)
  }

  return (
    <main>
      {joined && <Office viewMode={viewMode} focusDesk={deskPanel} />}
      {joined && <>
      <aside className="game-menu" aria-label={t('Game controls')}>
        <button className="menu-toggle" aria-expanded={menuOpen} aria-controls="game-controls"
          title={t(labels[status])} onClick={() => setMenuOpen(open => !open)}>
          <span aria-hidden="true" className={status === 'online' ? 'live' : ''}>●</span> {t('Menu')}
        </button>
        <div id="game-controls" className="game-menu-panel panel" hidden={!menuOpen}>
        <LanguagePicker />
        <div className="presence" role="status">{t(labels[status])} <span className="count">{t('{count}/10 people', { count: Object.keys(players).length })}</span></div>
        <div className="game-actions">
          <button aria-pressed={viewMode === 'first-person'} disabled={poolOpen}
            onClick={() => setViewMode(viewMode === 'third-person' ? 'first-person' : 'third-person')}>{t('First-person view')}</button>
          <button onClick={() => {
            closePool()
            if (document.pointerLockElement) document.exitPointerLock()
            setEditingAppearance(true)
            customization.current?.showModal()
          }}>{t('Customize character')}</button>
          <button onClick={() => { setMenuOpen(false); setJoined(false) }}>{t('Leave')}</button>
        </div>
      <section className="voice" aria-label={t('Voice chat')}>
        <div className="voice-status" role="status">{voice.status === 'off' ? t('Voice: off')
          : voice.status === 'requesting' ? t('Requesting microphone…')
            : t('Voice: {count} connected · {mic}', { count: voice.connected, mic: t(voice.muted ? 'Mic muted' : 'Mic on') })}</div>
        <div className="voice-controls">
          {voice.status === 'off'
            ? <button onClick={() => void joinVoice()} disabled={status !== 'online'}>{t('Join voice')}</button>
            : <>
              {voice.status === 'active' && <button onClick={toggleMicrophone} aria-pressed={voice.muted}>
                {t(voice.muted ? 'Unmute microphone' : 'Mute microphone')}
              </button>}
              <button onClick={leaveVoice}>{t(voice.status === 'requesting' ? 'Cancel microphone request' : 'Leave voice')}</button>
            </>}
          {voice.playbackBlocked && <button onClick={() => void enableVoicePlayback()}>{t('Enable sound')}</button>}
        </div>
        {voice.error && <p className="voice-error" role="alert">{t(voice.error)}</p>}
      </section>
      <Webcams />
        </div>
      </aside>
      <WebcamSelfPreview />
      <PoolHUD />
      <dialog ref={customization} className="customization-dialog panel" aria-label={t('Customize character')}
        onClose={() => setEditingAppearance(false)}>
        <div className="customization-title"><h2>{t('Your character')}</h2>
          <button onClick={() => customization.current?.close()} aria-label={t('Close customization')}>{t('Done')}</button>
        </div>
        {editingAppearance && <AppearanceEditor value={appearance} onChange={changeAppearance} />}
      </dialog>
      <dialog ref={deskDialog} className={`desk-panel panel${panelMode === 'edit' ? ' desk-touch-panel' : ''}`}
        aria-label={t(panelMode === 'edit' ? 'Customize your desk' : panelMode === 'free' ? 'Free desk' : 'Desk notes')}
        onClose={() => setDeskPanel(null)}>
        <div className="customization-title">
          <h2>{panelMode === 'edit' ? t('Your desk') : panelMode === 'free' ? t('Free desk') : t("{name}'s desk", { name: panelDesk?.ownerName ?? '' })}</h2>
          <button onClick={() => deskDialog.current?.close()} aria-label={t('Close desk panel')}>{t('Done')}</button>
        </div>
        {panelDesk && (panelMode === 'edit' ? <DeskEditor key={panelDesk.id} desk={panelDesk} />
          : panelMode === 'visit' ? <DeskVisit key={panelDesk.id} desk={panelDesk} />
            : <DeskFree desk={panelDesk} hasDesk={myDesk !== null} />)}
        <p className="desk-hint">{t(panelMode === 'edit' ? 'Changes save live. Done or Esc returns to your seated view.' : 'Done or Esc closes this panel; press E afterwards to stand up.')}</p>
      </dialog>
      </>}
      {joined && !poolOpen && carryingCue ? <div className="help">
        <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Walk with cue <span>·</span>
        <kbd>E</kbd> Line up at table <span>·</span> <kbd>G</kbd> Return cue / leave match<br />
        Click the scene to look around · Walk around the table to change your shot angle
      </div> : joined && !poolOpen && <div className="help"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {t('Move')} <span>·</span>
        <kbd>Space</kbd> {t('Jump')} <span>·</span> {t('Left / Right click Punch')} <span>·</span> <kbd>F</kbd> {t('Alternate')} <span>·</span> <kbd>E</kbd> {t('Use / sit')}<br />
        {t(viewMode === 'first-person' ? 'Click the scene to look around · Esc to release mouse · GIFs to react' : 'Click the scene to play · GIFs to react')}</div>}
      {/* Seat and fridge prompts share one column so they never overlap. */}
      {joined && !poolOpen && <div className="hud-prompts">
        {seatPrompt && deskPanel === null && <div className="seat-hint" role="status">{seatPrompt}</div>}
        <InteractionPrompt />
      </div>}
      {!joined ? (
        <div className="overlay">
          <div className="join-layout panel">
          <form className="join" onSubmit={enter}>
            <LanguagePicker />
            <span className="eyebrow">{t('YOUR MEETING SPOT')}</span>
            <h1>{t('Ready to work')}<br />{t('together?')}</h1>
            <p>{t('Pick a name and join the office.')}<br />{t('Open another tab to try it with a friend.')}</p>
            <label htmlFor="name">{t('What should we call you?')}</label>
            <input id="name" autoFocus maxLength={24} value={name} onChange={e => setName(e.target.value)} placeholder={t('Your name')} required />
            <button className="primary" type="submit">{t('Join the office →')}</button>
            <small>{t('Movement + GIFs + opt-in voice and camera • headphones recommended')}</small>
          </form>
          <AppearanceEditor value={appearance} onChange={changeAppearance} />
          </div>
        </div>
      ) : !poolOpen && <GIFPicker />}
    </main>
  )
}
