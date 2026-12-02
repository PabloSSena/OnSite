package main

import (
	"encoding/json"
	"math"
	"os"
	"strings"
	"testing"
	"time"
)

func poolTestPeer(id string) *peer {
	return &peer{joined: true, send: make(chan []byte, 128), player: player{ID: id, X: poolX, Z: poolZ + 3}}
}

func TestPoolRackAndGeometry(t *testing.T) {
	g := newPool()
	if len(g.Balls) != 16 || g.Balls[5].N != 8 {
		t.Fatal("invalid rack")
	}
	seen := map[int]bool{}
	for i, a := range g.Balls {
		if seen[a.N] || math.Abs(a.X) > poolHalfWidth || math.Abs(a.Z) > poolHalfLength {
			t.Fatal("invalid ball")
		}
		seen[a.N] = true
		for _, b := range g.Balls[i+1:] {
			if math.Hypot(a.X-b.X, a.Z-b.Z) < poolRadius*2 {
				t.Fatal("overlapping rack")
			}
		}
	}
	if !nearPool(player{X: poolX, Z: poolZ + 3}) || nearPool(player{X: 0, Z: 6}) ||
		nearPool(player{X: poolX, Z: poolZ + 3, Y: 1}) || nearPool(player{X: poolX, Z: poolZ + 3, Animation: "sit"}) {
		t.Fatal("reach")
	}
	client, err := os.ReadFile("../client/src/pool.ts")
	if err != nil {
		t.Fatal(err)
	}
	world, err := os.ReadFile("../client/src/world.ts")
	if err != nil {
		t.Fatal(err)
	}
	for _, value := range []string{"POOL_X = -5.3", "POOL_Z = -2.5", "BALL_RADIUS = 0.057"} {
		if !strings.Contains(string(client)+string(world), value) {
			t.Fatalf("client geometry drift: %s", value)
		}
	}
}

func TestPoolValidationAndIdentity(t *testing.T) {
	h := newHub()
	a, b, c := poolTestPeer("a"), poolTestPeer("b"), poolTestPeer("c")
	h.peers[a] = true
	h.peers[b] = true
	h.peers[c] = true
	now := time.Now()
	call := func(p *peer, m input) { now = now.Add(time.Second); h.handle(command{peer: p, input: m}, now) }
	a.player.X = 0
	call(a, input{Type: "pool", Action: "join"})
	if len(h.pool.Players) != 0 {
		t.Fatal("remote join accepted")
	}
	a.player.X = poolX
	for _, p := range []*peer{a, b, c} {
		call(p, input{Type: "pool", Action: "join", Name: "spoof"})
	}
	if len(h.pool.Players) != 2 || h.pool.Players[0] != "a" {
		t.Fatal("seat identity/capacity")
	}
	for _, m := range []input{
		{Type: "pool", Action: "shoot", Power: 0},
		{Type: "pool", Action: "shoot", Power: 2},
		{Type: "pool", Action: "shoot", Power: math.NaN()},
		{Type: "pool", Action: "shoot", Power: 1, Angle: math.Inf(1)},
		{Type: "pool", Action: "shoot", Power: 1, Angle: 4},
	} {
		call(a, m)
	}
	call(b, input{Type: "pool", Action: "shoot", Power: 1})
	call(c, input{Type: "pool", Action: "shoot", Power: 1})
	if h.pool.Phase != "aiming" {
		t.Fatal("invalid shot accepted")
	}
	call(a, input{Type: "pool", Action: "shoot", Power: 1})
	if h.pool.Phase != "rolling" || h.pool.Shot != 1 {
		t.Fatal("valid shot rejected")
	}
	call(a, input{Type: "pool", Action: "shoot", Power: 1})
	if h.pool.Shot != 1 {
		t.Fatal("shot during motion accepted")
	}
	data, _ := json.Marshal(h.world())
	if strings.Contains(string(data), "VX") || strings.Contains(string(data), "first") {
		t.Fatal("private simulation leaked")
	}
	h.handle(command{peer: a, leave: true}, now)
	if h.pool.Phase != "waiting" || len(h.pool.Players) != 1 || h.pool.Players[0] != "b" {
		t.Fatal("disconnect failed to reset match")
	}
}

