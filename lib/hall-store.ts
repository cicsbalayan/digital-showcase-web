"use client"

import { useSyncExternalStore } from "react"

/**
 * Shared by the page and the WebGL hall. `progress` is a float shot index
 * written on scroll and read every frame by the camera, so it lives outside
 * React state. `active` is the rounded shot, used for the floor plan and the
 * camera readout. `poses` holds the camera set-up chosen at each stop, and
 * `inside` is false once the visitor has scrolled past the hall.
 */
export type HallState = {
  active: number
  ready: boolean
  inside: boolean
  hovered: number | null
  poses: readonly number[]
}

type Listener = (state: HallState, prev: HallState) => void

const initial: HallState = { active: 0, ready: false, inside: true, hovered: null, poses: [] }
let state: HallState = initial
const listeners = new Set<Listener>()

export const hallMotion = {
  progress: 0,
  reduced: false,
}

/** Set by the page so a click on a painting can move to it or open it. */
export const hallNav: { open: (shot: number) => void; goTo: (shot: number) => void } = {
  open: () => {},
  goTo: () => {},
}

export const hallStore = {
  get: () => state,
  set(patch: Partial<HallState>) {
    const prev = state
    const next = { ...state, ...patch }
    if (
      next.active === prev.active &&
      next.ready === prev.ready &&
      next.inside === prev.inside &&
      next.hovered === prev.hovered &&
      next.poses === prev.poses
    )
      return
    state = next
    listeners.forEach((listener) => listener(state, prev))
  },
  /** Step the camera set-up at one stop forwards or backwards. */
  cyclePose(shot: number, count: number, step = 1) {
    if (count < 2) return
    const poses = [...state.poses]
    poses[shot] = (((poses[shot] ?? 0) + step) % count + count) % count
    hallStore.set({ poses })
  },
  /** Jump straight to one camera set-up at a stop. */
  setPose(shot: number, pose: number) {
    const poses = [...state.poses]
    poses[shot] = pose
    hallStore.set({ poses })
  },
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

export function useHall<T>(selector: (state: HallState) => T): T {
  return useSyncExternalStore(
    hallStore.subscribe,
    () => selector(hallStore.get()),
    () => selector(initial)
  )
}
