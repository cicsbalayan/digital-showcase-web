"use client"

import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { ACESFilmicToneMapping, PMREMGenerator } from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"

import type { App } from "@/lib/apps"
import { buildHall } from "@/lib/hall"
import { hallMotion, hallStore } from "@/lib/hall-store"
import { CameraRig } from "./camera-rig"
import { Arch, Paintings, ReservedFrame, Room, SpotPool, hallLights } from "./gallery"

const ROOM = "#070a14"

if (typeof window !== "undefined") {
  hallMotion.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  // Phones and tablets: fewer lights, lower resolution, no idle camera sway.
  hallMotion.lite = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768
}

/** Highest and lowest render resolution, as a multiple of CSS pixels. */
function dprRange() {
  return hallMotion.lite ? { max: 1.25, min: 0.8 } : { max: 1.75, min: 1 }
}

/** Soft studio reflections so the gilt frames read as metal. */
function Environment() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const { gl, scene } = get()
    const pmrem = new PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.22
    return () => {
      scene.environment = null
      env.dispose()
      pmrem.dispose()
    }
  }, [get])
  return null
}

/** Flags the scene as ready once it has drawn a couple of frames. */
function Ready() {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 3) hallStore.set({ ready: true })
  })
  return null
}

/**
 * The scene renders on demand. `invalidate` is ignored while paused, so ask
 * for a frame again once the hall is back on screen.
 */
function Wake({ paused }: { paused?: boolean }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (paused) return
    const id = requestAnimationFrame(() => invalidate())
    return () => cancelAnimationFrame(id)
  }, [paused, invalidate])
  return null
}

/**
 * Watches steady frame times while the camera moves and lowers the render
 * resolution a step at a time when the device can't hold 45 fps. Gaps and
 * one-off stalls (loading a painting) are ignored.
 */
function AdaptiveResolution({ dpr, min, onDrop }: { dpr: number; min: number; onDrop: (dpr: number) => void }) {
  const run = useRef({ frames: 0, time: 0, skip: 30 })
  useFrame((_, dt) => {
    const r = run.current
    if (dt > 0.1) {
      r.frames = 0
      r.time = 0
      return
    }
    if (r.skip > 0) {
      r.skip--
      return
    }
    r.frames++
    r.time += dt
    if (r.frames < 40) return
    const fps = r.frames / r.time
    r.frames = 0
    r.time = 0
    if (fps < 45 && dpr > min) {
      r.skip = 30
      onDrop(Math.max(min, Math.round((dpr - 0.25) * 100) / 100))
    }
  })
  return null
}

export default function HallCanvas({ apps, paused }: { apps: App[]; paused?: boolean }) {
  const { exhibits, shots, end } = useMemo(() => buildHall(apps), [apps])
  const lights = useMemo(() => hallLights(exhibits, end), [exhibits, end])
  const range = dprRange()
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, range.max))

  return (
    <Canvas
      dpr={dpr}
      gl={{ antialias: true, powerPreference: "high-performance", toneMapping: ACESFilmicToneMapping }}
      camera={{ fov: 40, position: [0, 2.6, 6], near: 0.05, far: 60 }}
      onPointerMissed={() => hallStore.set({ hovered: null })}
      frameloop={paused ? "never" : "demand"}
      fallback={null}
    >
      <color attach="background" args={[ROOM]} />
      <fog attach="fog" args={[ROOM, 12, 40]} />
      <hemisphereLight args={["#8a98d0", "#0b0a10", 0.5]} />
      <ambientLight intensity={0.12} color="#3a4680" />
      <Environment />
      <Wake paused={paused} />
      <AdaptiveResolution dpr={dpr} min={range.min} onDrop={setDpr} />
      <CameraRig shots={shots} end={end} />
      <Room end={end} count={apps.length} />
      {/* A fixed number of spotlights, so lighting cost stays flat however
          many paintings hang in the hall. Outside Suspense so shaders compile
          once, with the final light count. */}
      <SpotPool lights={lights} size={hallMotion.lite ? 3 : 4} />
      <Suspense fallback={null}>
        <Arch />
        <Paintings exhibits={exhibits} />
        <ReservedFrame end={end} shot={shots.length - 1} />
        <Ready />
      </Suspense>
    </Canvas>
  )
}