func TestPoolPhysicsBreakSettles(t *testing.T) {
	for _, angle := range []float64{0, .12, -.3, math.Pi / 2} {
		g := newPool()
		g.Players = []string{"a", "b"}
		g.Phase = "rolling"
		g.first = -1
		g.Balls[0].VX = math.Sin(angle) * 7
		g.Balls[0].VZ = -math.Cos(angle) * 7
		for tick := 0; tick < 450 && g.Phase == "rolling"; tick++ {
			g.step()
		}
		if g.Phase == "rolling" {
			t.Fatal("shot never settled")
		}
		for _, b := range g.Balls {
			if !finite(b.X) || !finite(b.Z) || b.VX != 0 || b.VZ != 0 {
				t.Fatal("invalid or moving final ball")
			}
			if !b.Pocketed && (math.Abs(b.X) > poolHalfWidth-poolRadius+.003 || math.Abs(b.Z) > poolHalfLength-poolRadius+.003) {
				t.Fatal("escaped cushion")
			}
		}
		if angle == 0 && g.first != 1 {
			t.Fatalf("head-on break first contact: %d", g.first)
		}
	}
}

func TestPoolCollisionPocketAndCushion(t *testing.T) {
	g := newPool()
	g.Players = []string{"a", "b"}
	g.Phase = "rolling"
	g.first = -1
	g.Balls = []poolBall{{N: 0, Z: .2, VZ: -2}, {N: 1, Z: 0}}
	g.step()
	if g.first != 1 || g.Balls[1].VZ >= 0 {
		t.Fatal("collision failed")
	}
	g.Balls = []poolBall{{N: 0, X: 1.02, Z: .8, VX: 2}}
	g.first = 1
	g.rail = false
	g.step()
	if !g.rail || g.Balls[0].VX >= 0 {
		t.Fatal("cushion failed")
	}
	g.Balls = []poolBall{{N: 0, X: 1.02, Z: 0, VX: 1}}
	g.Phase = "rolling"
	g.step()
	if !g.Balls[0].Pocketed || !g.BallInHand || g.Turn != 1 {
		t.Fatal("scratch failed")
	}
}

func TestPoolHouseRules(t *testing.T) {
	for _, tc := range []struct {
		name, target  string
		first         int
		rail, scratch bool
		pots          []int
		turn          int
		hand          bool
		winner        string
	}{
		{"clean solid", "", 1, false, false, []int{1}, 0, false, ""},
		{"clean stripe", "", 9, false, false, []int{9}, 0, false, ""},
		{"miss", "solids", 1, true, false, nil, 1, false, ""},
		{"wrong first", "solids", 9, true, false, nil, 1, true, ""},
		{"no contact", "", -1, true, false, nil, 1, true, ""},
		{"no rail", "solids", 1, false, false, nil, 1, true, ""},
		{"scratch", "solids", 1, true, true, []int{1}, 1, true, ""},
		{"open scratch", "", 1, true, true, []int{1}, 1, true, ""},
		{"open wrong first", "", 8, true, false, []int{1}, 1, true, ""},
		{"opponent pot", "solids", 1, false, false, []int{9}, 1, false, ""},
		{"early eight", "solids", 8, true, false, []int{8}, 0, false, "b"},
		{"clean eight", "eight", 8, false, false, []int{8}, 0, false, "a"},
		{"eight scratch", "eight", 8, false, true, []int{8}, 0, false, "b"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			g := newPool()
			g.Players = []string{"a", "b"}
			g.Phase = "rolling"
			g.target = tc.target
			g.first = tc.first
			g.rail = tc.rail
			g.potted = tc.pots
			g.Balls[0].Pocketed = tc.scratch
			if tc.target == "solids" {
				g.Groups = [2]string{"solids", "stripes"}
			}
			for i := range g.Balls {
				for _, n := range tc.pots {
					if g.Balls[i].N == n {
						g.Balls[i].Pocketed = true
					}
				}
			}
			g.finishShot()
			if g.Turn != tc.turn || g.BallInHand != tc.hand || g.Winner != tc.winner {
				t.Fatalf("unexpected result: %+v", g)
			}
			if tc.name == "clean solid" && g.Groups[0] != "solids" {
				t.Fatal("group not assigned")
			}
			if tc.name == "clean stripe" && g.Groups[0] != "stripes" {
				t.Fatal("group not assigned")
			}
			if tc.target == "" && tc.hand && g.Groups[0] != "" {
				t.Fatal("foul must not assign groups")
			}
			if tc.scratch && g.Groups[0] == "" && tc.target == "solids" {
				t.Fatal("assigned group lost")
			}
		})
	}
}

