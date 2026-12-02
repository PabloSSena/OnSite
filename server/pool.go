package main

import (
	"math"
	"time"
)

// Keep geometry in sync with client/src/pool.ts and client/src/world.ts.
const (
	poolX          = -5.3
	poolZ          = -2.5
	poolHalfWidth  = 1.1
	poolHalfLength = 2.2
	poolRadius     = .057
)

type poolBall struct {
	N        int     `json:"n"`
	X        float64 `json:"x"`
	Z        float64 `json:"z"`
	Pocketed bool    `json:"pocketed"`
	VX       float64 `json:"-"`
	VZ       float64 `json:"-"`
}

type poolGame struct {
	Aim        *poolAim   `json:"aim"`
	Players    []string   `json:"players"`
	Balls      []poolBall `json:"balls"`
	Turn       int        `json:"turn"`
	Groups     [2]string  `json:"groups"`
	Phase      string     `json:"phase"`
	Winner     string     `json:"winner"`
	Message    string     `json:"message"`
	BallInHand bool       `json:"ballInHand"`
	Shot       int        `json:"shot"`
	first      int
	rail       bool
	potted     []int
	target     string
	elapsed    float64
}

// A short-lived, server-approved pose, shared with every office occupant.
type poolAim struct {
	Player  string  `json:"player"`
	Angle   float64 `json:"angle"`
	X       float64 `json:"x"`
	Z       float64 `json:"z"`
	Stroke  float64 `json:"stroke"`
	Power   float64 `json:"power"`
	age     float64
	stanceX float64
	stanceZ float64
}

func validPoolAim(p player, cue poolBall, angle float64) bool {
	if !nearPool(p) || p.Holding != "cue" || !finite(angle) || math.Abs(angle) > math.Pi {
		return false
	}
	approach := math.Atan2(poolX+cue.X-p.X, p.Z-poolZ-cue.Z)
	distance := math.Hypot(poolX+cue.X-p.X, poolZ+cue.Z-p.Z)
	return distance >= .9 && distance <= 2.05 &&
		math.Abs(math.Remainder(angle-approach, 2*math.Pi)) <= math.Pi/15+.01
}

func (h *hub) handlePoolAim(p *peer, m input, now time.Time) {
	g := h.pool
	if m.Action == "aim-stop" {
		// Closing controls after a shot must not cancel its follow-through.
		if g.Aim != nil && g.Aim.Player == p.player.ID && g.Aim.Stroke == 0 {
			g.Aim = nil
		}
		return
	}
	if now.Sub(p.lastPoolAim) < 80*time.Millisecond {
		return
	}
	p.lastPoolAim = now
	if len(g.Players) != 2 || g.Players[g.Turn] != p.player.ID ||
		g.Phase != "aiming" || g.BallInHand || !validPoolAim(p.player, g.Balls[0], m.Angle) {
		return
	}
	cue := g.Balls[0]
	g.Aim = &poolAim{Player: p.player.ID, Angle: m.Angle, X: cue.X, Z: cue.Z,
		stanceX: p.player.X, stanceZ: p.player.Z}
}

func newPool() *poolGame {
	g := &poolGame{Players: []string{}, Phase: "waiting", Message: "Two friends. One table."}
	g.rack()
	return g
}

func (g *poolGame) rack() {
	g.Balls = []poolBall{{N: 0, Z: 1.05}}
	// Eight in the centre; opposite groups at the rear corners.
	order := []int{1, 9, 2, 10, 8, 3, 4, 11, 5, 12, 6, 13, 7, 14, 15}
	i := 0
	for row := 0; row < 5; row++ {
		for col := 0; col <= row; col++ {
			g.Balls = append(g.Balls, poolBall{N: order[i], X: float64(2*col-row) * (poolRadius + .001),
				Z: -.65 - float64(row)*(poolRadius*2+.002)*math.Sqrt(3)/2})
			i++
		}
	}
}

func nearPool(p player) bool {
	// Reach from the rectangular rails, not an oversized circular interaction zone.
	dx := math.Max(0, math.Abs(p.X-poolX)-1.3)
	dz := math.Max(0, math.Abs(p.Z-poolZ)-2.4)
	return math.Hypot(dx, dz) <= 1.25 && p.Y < .2 && p.Animation != "sit"
}

func poolGroup(n int) string {
	if n > 0 && n < 8 {
		return "solids"
	}
	if n > 8 {
		return "stripes"
	}
	return ""
}

func (g *poolGame) remaining(group string) int {
	count := 0
	for _, b := range g.Balls {
		if !b.Pocketed && poolGroup(b.N) == group {
			count++
		}
	}
	return count
}

func (h *hub) poolError(p *peer, text string) {
	h.send(p, map[string]any{"type": "pool-error", "text": text})
}

