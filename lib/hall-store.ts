"use client"

import { useSyncExternalStore } from "react"

/**
 * Shared by the page and the WebGL hall. `progress` is a float shot index
 * written on scroll and read every frame by the camera, so it lives outside
 * React state. `active` is the rounded shot, used for the floor plan and the
 * camera readout. `poses` holds the camera set-up chosen at each stop.
 *
 * The hall is one stretch of a longer page, so three flags track where it is:
 * `near` turns true (and stays true) as the hall approaches, which loads the
 * 3D scene; `visible` is true while any of the hall is on screen, which keeps
 * the scene rendering; `inside` is true while the hall fills the middle of the
 * screen, which shows its controls and turns on its keyboard shortcuts.
 */
export type HallState = {
  active: number
  ready: boolean
  near: boolean
  visible: boolean
  inside: boolean
  hovered: number | null
  poses: readonly number[]
}

type Listener = (state: HallState, prev: HallState) => void

const initial: HallState = {
  active: 0,
  ready: false,
  near: false,
  visible: false,
  inside: false,
  hovered: null,
  poses: [],
}
let state: HallState = initial
const listeners = new Set<Listener>()

export const hallMotion = {
  progress: 0,
  reduced: false,
  /** Phones and tablets get a lighter scene. */
  lite: false,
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
    const keys = Object.keys(next) as (keyof HallState)[]
    if (keys.every((key) => next[key] === prev[key])) return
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
