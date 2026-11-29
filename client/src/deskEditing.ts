import { create } from 'zustand'

export const DESK_PARTS = [
  { id: 'top', label: 'Desktop', position: [1.1, 0.87, 0.55] },
  { id: 'chair', label: 'Chair', position: [0, 0.85, 1.55] },
  { id: 'screen', label: 'Screen', position: [0, 1.25, -0.2] },
  { id: 'lamp', label: 'Lamp', position: [1.05, 1.3, -0.4] },
  { id: 'keyboard', label: 'Keyboard', position: [0, 0.9, 0.3] },
  { id: 'items', label: 'Objects', position: [-1, 1.05, 0.35] },
  { id: 'poster', label: 'Poster', position: [0, 1.95, -0.32] },
  { id: 'details', label: 'Details & notes', position: [-0.5, 0.92, 0.65] },
] as const

export type DeskPart = typeof DESK_PARTS[number]['id']

// Shared by the in-world markers and the HTML inspector; no per-frame state writes.
export const useDeskEditing = create<{ desk: number | null; part: DeskPart }>(() => ({ desk: null, part: 'top' }))

export function selectDeskPart(part: DeskPart) {
  useDeskEditing.setState({ part })
}