func TestPoolTargetAndRateLimit(t *testing.T) {
	h := newHub()
	a := poolTestPeer("a")
	a.player.Holding = "cue"
	h.pool.Players = []string{"a", "b"}
	h.pool.Phase = "aiming"
	h.pool.Groups = [2]string{"solids", "stripes"}
	for i := range h.pool.Balls {
		if poolGroup(h.pool.Balls[i].N) == "solids" {
			h.pool.Balls[i].Pocketed = true
		}
	}
	now := time.Now()
	// Invalid attempts still consume the per-peer throttle.
	h.handlePool(a, input{Action: "shoot", Power: 2}, now)
	h.handlePool(a, input{Action: "shoot", Power: 1}, now.Add(50*time.Millisecond))
	if h.pool.Phase != "aiming" {
		t.Fatal("rate limit bypassed")
	}
	h.handlePool(a, input{Action: "shoot", Power: 1}, now.Add(100*time.Millisecond))
	if h.pool.Phase != "rolling" || h.pool.target != "eight" {
		t.Fatal("cleared group must target the eight")
	}
	h.pool.elapsed = 22
	h.pool.step()
	if h.pool.Phase == "rolling" {
		t.Fatal("shot safety cap failed")
	}
}

func TestPoolCueOwnershipAndStance(t *testing.T) {
	h := newHub()
	a, b := poolTestPeer("a"), poolTestPeer("b")
	h.peers[a], h.peers[b] = true, true
	now := time.Now()
	call := func(p *peer, m input) {
		now = now.Add(time.Second)
		h.handlePool(p, m, now)
	}
	a.player.Holding = "beer"
	call(a, input{Action: "join"})
	if len(h.pool.Players) != 0 || a.player.Holding != "beer" {
		t.Fatal("joining must not replace a drink")
	}
	a.player.Holding = "none"
	call(a, input{Action: "join"})
	call(b, input{Action: "join"})
	if a.player.Holding != "cue" || b.player.Holding != "cue" {
		t.Fatal("each participant must receive a cue")
	}
	a.player.X, a.player.Z = fridgeX, fridgeZ
	h.fridgeOpen = true
	h.handle(command{peer: a, input: input{Type: "interact", Action: "take-beer"}}, now.Add(time.Second))
	if a.player.Holding != "cue" {
		t.Fatal("a beer must not replace a held cue")
	}
	a.player.X, a.player.Z = poolX, poolZ+3
	a.player.Holding = "none"
	call(a, input{Action: "shoot", Power: .5})
	if h.pool.Phase != "aiming" {
		t.Fatal("a shot requires the server-owned cue")
	}
	a.player.Holding = "cue"
	call(a, input{Action: "shoot", Power: .5, Angle: math.Pi})
	if h.pool.Phase != "aiming" {
		t.Fatal("cannot shoot toward your own body")
	}
	// Walk to the opposite short rail: the legal shot direction changes with it.
	h.pool.Balls[0].Z = -1.05
	a.player.Z = poolZ - 3
	call(a, input{Action: "shoot", Power: .5, Angle: 0})
	if h.pool.Phase != "aiming" {
		t.Fatal("old stance must not authorize a shot")
	}
	call(a, input{Action: "shoot", Power: .5, Angle: math.Pi})
	if h.pool.Phase != "rolling" {
		t.Fatal("new stance should authorize the opposite shot")
	}
	call(a, input{Action: "leave"})
	if a.player.Holding != "none" || b.player.Holding != "cue" {
		t.Fatal("return only the departing player's cue")
	}
	if h.pool.Phase != "waiting" || len(h.pool.Players) != 1 {
		t.Fatal("returning the cue must release the match seat")
	}
}

