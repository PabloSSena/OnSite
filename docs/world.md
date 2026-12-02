# The Commons

A cozy startup house and walkable garden for the existing shared office.
The base world uses procedural geometry without additional assets or services.
The lounge now also includes shared 8-ball (see below).

```text
                     NORTH (-Z)
       +----------------+----+----------------+
       |                |    |                |
       |  THE STUDIO    :    :   IDEA ROOM    |
       |  Four desks    |    | Meeting table  |
       |                |    |                |
       +----------------+    +----------------+
       |                |    |                |
       |  LIVING ROOM   :    :  THE KITCHEN   |
       |  Sofas & rug   |    | Coffee & island|
       |                |    |                |
       +----------------+    +----------------+
                        PORCH
                   Spawn at (0, 6)

          Picnic table  |  Garden lounge
                        |
                    Garden path
          Raised beds       Raised beds
                     SOUTH (+Z)
```

Colons indicate open doorways into the central hallway. Walk north from spawn
to enter; walk south to leave. All four rooms connect through that hallway.
The courtyard also wraps around the sides of the house.

## Rendering and collision

- `client/src/world.ts` owns the solid wall, furniture, and monitor boxes.
  Height-aware movement uses those bounding dimensions, expanded horizontally
  by the player's 0.35-unit radius and tested against a 1.55-unit body height.
  Swept vertical collision supports landing on tops and hitting undersides.
- Furniture intentionally uses solid envelope collision, not individual legs
  and seats. Tables render thinner tops and legs within their envelopes;
  chair seats sit below their envelope tops. Walking underneath furniture is
  not supported. Decorative cushions and accessories are not extra surfaces.
- The four studio desktops have tops at feet Y=0.84. Monitor screens share
  exactly the same boxes for rendering and collision, with tops at Y=1.48.
  Screens are direct mesh children of the camera-obstacle group, alongside
  walls and furniture; decorative monitor stands remain non-colliding.
- `client/src/OfficeWorld.tsx` renders the world, furniture details, room signs,
  floorboards, window accents, plants, and trees.
- `client/src/Office.tsx` retains the existing avatar, networking, and controller;
  its scene mounts `OfficeWorld` and uses warm daylight and a wider camera offset.
- There is deliberately no roof. Front walls and some partitions are cut away
  so the third-person camera can see inside. The entrance is permanently open;
  this update does not introduce door interactions.
- The decorative details do not obstruct the camera or create extra invisible
  collision. Large furniture and structural walls do obstruct the camera.
- Window accents are decorative, not openings. Garden fences are solid.
  Low fences and partitions can be jumped over when the player's feet clear
  their tops. The absolute map boundary still applies at every height.
- Feet Y is capped at 3.5 on the client and server. A jump rises about 1.445,
  allowing full jumps from 2-unit fridge and tree-trunk tops. Jumps from taller
  walls are clipped at the cap. Tree foliage is decorative, not a landable canopy.
- Client and server share bounds of ±23.5 units. The server still validates
  bounds and speed, not furniture or wall collision.
- The central aisle at x=0 is clear from spawn (0, 6) to the north-wall mirror
  approach at (0, -14); no bench detour is needed. The mirror integration uses
  a 3.2-by-2.6 surface centered at (0, 1.6, -15.8), facing south into the hall.

## Office Lounge pool table

Walk north through the entrance, then left into the living room. The oak-and-green
table stands at `(-5.3, -2.5)`, replacing the small ottoman beside the sofas. Its
2.6 × 4.8 envelope participates in player and third-person camera collision.
The felt is 0.75 units above the floor, leaving 0.65 units of clearance below the
standing first-person eye. The rails top out at 0.835; ball, cue, placement preview,
and camera aim heights all follow the shared felt height.
The south, east, and north rail approaches remain reachable from spawn.