func (h *hub) handlePool(p *peer, m input, now time.Time) {
	if m.Action == "aim" || m.Action == "aim-stop" {
		h.handlePoolAim(p, m, now)
		return
	}
	if now.Sub(p.lastPool) < 100*time.Millisecond {
		return
	}
	p.lastPool = now
	g := h.pool
	seat := -1
	for i, id := range g.Players {
		if id == p.player.ID {
			seat = i
		}
	}
	if m.Action == "leave" {
		if seat >= 0 {
			h.leavePool(p.player.ID)
		}
		return
	}
	if !nearPool(p.player) {
		h.poolError(p, "Walk up to the lounge table first.")
		return
	}
	switch m.Action {
	case "join":
		if seat >= 0 {
			return
		}
		if len(g.Players) == 2 {
			h.poolError(p, "The table is full. You can still watch.")
			return
		}
		if p.player.Holding == "beer" {
			h.poolError(p, "Put down your drink before taking a cue.")
			return
		}
		g.Players = append(g.Players, p.player.ID)
		p.player.Holding = "cue"
		p.player.Drink, p.player.Punch = 0, 0
		if len(g.Players) == 2 {
			g.Phase = "aiming"
			g.Message = "Match on. First player breaks."
		} else {
			g.Message = "Waiting for a second player."
		}
	case "rematch":
		if seat < 0 || g.Phase != "finished" {
			return
		}
		players := g.Players
		h.pool = newPool()
		g = h.pool
		g.Players = players
		g.Phase = "aiming"
		g.Message = "New rack. First player breaks."
	case "place":
		if seat != g.Turn || g.Phase != "aiming" || !g.BallInHand {
			return
		}
		if !finite(m.X) || !finite(m.Z) || math.Abs(m.X) > poolHalfWidth-poolRadius || math.Abs(m.Z) > poolHalfLength-poolRadius {
			h.poolError(p, "Place the cue ball inside the cushions.")
			return
		}
		for _, b := range g.Balls[1:] {
			if !b.Pocketed && math.Hypot(b.X-m.X, b.Z-m.Z) < poolRadius*2+.005 {
				h.poolError(p, "The cue ball overlaps another ball.")
				return
			}
		}
		if inPoolPocket(m.X, m.Z) {
			h.poolError(p, "Keep the cue ball away from a pocket.")
			return
		}
		g.Balls[0].X = m.X
		g.Balls[0].Z = m.Z
		g.Balls[0].Pocketed = false
		g.Aim = nil
		g.BallInHand = false
		g.Message = "Cue ball placed. Line up your shot."
	case "shoot":
		if seat != g.Turn || len(g.Players) != 2 || g.Phase != "aiming" || g.BallInHand {
			h.poolError(p, "Wait for your turn and place the cue ball if needed.")
			return
		}
		if !finite(m.Angle) || !finite(m.Power) || math.Abs(m.Angle) > math.Pi || m.Power < .05 || m.Power > 1 {
			return
		}
		if p.player.Holding != "cue" {
			h.poolError(p, "Take a cue before shooting.")
			return
		}
		cue := g.Balls[0]
		if !validPoolAim(p.player, cue, m.Angle) {
			h.poolError(p, "Stand 0.9–2.05 units from the cue ball and walk around for a different angle.")
			return
		}
		g.Phase = "rolling"
		g.Aim = &poolAim{Player: p.player.ID, Angle: m.Angle, X: cue.X, Z: cue.Z, Stroke: .6, Power: m.Power}
		g.first = -1
		g.rail = false
		g.potted = nil
		g.elapsed = 0
		g.Shot++
		g.target = g.Groups[g.Turn]
		if g.target != "" && g.remaining(g.target) == 0 {
			g.target = "eight"
		}
		g.Balls[0].VX = math.Sin(m.Angle) * m.Power * 7
		g.Balls[0].VZ = -math.Cos(m.Angle) * m.Power * 7
		g.Message = "Balls in motion."
	default:
		return
	}
	h.broadcast(h.snapshot())
}

func finite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }

func (h *hub) leavePool(id string) {
	for i, other := range h.pool.Players {
		if other == id {
			for p := range h.peers {
				if p.player.ID == id && p.player.Holding == "cue" {
					p.player.Holding = "none"
				}
			}
			players := append([]string{}, h.pool.Players[:i]...)
			players = append(players, h.pool.Players[i+1:]...)
			h.pool = newPool()
			h.pool.Players = players
			if len(players) > 0 {
				h.pool.Message = "Opponent left. Waiting for a new player."
			}
			h.broadcast(h.snapshot())
			return
		}
	}
}

func inPoolPocket(x, z float64) bool {
	for _, px := range []float64{-poolHalfWidth, poolHalfWidth} {
		for _, pz := range []float64{-poolHalfLength, 0, poolHalfLength} {
			if math.Hypot(x-px, z-pz) < .145 {
				return true
			}
		}
	}
	return false
}

