import assert from 'node:assert/strict'

const base = process.env.OFFICE_URL ?? 'http://localhost:8081'
const sockets = []
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
async function client(name) {
  const ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws')
  sockets.push(ws)
  const state = { ws, id: '', game: null, players: [], error: '' }
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data)
    if (m.type === 'welcome') state.id = m.id
    if (m.world?.pool) state.game = m.world.pool
    if (m.players) state.players = m.players
    if (m.type === 'pool-error') state.error = m.text
  })
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })
  ws.send(JSON.stringify({ type: 'join', name }))
  await until(() => state.id)
  return state
}
async function until(check, timeout = 5000) {
  const end = Date.now() + timeout
  while (!check()) {
    if (Date.now() > end) throw new Error('Pool smoke condition timed out')
    await pause(30)
  }
}
const action = (p, name, extra = {}) => p.ws.send(JSON.stringify({ type: 'pool', action: name, ...extra }))
async function approach(p) {
  let x = 0, z = 6
  // Use accepted walking-speed moves, not teleporting or special test commands.
  for (const [tx, tz] of [[0, 1.3], [-5.3, 1.3], [-5.3, .4]]) {
    while (Math.hypot(tx - x, tz - z) > .001) {
      const d = Math.hypot(tx - x, tz - z), step = Math.min(.2, d)
      x += (tx - x) / d * step; z += (tz - z) / d * step
      p.ws.send(JSON.stringify({ type: 'move', x, z, animation: 'walk' }))
      await pause(55)
    }
  }
  await until(() => p.players.some(player => player.id === p.id && Math.abs(player.x - x) < .01 && Math.abs(player.z - z) < .01))
}

try {
  const a = await client('Pool Alex'), b = await client('Pool Jamie')
  action(a, 'join')
  await until(() => a.error.includes('Walk up'))
  assert.deepEqual(a.game.players, [])
  await approach(a); await approach(b)
  action(a, 'join'); await until(() => a.game.players.length === 1)
  action(b, 'join'); await until(() => a.game.phase === 'aiming' && b.game.phase === 'aiming')
  assert.deepEqual(a.game.players, [a.id, b.id])
  assert.equal(a.players.find(player => player.id === a.id).holding, 'cue')
  assert.equal(b.players.find(player => player.id === b.id).holding, 'cue')
  await pause(120)
  action(b, 'shoot', { angle: 0, power: 1 })
  await until(() => b.error.includes('Wait'))
  assert.equal(a.game.shot, 0)
  action(a, 'shoot', { angle: 0, power: .85 })
  await until(() => b.game.phase === 'rolling')
  const spectator = await client('Pool spectator')
  assert.equal(spectator.game.shot, 1)
  assert.equal(spectator.game.phase, 'rolling')
  await until(() => a.game.phase !== 'rolling', 30000)
  await until(() => spectator.game.phase === a.game.phase && b.game.phase === a.game.phase)
  assert.deepEqual(spectator.game.balls, a.game.balls)
  assert.deepEqual(b.game.balls, a.game.balls)
  const current = a.game.players[a.game.turn] === a.id ? a : b
  if (current.game.ballInHand) {
    action(current, 'place', { x: .65, z: 1.5 })
    await until(() => !current.game.ballInHand)
    assert.equal(current.game.balls[0].pocketed, false)
  }
  a.ws.close()
  await until(() => b.game.phase === 'waiting')
  assert.deepEqual(b.game.players, [b.id])
  assert.equal(b.players.find(player => player.id === b.id).holding, 'cue')
  assert.equal(b.game.shot, 0)
  assert.equal(b.game.balls.filter(ball => ball.pocketed).length, 0)
  const rejoined = await client('Pool Alex')
  assert.notEqual(rejoined.id, a.id)
  assert.deepEqual(rejoined.game.players, [b.id])
  console.log('PASS: reach validation, two seats, turn authorization, physics settling, live spectators, synchronized balls, ball in hand when needed, disconnect reset, reconnect')
} finally {
  for (const ws of sockets) ws.close()
}
