"use client"

import { Suspense, useEffect, useMemo, useRef } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { ACESFilmicToneMapping, PMREMGenerator } from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"

import type { App } from "@/lib/apps"
import { buildHall } from "@/lib/hall"
import { hallMotion, hallStore } from "@/lib/hall-store"
import { CameraRig } from "./camera-rig"
import { Arch, Paintings, ReservedFrame, Room } from "./gallery"

const ROOM = "#070a14"

if (typeof window !== "undefined") {
  hallMotion.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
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

export default function HallCanvas({ apps, paused }: { apps: App[]; paused?: boolean }) {
  const { exhibits, shots, end } = useMemo(() => buildHall(apps), [apps])

  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: "high-performance", toneMapping: ACESFilmicToneMapping }}
      camera={{ fov: 40, position: [0, 2.6, 6], near: 0.05, far: 60 }}
      onPointerMissed={() => hallStore.set({ hovered: null })}
      frameloop={paused ? "never" : "always"}
      fallback={null}
    >
      <color attach="background" args={[ROOM]} />
      <fog attach="fog" args={[ROOM, 12, 40]} />
      <hemisphereLight args={["#8a98d0", "#0b0a10", 0.5]} />
      <ambientLight intensity={0.12} color="#3a4680" />
      <Environment />
      <CameraRig shots={shots} end={end} />
      <Room end={end} count={apps.length} />
      <Suspense fallback={null}>
        <Arch />
        <Paintings exhibits={exhibits} />
        <ReservedFrame end={end} shot={shots.length - 1} />
        <Ready />
      </Suspense>
    </Canvas>
  )
}