Press E near a rail (or click the nearby pool prompt) to open first-person controls.
Join a free seat to take a cue, then walk around normally with it in your right
hand. The cue is visible to other players and in the mirror. Press E near the
table to line up from your actual standing position; the direction follows the
line from you through the white ball. Click the felt or use the fine-aim slider
for adjustments within 12°, and walk to another side for a larger direction change.
Stand 0.9–2.05 units from the cue ball so both hands can reach the cue without
stretching. The controls explain when to step closer or farther away.
Confirm with **Take the shot**; the panel then closes so you can walk again. Fouls expose a
semi-transparent cue-ball placement preview. Click the felt or use placement
sliders, then confirm **Place cue ball**. Other friends can watch without joining.
Escape or **Walk with cue** closes the controls without leaving the match.
**Leave match**, G while walking with the cue, leaving the office, or disconnecting
resets the rack. A player holding a drink must put it down before taking a cue.

Office bystanders see the current player's aiming stance and horizontal cue
without opening any pool controls. A shot has a shared pullback, forward strike,
and follow-through; the upright carried cue is hidden during that action.
Aim and stroke state is validated and broadcast by the server, and stale poses
expire automatically. Only the active player's aiming guide line is private.

The physics, turns, group assignment, fouls, and wins are server-owned. See
[the protocol](protocol.md#office-lounge-8-ball) for exact casual house rules.
There is no spin, called-pocket system, tournament break logic, or persistence.

Additional checks from `client/`:

```sh
# Run against this worktree's backend or same-origin proxy.
OFFICE_URL=http://127.0.0.1:8097 npm run smoke:pool
# Browser frontend URL; OFFICE_WS_URL is needed only for a separate backend.
OFFICE_URL=http://127.0.0.1:5191 OFFICE_WS_URL=ws://127.0.0.1:8097/ws npx playwright test tests/pool.spec.ts
```

Use a production build for browser regression checks: development dependency
optimization can reload the page as remote avatars first appear and reset identities.

## Verification

From `client/`:

```sh
npm ci
npm run check
npm run build
node scripts/test-world.mjs
npx playwright test tests/physics.spec.ts --grep "desk landing,|bench and planter|vertical sweep"
```

The collision check flood-fills the actual player-sized walkable area and
verifies that every room, garden destination, and north mirror approach is
accessible from spawn. It transpiles the self-contained `world.ts` using the
already installed TypeScript package and imports a JavaScript data URL; no
TypeScript loader or additional dependency is needed. Keep runtime imports out
of `world.ts` unless the script's loading strategy is updated too.

With the stack running, use `OFFICE_URL` to select the correct worktree's URL,
then run `npm run smoke` and `npm run test:e2e`. The world-specific browser test
explicitly selects third-person for world-axis movement, walks through the
entrance, into the studio, then back out past the old bounds.
It saves porch, studio, and garden screenshots under `client/test-results/`.
The first-person physics test walks through the studio doorway to the northern
desk at (-6, -12), lands on its desktop and monitor, and walks off. Short landing
approaches stop inside the browser's WebSocket send tick to avoid test-driver
latency carrying the player past the thin screen.

## Integrating alongside other agents

The source world branch did not modify `App.tsx`, `network.ts`, styles, or avatar
rendering. It is now merged into `updates`, preserving first-person controls,
articulated avatars, jump/punch physics, GIFs, voice, and cameras. The mirror is
mounted at the north end of the hallway. Shared screen geometry keeps monitor
rendering and landing collision aligned. The source worktree remains unchanged.

## Integration validation

- `node scripts/test-world.mjs`: passed, including door-edge radius checks,
  screen-height checks, the mirror approach, and 27,504 reachable sample points.
- The three pure tests in `tests/physics.spec.ts`: passed, covering desktop and
  monitor landings, walking off, bench/planter landings, walls as support,
  jumpable fences, absolute map bounds, thin-surface sweeps, and no mid-air jump.
- Frontend dependency install, type check, and build: passed (Vite retains its
  large-bundle warning).
- Backend race tests and vet: passed using Go 1.26 Docker containers.
- Isolated Compose build/start and network smoke: passed, including room chat,
  leaving, and reconnecting.
- Complete Playwright regression suite against the isolated merged stack:
  **24 passed** in 11.2 minutes, covering actions, animation, mirrors, GIFs,
  room chat, furniture landings, voice, webcams, combined media, and world navigation.
- Physical-GPU performance, real camera/microphone quality, cross-network/TURN
  connectivity, and a manual two-device session remain unverified.

## 8-ball validation

On the `feature/8ball` worktree:

- Frontend install, type check, and production build passed. The existing
  large-bundle warning remains; no dependencies or lockfile were changed.
- `go test ./...` and `go vet ./...` passed. `go test -race ./...` passed in the
  cached `golang:1.26` Docker image with read-only source and module-cache mounts.
  Windows-native race testing was unavailable because CGO is disabled.
- The world flood-fill passed, including the new rail approaches:
  26,722 walkable sample points remain connected to spawn.
- Network smoke and `smoke:pool` passed against the isolated local backend.
  Pool smoke covers reach, seats, turn authorization, settling, matching spectator
  positions, ball in hand when needed, disconnect reset, and reconnection.
- Final production-build browser checks for `pool.spec.ts`, `physics.spec.ts`,
  and `office.spec.ts`: **9 passed**. Includes two actual browser players, a
  separate protocol-peer/spectator test, first-person controls, mobile panel
  layout, ordinary movement/collision, and jumping.
- The earlier complete browser run was **49 passed / 5 failed**. One failure
  was the collider-list expectation missing the new table; it was corrected and
  passed in the final targeted run. Four remain unresolved: actions and fridge
  movement timeouts, plus appearance/character-preview tests querying `Top` and
  `Bottoms` selects that the current appearance UI does not expose. The complete
  suite was not rerun after the collider assertion fix.
- Compose image builds were blocked by Docker Hub DNS resolution. Production
  browser testing instead used a local Go backend and Vite's production preview.
- The unchanged dependency tree reports a critical `cross-spawn` audit finding
  (GHSA-ghv9-86vm-4v8m). Dependency remediation is outside this feature.
- Real-device manual play, physical-GPU performance, and precision billiards
  behavior remain unverified. This is a casual planar simulation, not tournament
  rules or a spin-capable physics model.

Height follow-up: lowered the felt from 1.045 to 0.75 units (29.5 cm), shortened
the legs, and tied rails, balls, cue, placement, collision, and camera aim to
`POOL_FELT_Y`. Type check, production build, world flood-fill, and five targeted
physics/pool tests passed, including first-person play and mobile screenshots on
a separate test server. The full regression suite was not rerun for this adjustment.

Shared aiming follow-up: `server/pool.go` now validates short-lived public aiming
and stroke state; `PoolTable.tsx` renders it for every office occupant, and
`Avatar.tsx` adds the leaning/arm pose without an observer UI dependency.
`poolMotion.ts` provides the shared cue-selection and stroke motion helpers.

- Type check, production build, backend tests, vet, and Linux-container race tests
  passed. Both ordinary network smoke and pool smoke passed.
- Three pure shared-motion tests passed. A real first-person browser bystander
  test passed against the final build: no pool commands, no open pool panel,
  public aim received, visible scene screenshot inspected, and multiple decreasing
  stroke samples received. The separate carry/walk/shot browser test also passed.
- In the combined pool run, seven checks passed and the two-WebGL-tab test timed
  out while initializing canvas input; a retry also timed out. That test remains
  unresolved. The full office suite and real-device manual play were not rerun.

Pose-alignment follow-up: `poolPose.ts` now supplies one visual pose for the cue,
both grip points, and the avatar's two-link arm solve. `PoolTable.tsx` updates this
pose once per frame, including the smoothed stroke; `Avatar.tsx` consumes the same
targets instead of estimating arm angles independently. The torso and feet keep
their stance during fine aiming; only the hands follow cue rotation. The bridge
stays planted while the rear hand slides with the cue. The local full-body legs
are hidden while aiming to avoid near-camera geometry clipping; the world-space
grip hands are visible to both the player and bystanders.

Fine aim is limited to ±12°, and the cue ball must be 0.9–2.05 units from the
standing player, with matching client and server checks. Larger changes require
walking to a new stance rather than stretching arms or floating the cue.

Validation: type check, production build, backend tests/vet/race tests, world
flood-fill, and both network smokes passed. Nine targeted pose, motion, reach,
first-person, and bystander checks passed against the final build. The arm test
checks both wrists against the actual cue grips over 180 stance/angle/stroke
combinations. Left/right aiming screenshots from the player's and bystander's
first-person views were inspected. The full office suite and the previously
timing-out two-WebGL-tab test were not rerun for this fix.
