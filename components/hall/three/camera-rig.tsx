"use client"

import { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { PerspectiveCamera, Vector3 } from "three"

import { HALL, lensToFov, type Pose, type Shot } from "@/lib/hall"
import { hallMotion, hallStore } from "@/lib/hall-store"

const a = new Vector3()
const b = new Vector3()
const ta = new Vector3()
const tb = new Vector3()
const wantPos = new Vector3()
const wantLook = new Vector3()

/** Smooth hold-then-move curve so each painting gets a moment of stillness. */
function dwell(t: number) {
  const x = Math.min(1, Math.max(0, (t - 0.18) / 0.64))
  return x * x * (3 - 2 * x)
}

function poseOf(shots: Shot[], i: number): Pose {
  const shot = shots[i]
  const chosen = hallStore.get().poses[i] ?? shot.initial
  return shot.poses[chosen] ?? shot.poses[0]
}

/**
 * Films the hall. Scroll position picks a point between two stops; the
 * camera eases toward it, so scrolling walks you painting to painting. At
 * each stop the camera uses the set-up the visitor picked (or the stop's
 * default), and changing it glides the camera to the new position and lens.
 *
 * The canvas renders on demand: the rig asks for frames while the visitor
 * scrolls and until the camera has settled, then the scene goes still. On
 * desktop the camera keeps a slow idle sway, which needs every frame.
 */
export function CameraRig({ shots, end }: { shots: Shot[]; end: number }) {
  const get = useThree((s) => s.get)
  const invalidate = useThree((s) => s.invalidate)
  const look = useMemo(() => new Vector3(...shots[0].poses[0].target), [shots])
  const pointer = useRef({ x: 0, y: 0 })
  const offset = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const camera = get().camera as PerspectiveCamera
    const first = shots[0].poses[shots[0].initial]
    if (hallMotion.reduced) camera.position.set(...first.position)
    else camera.position.set(0, 2.6, HALL.entranceZ - 0.3)
    camera.fov = lensToFov(first.lens)
    camera.lookAt(look)
  }, [get, look, shots])

  // Wake the scene when the visitor scrolls or anything in the hall changes.
  useEffect(() => {
    const wake = () => invalidate()
    window.addEventListener("scroll", wake, { passive: true })
    const unsubscribe = hallStore.subscribe(wake)
    return () => {
      window.removeEventListener("scroll", wake)
      unsubscribe()
    }
  }, [invalidate])

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1
      invalidate()
    }
    window.addEventListener("pointermove", move, { passive: true })
    return () => window.removeEventListener("pointermove", move)
  }, [invalidate])

  const place = (pose: Pose, pos: Vector3, tgt: Vector3, pull: number) => {
    tgt.set(...pose.target)
    pos.set(...pose.position).sub(tgt).multiplyScalar(pull).add(tgt)
    const m = 0.35
    pos.x = Math.min(HALL.width / 2 - m, Math.max(-HALL.width / 2 + m, pos.x))
    pos.y = Math.min(HALL.height - 0.3, Math.max(0.45, pos.y))
    pos.z = Math.min(HALL.entranceZ - m, Math.max(end + m, pos.z))
  }

  useFrame((state, dt) => {
    const camera = state.camera as PerspectiveCamera
    const step = Math.min(dt, 0.1)
    const { width: w, height: h } = state.size
    const aspect = w / h

    // Frame the subject beside the placard: right of it on desktop,
    // above it on phones.
    const wantX = w >= 1024 ? -0.17 * w : 0
    const wantY = w < 1024 ? (aspect < 1 ? 0.19 : 0.12) * h : 0
    const k = hallMotion.reduced ? 1 : 1 - Math.exp(-4 * step)
    offset.current.x += (wantX - offset.current.x) * k
    offset.current.y += (wantY - offset.current.y) * k
    camera.setViewOffset(w, h, offset.current.x, offset.current.y, w, h)

    // Tall screens stand further back and shoot wider so paintings still fit.
    const pull = aspect < 0.8 ? Math.min(1.75, 0.95 / aspect) : aspect < 1.3 ? 1.2 : 1
    const widen = aspect < 0.8 ? 1.45 : aspect < 1.3 ? 1.2 : 1

    const p = Math.min(Math.max(hallMotion.progress, 0), shots.length - 1)
    const i = Math.floor(p)
    const j = Math.min(i + 1, shots.length - 1)
    const f = hallMotion.reduced ? Math.round(p - i) : dwell(p - i)
    const from = poseOf(shots, i)
    const to = poseOf(shots, j)
    place(from, a, ta, pull)
    place(to, b, tb, pull)
    wantPos.lerpVectors(a, b, f)
    wantLook.lerpVectors(ta, tb, f)
    const wantFov = Math.min(75, (lensToFov(from.lens) * (1 - f) + lensToFov(to.lens) * f) * widen)

    const sway = !hallMotion.reduced && !hallMotion.lite
    if (!hallMotion.reduced) {
      const d = wantPos.distanceTo(wantLook)
      const t = sway ? state.clock.elapsedTime : 0
      wantPos.x += pointer.current.x * 0.035 * d + Math.sin(t * 0.45) * 0.008 * d
      wantPos.y += -pointer.current.y * 0.025 * d + Math.sin(t * 0.31) * 0.006 * d
    }

    const ease = hallMotion.reduced ? 1 : 1 - Math.exp(-2.6 * step)
    camera.position.lerp(wantPos, ease)
    look.lerp(wantLook, ease)
    camera.lookAt(look)
    if (Math.abs(camera.fov - wantFov) > 0.01) {
      camera.fov += (wantFov - camera.fov) * ease
      camera.updateProjectionMatrix()
    }

    const settling =
      camera.position.distanceToSquared(wantPos) > 4e-6 ||
      look.distanceToSquared(wantLook) > 4e-6 ||
      Math.abs(camera.fov - wantFov) > 0.01 ||
      Math.abs(offset.current.x - wantX) > 0.5 ||
      Math.abs(offset.current.y - wantY) > 0.5
    if (sway || settling) state.invalidate()
  })

  return null
}