// Fixed 240 Hz simulation owned by the hub. The 20 Hz room tick advances 12 steps.
func (g *poolGame) step() {
	if g.Aim != nil {
		g.Aim.age += .05
		if g.Aim.Stroke > 0 {
			g.Aim.Stroke = math.Max(0, g.Aim.Stroke-.05)
			if g.Aim.Stroke <= 1e-8 {
				g.Aim = nil
			}
		} else if g.Aim.age >= .75 {
			g.Aim = nil
		}
	}
	if g.Phase != "rolling" {
		return
	}
	const dt = 1.0 / 240
	for sub := 0; sub < 12; sub++ {
		g.elapsed += dt
		for i := range g.Balls {
			b := &g.Balls[i]
			if b.Pocketed {
				continue
			}
			b.X += b.VX * dt
			b.Z += b.VZ * dt
			if inPoolPocket(b.X, b.Z) {
				b.Pocketed = true
				b.VX = 0
				b.VZ = 0
				g.potted = append(g.potted, b.N)
				continue
			}
			if math.Abs(b.X) > poolHalfWidth-poolRadius {
				b.X = math.Copysign(poolHalfWidth-poolRadius, b.X)
				b.VX *= -.82
				if g.first >= 0 {
					g.rail = true
				}
			}
			if math.Abs(b.Z) > poolHalfLength-poolRadius {
				b.Z = math.Copysign(poolHalfLength-poolRadius, b.Z)
				b.VZ *= -.82
				if g.first >= 0 {
					g.rail = true
				}
			}
			speed := math.Hypot(b.VX, b.VZ)
			if speed > 0 {
				factor := math.Max(0, speed-.38*dt) / speed
				b.VX *= factor
				b.VZ *= factor
				if speed < .018 {
					b.VX = 0
					b.VZ = 0
				}
			}
		}
		for i := range g.Balls {
			a := &g.Balls[i]
			if a.Pocketed {
				continue
			}
			for j := i + 1; j < len(g.Balls); j++ {
				b := &g.Balls[j]
				if b.Pocketed {
					continue
				}
				dx, dz := b.X-a.X, b.Z-a.Z
				d := math.Hypot(dx, dz)
				if d >= poolRadius*2 {
					continue
				}
				nx, nz := 1.0, 0.0
				if d > 1e-9 {
					nx, nz = dx/d, dz/d
				}
				overlap := (poolRadius*2-d)/2 + .000001
				a.X -= nx * overlap
				a.Z -= nz * overlap
				b.X += nx * overlap
				b.Z += nz * overlap
				impulse := (a.VX-b.VX)*nx + (a.VZ-b.VZ)*nz
				if impulse > 0 {
					if i == 0 && g.first < 0 {
						g.first = b.N
					}
					impulse *= .98
					a.VX -= impulse * nx
					a.VZ -= impulse * nz
					b.VX += impulse * nx
					b.VZ += impulse * nz
				}
			}
		}
	}
	moving := false
	for _, b := range g.Balls {
		if math.Hypot(b.VX, b.VZ) > .0 {
			moving = true
		}
	}
	if !moving || g.elapsed >= 22 {
		g.finishShot()
	}
}

func (g *poolGame) finishShot() {
	for i := range g.Balls {
		g.Balls[i].VX = 0
		g.Balls[i].VZ = 0
	}
	scratch := g.Balls[0].Pocketed
	legalFirst := g.first > 0 && g.first != 8
	if g.target == "eight" {
		legalFirst = g.first == 8
	} else if g.target != "" {
		legalFirst = poolGroup(g.first) == g.target
	}
	foul := scratch || !legalFirst || (!g.rail && len(g.potted) == 0)
	eight := false
	for _, n := range g.potted {
		if n == 8 {
			eight = true
		}
	}
	if eight {
		g.Phase = "finished"
		winner := g.Turn
		if foul || g.target != "eight" {
			winner = 1 - winner
			g.Message = "Early or foul eight ball. Opponent wins."
		} else {
			g.Message = "Eight ball down. Nicely played."
		}
		g.Winner = g.Players[winner]
		return
	}
	if !foul && g.Groups[g.Turn] == "" {
		for _, n := range g.potted {
			if group := poolGroup(n); group != "" {
				g.Groups[g.Turn] = group
				g.Groups[1-g.Turn] = "stripes"
				if group == "stripes" {
					g.Groups[1-g.Turn] = "solids"
				}
				break
			}
		}
	}
	keep := false
	for _, n := range g.potted {
		if poolGroup(n) != "" && poolGroup(n) == g.Groups[g.Turn] {
			keep = true
		}
	}
	g.Phase = "aiming"
	if foul {
		g.Turn = 1 - g.Turn
		g.BallInHand = true
		g.Balls[0].Pocketed = true
		g.Message = "Foul. Opponent has ball in hand."
	} else if keep {
		g.Message = "Good shot. Keep going."
	} else {
		g.Turn = 1 - g.Turn
		g.Message = "Next player's turn."
	}
}