func TestPoolSharedAimAndStroke(t *testing.T) {
	h := newHub()
	a, b, observer := poolTestPeer("a"), poolTestPeer("b"), poolTestPeer("observer")
	h.peers[a], h.peers[b], h.peers[observer] = true, true, true
	now := time.Now()
	h.handlePool(a, input{Action: "join"}, now)
	h.handlePool(b, input{Action: "join"}, now)
	h.handlePool(observer, input{Action: "aim"}, now.Add(time.Second))
	h.handlePool(b, input{Action: "aim"}, now.Add(time.Second))
	if h.pool.Aim != nil {
		t.Fatal("only the current participant may publish aim")
	}
	h.handlePool(a, input{Action: "aim", Angle: math.Pi}, now.Add(time.Second))
	if h.pool.Aim != nil {
		t.Fatal("invalid stance published")
	}
	h.handlePool(a, input{Action: "aim", Angle: .1}, now.Add(2*time.Second))
	if h.pool.Aim == nil || h.pool.Aim.Player != "a" {
		t.Fatal("aim not shared")
	}
	h.handlePool(observer, input{Action: "aim-stop"}, now.Add(2*time.Second))
	if h.pool.Aim == nil {
		t.Fatal("observer cancelled another player's aim")
	}
	h.handlePool(a, input{Action: "aim-stop"}, now.Add(2*time.Second))
	if h.pool.Aim != nil {
		t.Fatal("aim cancellation failed")
	}
	h.handlePool(a, input{Action: "aim"}, now.Add(3*time.Second))
	for i := 0; i < 16; i++ {
		h.pool.step()
	}
	if h.pool.Aim != nil {
		t.Fatal("stale aim did not expire")
	}
	h.handlePool(a, input{Action: "aim", Angle: .1}, now.Add(4*time.Second))
	// Aim updates use a separate budget and cannot swallow the actual shot.
	h.handlePool(a, input{Action: "shoot", Angle: .1, Power: .8}, now.Add(4*time.Second+time.Millisecond))
	if h.pool.Phase != "rolling" || h.pool.Aim == nil || h.pool.Aim.Stroke != .6 {
		t.Fatal("shot animation missing")
	}
	anchor := h.pool.Aim.Z
	h.handlePool(a, input{Action: "aim-stop"}, now.Add(5*time.Second))
	if h.pool.Aim == nil {
		t.Fatal("closing the panel cancelled the shot")
	}
	h.pool.step()
	if h.pool.Aim == nil || h.pool.Aim.Z != anchor || h.pool.Aim.Stroke >= .6 {
		t.Fatal("stroke must decay at its original anchor")
	}
	for i := 0; i < 14; i++ {
		h.pool.step()
	}
	if h.pool.Aim != nil {
		t.Fatal("finished stroke stuck")
	}
}

func TestPoolAimNeedsReachableCueAndFineAngle(t *testing.T) {
	p := player{X: poolX, Z: poolZ + 1.8, Holding: "cue"}
	cue := poolBall{}
	if !validPoolAim(p, cue, math.Pi/15) {
		t.Fatal("reachable fine aim rejected")
	}
	if validPoolAim(p, cue, .5) {
		t.Fatal("large floating-cue angle accepted")
	}
	p.Z = poolZ + 2.2
	if validPoolAim(p, cue, 0) {
		t.Fatal("unreachable ball accepted")
	}
	p.Z = poolZ + .5
	if validPoolAim(p, cue, 0) {
		t.Fatal("cue has no room behind the ball")
	}
}

func TestPoolBallInHandAndRematch(t *testing.T) {
	h := newHub()
	a, b := poolTestPeer("a"), poolTestPeer("b")
	h.pool.Players = []string{"a", "b"}
	h.pool.Phase = "aiming"
	h.pool.BallInHand = true
	h.pool.Balls[0].Pocketed = true
	now := time.Now()
	call := func(p *peer, m input) { now = now.Add(time.Second); h.handlePool(p, m, now) }
	for _, m := range []input{{Action: "place", X: 2}, {Action: "place", X: math.NaN()}, {Action: "place", Z: -.65}, {Action: "place", X: 1.04, Z: 2.14}, {Action: "shoot", Power: 1}} {
		call(a, m)
		if !h.pool.BallInHand {
			t.Fatal("invalid placement accepted")
		}
	}
	call(b, input{Action: "place", X: .5, Z: 1})
	if !h.pool.BallInHand {
		t.Fatal("opponent placed cue")
	}
	call(a, input{Action: "place", X: .5, Z: 1})
	if h.pool.BallInHand || h.pool.Balls[0].Pocketed {
		t.Fatal("valid placement rejected")
	}
	h.pool.Phase = "finished"
	h.pool.Winner = "a"
	h.pool.Groups = [2]string{"solids", "stripes"}
	call(a, input{Action: "rematch"})
	if h.pool.Phase != "aiming" || h.pool.Winner != "" || h.pool.Groups[0] != "" || len(h.pool.Balls) != 16 {
		t.Fatal("rematch failed")
	}
}
