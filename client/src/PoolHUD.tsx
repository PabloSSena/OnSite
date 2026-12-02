import { memo, useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { localPlayer, send, useNetwork } from './network'
import { AIM_SWEEP, angleDelta, closePool, cueReach, openPool, setPoolAim, usePool, walkWithCue } from './pool'
import './pool.css'

const PoolHUD = memo(function PoolHUD() {
  const { game, open, near, angle, approach, error, placement } = usePool()
  const id = useNetwork(s => s.id)
  const status = useNetwork(s => s.status)
  const names = useNetwork(useShallow(s => Object.fromEntries(Object.values(s.players).map(p => [p.id, p.name]))))
  const [power, setPower] = useState(.65)
  const { x, z } = placement
  const seat = game?.players.indexOf(id ?? '') ?? -1
  const reachable = !!game && cueReach(localPlayer.x, localPlayer.z, game.balls[0])
  const canAim = open && reachable && seat >= 0 && game?.turn === seat && game.phase === 'aiming' && !game.ballInHand
  useEffect(() => {
    if (!canAim) return
    const publish = () => send({ type: 'pool', action: 'aim', angle: usePool.getState().angle })
    publish()
    const timer = setInterval(publish, 150)
    return () => { clearInterval(timer); send({ type: 'pool', action: 'aim-stop' }) }
  }, [canAim])
  // Taking a cue and completing a shot return to walking, not a pinned camera.
  useEffect(() => { if (seat >= 0) closePool() }, [seat])
  useEffect(() => { if (seat >= 0 && game?.phase === 'rolling') closePool() }, [seat, game?.phase])
  useEffect(() => {
    if (!open) return
    if (document.pointerLockElement) document.exitPointerLock()
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault(); closePool()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  if (!game || status !== 'online') return null
  const name = (player: string) => names[player] ?? 'Friend'
  const myTurn = seat >= 0 && seat === game.turn
  const command = (action: string, extra = {}) => {
    usePool.setState({ error: '' }); send({ type: 'pool', action, ...extra })
  }
  if (!open) return <>{seat >= 0 && <div className="pool-carry-status" role="status">
    <strong>Cue in hand</strong> · {game.phase === 'waiting' ? 'Waiting for a friend' : game.phase === 'rolling'
      ? 'Watch the shot' : myTurn ? 'Your turn — walk around to find your angle' : `${name(game.players[game.turn])}'s turn`}
    <small>Click the scene to walk · E to line up at the table · G to return cue and leave</small>
  </div>}{near && <button className="pool-open" onClick={() => openPool(localPlayer.x, localPlayer.z)}>
    <kbd>E</kbd> {seat >= 0 ? 'Line up / match controls' : '8-ball · Play / watch'}
  </button>}</>
  return <section className="pool-panel" aria-label="Office Lounge 8-ball">
    <div className="pool-title"><div><span>AFTER HOURS / OFFICE LOUNGE</span><h2>Let’s play 8-ball.</h2></div>
      <button onClick={closePool} aria-label="Close pool controls">×</button></div>
    <p role="status">{game.message}</p>
    <div className="pool-players">{[0, 1].map(i => <div key={i} className={game.turn === i && game.phase !== 'waiting' ? 'pool-current' : ''}>
      <strong>{game.players[i] ? name(game.players[i]) : 'Open seat'}</strong>
      <small>{game.groups[i] || 'Open table'}{game.players[i] === id ? ' · You' : ''}</small>
      <span>{game.groups[i] ? game.balls.filter(b => !b.pocketed && (game.groups[i] === 'solids' ? b.n > 0 && b.n < 8 : b.n > 8)).map(b => b.n).join(' · ') || 'On the eight' : '—'}</span>
    </div>)}</div>
    {game.phase === 'finished' && <p className="pool-winner">{name(game.winner)} wins!</p>}
    {seat < 0 && game.players.length < 2 && <button className="pool-primary" onClick={() => command('join')}>Join the table · take a cue</button>}
    {seat < 0 && game.players.length === 2 && <p>You’re watching. Both seats are taken.</p>}
    {myTurn && game.phase === 'aiming' && (game.ballInHand ? <>
      <p>Ball in hand · tap the felt or use the sliders to choose a clear spot.</p>
      <label>Across <input type="range" min="-1.03" max="1.03" step=".01" value={x}
        onChange={e => usePool.setState({ placement: { x: +e.target.value, z } })} /></label>
      <label>Along <input type="range" min="-2.13" max="2.13" step=".01" value={z}
        onChange={e => usePool.setState({ placement: { x, z: +e.target.value } })} /></label>
      <p className="pool-detail">Position: {x.toFixed(2)}, {z.toFixed(2)} (table coordinates)</p>
      <button className="pool-primary" onClick={() => command('place', { x, z })}>Place cue ball</button>
    </> : <>
      <p className="pool-detail">{reachable ? 'Fine-tune within 12°. Walk around for a larger change; both hands stay on the cue.'
        : 'The cue ball is out of comfortable reach. Walk closer along the rail, or step back if you are too close.'}</p>
      <label>Fine aim <output>{Math.round(angleDelta(angle, approach) * 180 / Math.PI)}°</output>
        <input aria-label="Pool aim" type="range" min={-AIM_SWEEP} max={AIM_SWEEP} step=".005" value={angleDelta(angle, approach)}
          onChange={e => setPoolAim(approach + +e.target.value)} /></label>
      <label>Shot power <output>{Math.round(power * 100)}%</output>
        <input aria-label="Pool shot power" type="range" min=".05" max="1" step=".01" value={power} onChange={e => setPower(+e.target.value)} /></label>
      <button className="pool-primary" disabled={!reachable} onClick={() => command('shoot', { angle, power })}>Take the shot ↗</button>
    </>)}
    {seat >= 0 && game.phase === 'aiming' && !myTurn && <p>{name(game.players[game.turn])} is lining up a shot.</p>}
    {seat >= 0 && game.phase === 'finished' && <button className="pool-primary" onClick={() => command('rematch')}>Play again</button>}
    {error && <p className="pool-error" role="alert">{error}</p>}
    <details><summary>House rules</summary><p>First clean pot assigns solids / stripes. Hit your group first; pocket a ball or reach a cushion after contact. Fouls give ball in hand. Clear your group, then pot the eight on a clean shot. An early or foul eight loses. No called pockets, spin, jump shots, or special break rules.</p></details>
    <div className="pool-bottom">{seat >= 0 && <button onClick={() => command('leave')}>Leave match</button>}
      <button onClick={seat >= 0 ? walkWithCue : closePool}>{seat >= 0 ? 'Walk with cue' : 'Back to office'}</button></div>
    <small>Your cue stays in your hand between shots. Walk around, then press E to line up again.</small>
  </section>
})
export default PoolHUD
