# Touch-the-thing desk editing

Sit at a desk with **E**, then claim it if it is free. Your own desk opens a
compact inspector with clickable **+** markers for the desktop, chair, screen,
lamp, keyboard, objects, poster, and details. The labeled **Desk parts** buttons
provide the same choices using keyboard navigation. Only the selected part's
settings are shown; text edits and existing image-link validation are preserved.
Name, mood, status, notes, and desk release live under **Details & notes**.

The full desk is framed in the live room, beside the inspector on desktop or
above its fixed-height bottom sheet on narrow screens. Selecting a part or
resizing the window refits the view to the free space. No second renderer,
new dependencies, or protocol changes are needed.

## Camera trade-off

The seated eye position cannot show both the chair and the whole tabletop.
While editing only, an elevated, pulled-back inspection pose temporarily
overrides the normal camera. This is not literal seated first person, but it
does not change the selected view mode, move the player, or enable orbit
controls. Done or Escape removes the markers, restores the normal camera
projection and returns to the seated view. Press E afterwards to stand up.
Other people and room objects remain live; they can still pass in front of the
desk. Claims, visits, and friends' notes keep their existing behavior.

## Verification

`client/tests/desks.spec.ts` covers marker-based selection, inspector navigation,
live updates, image validation, persistence, visits, notes, release, and marker
clearance from the inspector at desktop and mobile sizes.
