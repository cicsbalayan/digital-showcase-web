"use client"

import { Component, Suspense, use, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { getImageProps } from "next/image"
import { useFrame, useLoader, useThree } from "@react-three/fiber"
import type { ThreeEvent } from "@react-three/fiber"
import {
  ExtrudeGeometry,
  MeshStandardMaterial,
  Object3D,
  Path,
  QuadraticBezierCurve3,
  Shape,
  SpotLight,
  Texture,
  TextureLoader,
  TubeGeometry,
  Vector3,
} from "three"

import { HALL, type Exhibit, type Placement, type Vec3 } from "@/lib/hall"
import { hallMotion, hallNav, hallStore } from "@/lib/hall-store"
import { paintTexture } from "./painting-filter"
import { blankCanvasTexture, fontsReady, plaqueTexture, portraitTexture, titleTexture } from "./textures"

/* ------------------------------------------------------------------ */
/* Materials                                                            */
/* ------------------------------------------------------------------ */

const mat = {
  gold: new MeshStandardMaterial({ color: "#c99d45", metalness: 0.92, roughness: 0.32 }),
  wall: new MeshStandardMaterial({ color: "#17203a", roughness: 0.88 }),
  wainscot: new MeshStandardMaterial({ color: "#0d1324", roughness: 0.6 }),
  pilaster: new MeshStandardMaterial({ color: "#121a30", roughness: 0.7 }),
  floor: new MeshStandardMaterial({ color: "#16181f", roughness: 0.22, metalness: 0.2 }),
  runner: new MeshStandardMaterial({ color: "#5c1020", roughness: 0.95 }),
  ceiling: new MeshStandardMaterial({ color: "#0a0e1b", roughness: 1 }),
  rope: new MeshStandardMaterial({ color: "#8a1428", roughness: 0.65 }),
  matboard: new MeshStandardMaterial({ color: "#e9e1cf", roughness: 0.9 }),
  fixture: new MeshStandardMaterial({ color: "#1b1d24", metalness: 0.6, roughness: 0.4 }),
}

/* ------------------------------------------------------------------ */
/* Assets                                                               */
/* ------------------------------------------------------------------ */

let fontsPromise: Promise<void> | null = null
function useFonts() {
  fontsPromise ??= fontsReady()
  use(fontsPromise)
}

/**
 * Screenshots go through the Next image optimizer so phones fetch a small
 * copy. Icons (.ico/.svg) are loaded as they are.
 */
export function textureUrl(src: string) {
  if (!/\.(png|jpe?g|webp)$/i.test(src)) return src
  // getImageProps picks the 2x candidate, so this asks for 828 or 1920 px.
  const width = hallMotion.lite ? 384 : 960
  return getImageProps({ src, alt: "", width, height: Math.round(width * 0.56), quality: 75 }).props.src
}

export function paintingSource(exhibit: Exhibit) {
  return exhibit.app.screenshots[0] ?? exhibit.app.icon
}

function fit(aspect: number, maxW = 2.7, maxH = 1.75) {
  return aspect > maxW / maxH ? [maxW, maxW / aspect] : [maxH * aspect, maxH]
}

function frameGeometry(w: number, h: number, border: number) {
  const ow = w / 2 + border
  const oh = h / 2 + border
  const shape = new Shape()
  shape.moveTo(-ow, -oh)
  shape.lineTo(ow, -oh)
  shape.lineTo(ow, oh)
  shape.lineTo(-ow, oh)
  shape.closePath()
  const hole = new Path()
  hole.moveTo(-w / 2, -h / 2)
  hole.lineTo(-w / 2, h / 2)
  hole.lineTo(w / 2, h / 2)
  hole.lineTo(w / 2, -h / 2)
  hole.closePath()
  shape.holes.push(hole)
  return new ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 3,
  })
}

function useDispose<T extends { dispose: () => void }>(value: T) {
  useEffect(() => () => value.dispose(), [value])
  return value
}

/* ------------------------------------------------------------------ */
/* Lighting                                                             */
/* ------------------------------------------------------------------ */

/** The lamp hanging from the ceiling above each painting. */
function Fixture({ at }: { at: Vec3 }) {
  return (
    <group position={at}>
      <mesh material={mat.fixture} position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.3]} />
      </mesh>
      <mesh material={mat.fixture}>
        <cylinderGeometry args={[0.07, 0.11, 0.18, 16]} />
      </mesh>
    </group>
  )
}

/** Where the spot for one stop hangs, what it lights, and how bright. */
export type StopLight = { from: Vec3; to: Vec3; base: number }

/** One light per stop: none at the entrance (the arch has its own). */
export function hallLights(exhibits: Exhibit[], end: number): (StopLight | null)[] {
  const reserved = reservedPlacement(end)
  return [
    null,
    ...exhibits.map((e) => ({ from: spotFor(e.placement), to: e.placement.position, base: 38 })),
    { from: reservedSpot(end), to: reserved.position, base: 42 },
  ]
}

/**
 * A small, fixed set of spotlights that follows the visitor down the hall,
 * lighting the stops around the live one. Every light costs shading work on
 * every pixel, so a light per painting would get slower with each new
 * project. Slot k always serves the stops where stop % size == k, so the
 * slots never collide; a slot fades out before it moves on to its next stop.
 * The live exhibit burns brighter.
 */
export function SpotPool({ lights, size }: { lights: (StopLight | null)[]; size: number }) {
  const targets = useMemo(() => Array.from({ length: size }, () => new Object3D()), [size])
  const refs = useRef<(SpotLight | null)[]>([])
  /** The stop each slot is lighting, or -1. */
  const serving = useRef<number[]>([])

  useFrame((state, dt) => {
    const { active, hovered } = hallStore.get()
    const first = Math.max(0, active - 1)
    let moving = false
    for (let k = 0; k < size; k++) {
      const light = refs.current[k]
      if (!light) continue
      const current = serving.current[k] ?? -1
      const stop = first + ((((k - first) % size) + size) % size)
      const want = lights[stop] ? stop : -1
      if (current !== want) {
        if (current >= 0 && light.intensity > 0.5) {
          light.intensity -= light.intensity * Math.min(1, dt * 8)
          moving = true
          continue
        }
        serving.current[k] = want
        light.intensity = 0
        const next = lights[want]
        if (next) {
          light.position.set(...next.from)
          light.target.position.set(...next.to)
        }
      }
      const lit = serving.current[k]
      const def = lights[lit]
      const goal = def ? def.base * (active === lit ? 1.35 : hovered === lit ? 1.15 : 0.75) : 0
      light.intensity += (goal - light.intensity) * Math.min(1, dt * 3)
      if (Math.abs(goal - light.intensity) > 0.05) moving = true
    }
    if (moving) state.invalidate()
  })

  return (
    <>
      {targets.map((target, k) => (
        <group key={k}>
          <primitive object={target} />
          <spotLight
            ref={(light: SpotLight | null) => {
              refs.current[k] = light
            }}
            target={target}
            angle={0.5}
            penumbra={0.75}
            decay={2}
            distance={0}
            intensity={0}
            color="#ffe2b0"
          />
        </group>
      ))}
    </>
  )
}

function spotFor(p: Placement): Vec3 {
  const [x, , z] = p.position
  const [nx, , nz] = p.normal
  return [x + nx * 1.5, HALL.height - 0.45, z + nz * 1.5]
}

/** The empty frame on the far wall. */
function reservedPlacement(end: number): Placement {
  return { position: [0, HALL.hang + 0.15, end], normal: [0, 0, 1], rotationY: 0 }
}

function reservedSpot(end: number): Vec3 {
  return [0, HALL.height - 0.45, end + 1.6]
}

/* ------------------------------------------------------------------ */
/* Paintings                                                            */
/* ------------------------------------------------------------------ */

const BORDER = 0.16
const MAT = 0.11

function Framed({
  texture,
  title,
  byline,
  number,
  placement,
  shot,
  raised = true,
}: {
  texture: Texture
  title: string
  byline: string
  number: string
  placement: Placement
  shot: number
  /** Whether the surface has paint relief. Off for the blank canvas. */
  raised?: boolean
}) {
  const image = texture.image as { width: number; height: number }
  const [w, h] = fit(image.width / image.height)
  const frame = useDispose(useMemo(() => frameGeometry(w + MAT * 2, h + MAT * 2, BORDER), [w, h]))
  const plaque = useDispose(useMemo(() => plaqueTexture(title, byline, number), [title, byline, number]))

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    hallStore.set({ hovered: shot })
    document.body.style.cursor = "pointer"
  }
  const out = () => {
    if (hallStore.get().hovered === shot) hallStore.set({ hovered: null })
    document.body.style.cursor = ""
  }
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (hallStore.get().active === shot) hallNav.open(shot)
    else hallNav.goTo(shot)
  }

  useEffect(() => () => {
    document.body.style.cursor = ""
  }, [])

  const plaqueY = -(h / 2 + MAT + BORDER) - 0.32

  return (
    <group position={placement.position} rotation={[0, placement.rotationY, 0]}>
      <group onPointerOver={over} onPointerOut={out} onClick={click}>
        <mesh geometry={frame} material={mat.gold} position={[0, 0, 0.045]} />
        <mesh material={mat.matboard} position={[0, 0, 0.03]}>
          <planeGeometry args={[w + MAT * 2, h + MAT * 2]} />
        </mesh>
        <mesh position={[0, 0, 0.034]}>
          <planeGeometry args={[w, h]} />
          {/* Lit, with the paint itself as relief, so the spotlight catches
              brush strokes as the camera moves. A little emission keeps the
              painting readable outside the pool of light. */}
          <meshStandardMaterial
            map={texture}
            bumpMap={raised ? texture : null}
            bumpScale={1.6}
            roughness={0.58}
            metalness={0}
            emissiveMap={texture}
            emissive="#ffffff"
            emissiveIntensity={0.32}
          />
        </mesh>
      </group>
      <group position={[0, plaqueY, 0.02]}>
        <mesh material={mat.gold}>
          <boxGeometry args={[0.74, 0.25, 0.025]} />
        </mesh>
        <mesh position={[0, 0, 0.0135]}>
          <planeGeometry args={[0.7, 0.219]} />
          <meshStandardMaterial map={plaque} metalness={0.55} roughness={0.38} />
        </mesh>
      </group>
    </group>
  )
}

function Stanchions({ placement }: { placement: Placement }) {
  const rope = useDispose(
    useMemo(() => {
      const curve = new QuadraticBezierCurve3(
        new Vector3(-1.55, 0.9, 0),
        new Vector3(0, 0.55, 0),
        new Vector3(1.55, 0.9, 0)
      )
      return new TubeGeometry(curve, 32, 0.024, 8, false)
    }, [])
  )
  const [x, , z] = placement.position
  return (
    <group position={[x, 0, z]} rotation={[0, placement.rotationY, 0]}>
      <group position={[0, 0, 1.05]}>
        {[-1.55, 1.55].map((sx) => (
          <group key={sx} position={[sx, 0, 0]}>
            <mesh material={mat.gold} position={[0, 0.02, 0]}>
              <cylinderGeometry args={[0.15, 0.17, 0.04, 24]} />
            </mesh>
            <mesh material={mat.gold} position={[0, 0.47, 0]}>
              <cylinderGeometry args={[0.022, 0.026, 0.9, 12]} />
            </mesh>
            <mesh material={mat.gold} position={[0, 0.94, 0]}>
              <sphereGeometry args={[0.05, 16, 12]} />
            </mesh>
          </group>
        ))}
        <mesh geometry={rope} material={mat.rope} />
      </group>
    </group>
  )
}

function PaintedExhibit({ exhibit, shot, source }: { exhibit: Exhibit; shot: number; source: Texture }) {
  const gl = useThree((state) => state.gl)
  const texture = useMemo(
    () => paintTexture(gl, source, exhibit.app.slug, exhibit.index + 1),
    [gl, source, exhibit]
  )
  return (
    <Framed
      texture={texture}
      title={exhibit.app.name}
      byline={exhibit.app.author}
      number={String(exhibit.index + 1).padStart(2, "0")}
      placement={exhibit.placement}
      shot={shot}
    />
  )
}

/** Apps without screenshots get a still life of their icon, then painted. */
function IconExhibit({ exhibit, shot, icon }: { exhibit: Exhibit; shot: number; icon: Texture }) {
  const source = useDispose(
    useMemo(
      () =>
        portraitTexture({
          title: exhibit.app.name,
          caption: exhibit.app.tagline.length > 64 ? "" : exhibit.app.tagline,
          icon: icon.image as HTMLImageElement,
        }),
      [exhibit, icon]
    )
  )
  return <PaintedExhibit exhibit={exhibit} shot={shot} source={source} />
}

/** Paintings that load with the hall, so the opening view is complete. */
const EAGER = 2
/** How many stops ahead of the visitor the next paintings start loading. */
const AHEAD = 3

/** Highest stop whose painting should be loaded. Only ever grows. */
function useReach() {
  const [reach, setReach] = useState(EAGER)
  useEffect(() => {
    const grow = () => setReach((r) => Math.max(r, hallStore.get().active + AHEAD))
    grow()
    return hallStore.subscribe(grow)
  }, [])
  return reach
}

/**
 * Keeps one bad image path from taking down the whole hall: that exhibit
 * hangs a blank canvas instead, and the console says which file failed.
 */
class PaintingBoundary extends Component<{ slug: string; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.warn(`Hall of Fame: could not load the painting for "${this.props.slug}".`, error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function ExhibitPainting({ exhibit, shot }: { exhibit: Exhibit; shot: number }) {
  const texture = useLoader(TextureLoader, textureUrl(paintingSource(exhibit)))
  return exhibit.app.screenshots.length > 0 ? (
    <PaintedExhibit exhibit={exhibit} shot={shot} source={texture} />
  ) : (
    <IconExhibit exhibit={exhibit} shot={shot} icon={texture} />
  )
}

function MissingExhibit({ exhibit, shot }: { exhibit: Exhibit; shot: number }) {
  const texture = useDispose(
    useMemo(() => blankCanvasTexture(exhibit.app.name, "Picture coming soon"), [exhibit])
  )
  return (
    <Framed
      texture={texture}
      title={exhibit.app.name}
      byline={exhibit.app.author}
      number={String(exhibit.index + 1).padStart(2, "0")}
      placement={exhibit.placement}
      shot={shot}
      raised={false}
    />
  )
}

export function Paintings({ exhibits }: { exhibits: Exhibit[] }) {
  useFonts()
  const reach = useReach()

  return (
    <>
      {exhibits.map((exhibit, i) => {
        const shot = i + 1
        const painting = (
          <PaintingBoundary slug={exhibit.app.slug} fallback={<MissingExhibit exhibit={exhibit} shot={shot} />}>
            <ExhibitPainting exhibit={exhibit} shot={shot} />
          </PaintingBoundary>
        )
        return (
          <group key={exhibit.app.slug}>
            {/* The first paintings hold back the hall's fade-in; the rest
                appear on their own as the visitor walks towards them. */}
            {i < EAGER ? painting : shot <= reach ? <Suspense fallback={null}>{painting}</Suspense> : null}
            <Stanchions placement={exhibit.placement} />
            <Fixture at={spotFor(exhibit.placement)} />
          </group>
        )
      })}
    </>
  )
}

/** The empty frame at the far wall, waiting for the next project. */
export function ReservedFrame({ end, shot }: { end: number; shot: number }) {
  useFonts()
  const texture = useDispose(
    useMemo(
      () => blankCanvasTexture("Your project here", "This wall is saved for the next student build"),
      []
    )
  )
  const placement = reservedPlacement(end)
  return (
    <>
      <Framed
        texture={texture}
        title="Reserved"
        byline="Open to every student"
        number="—"
        placement={placement}
        shot={shot}
        raised={false}
      />
      <Fixture at={reservedSpot(end)} />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Architecture                                                         */
/* ------------------------------------------------------------------ */

function Box({
  size,
  position,
  material,
}: {
  size: Vec3
  position: Vec3
  material: MeshStandardMaterial
}) {
  return (
    <mesh position={position} material={material}>
      <boxGeometry args={size} />
    </mesh>
  )
}

export function Room({ end, count }: { end: number; count: number }) {
  const W = HALL.width
  const H = HALL.height
  const L = HALL.entranceZ - end
  const cz = (HALL.entranceZ + end) / 2

  const bays = useMemo(() => {
    const zs: number[] = []
    for (let k = 0; k <= count; k++) zs.push(HALL.firstZ + HALL.spacing / 2 - k * HALL.spacing)
    return zs
  }, [count])

  return (
    <group>
      {/* Floor, runner and its gold edging */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, cz]} material={mat.floor}>
        <planeGeometry args={[W, L]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, cz - 0.5]} material={mat.runner}>
        <planeGeometry args={[2.1, L - 2]} />
      </mesh>
      {[-1.08, 1.08].map((x) => (
        <mesh key={x} rotation-x={-Math.PI / 2} position={[x, 0.006, cz - 0.5]} material={mat.gold}>
          <planeGeometry args={[0.06, L - 2]} />
        </mesh>
      ))}

      {/* Walls */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            position={[(side * W) / 2, H / 2, cz]}
            rotation-y={(-side * Math.PI) / 2}
            material={mat.wall}
          >
            <planeGeometry args={[L, H]} />
          </mesh>
          <Box size={[0.06, 1.05, L]} position={[side * (W / 2 - 0.03), 0.525, cz]} material={mat.wainscot} />
          <Box size={[0.09, 0.045, L]} position={[side * (W / 2 - 0.045), 1.07, cz]} material={mat.gold} />
          <Box size={[0.2, 0.34, L]} position={[side * (W / 2 - 0.1), H - 0.17, cz]} material={mat.wainscot} />
          <Box size={[0.22, 0.04, L]} position={[side * (W / 2 - 0.11), H - 0.36, cz]} material={mat.gold} />
          {bays.map((z) => (
            <group key={z} position={[side * (W / 2 - 0.1), 0, z]}>
              <Box size={[0.2, H - 0.5, 0.5]} position={[0, (H - 0.5) / 2, 0]} material={mat.pilaster} />
              <Box size={[0.26, 0.3, 0.6]} position={[0, 0.15, 0]} material={mat.wainscot} />
              <Box size={[0.26, 0.12, 0.6]} position={[0, H - 0.56, 0]} material={mat.gold} />
            </group>
          ))}
        </group>
      ))}

      {/* End and entrance walls */}
      <mesh position={[0, H / 2, end]} material={mat.wall}>
        <planeGeometry args={[W, H]} />
      </mesh>
      <Box size={[W, 1.05, 0.06]} position={[0, 0.525, end + 0.03]} material={mat.wainscot} />
      <Box size={[W, 0.045, 0.09]} position={[0, 1.07, end + 0.045]} material={mat.gold} />
      <mesh position={[0, H / 2, HALL.entranceZ]} rotation-y={Math.PI} material={mat.wall}>
        <planeGeometry args={[W, H]} />
      </mesh>

      {/* Ceiling with cross beams at every bay */}
      <mesh rotation-x={Math.PI / 2} position={[0, H, cz]} material={mat.ceiling}>
        <planeGeometry args={[W, L]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, H - 0.01, cz - 0.5]}>
        <planeGeometry args={[1.3, L - 3]} />
        <meshBasicMaterial color="#1c2440" />
      </mesh>
      {bays.map((z) => (
        <Box key={z} size={[W, 0.26, 0.36]} position={[0, H - 0.13, z]} material={mat.wainscot} />
      ))}
    </group>
  )
}

export function Arch() {
  useFonts()
  const title = useDispose(useMemo(() => titleTexture("HALL OF FAME", "Student work of CICS Balayan"), []))
  const W = HALL.width
  const z = HALL.archZ
  const colH = 3.45
  return (
    <group position={[0, 0, z]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (W / 2 - 0.55), 0, 0]}>
          <Box size={[0.8, 0.32, 0.8]} position={[0, 0.16, 0]} material={mat.wainscot} />
          <mesh material={mat.pilaster} position={[0, colH / 2, 0]}>
            <cylinderGeometry args={[0.3, 0.33, colH, 32]} />
          </mesh>
          <Box size={[0.78, 0.16, 0.78]} position={[0, colH - 0.08, 0]} material={mat.gold} />
        </group>
      ))}
      <Box size={[W, HALL.height - colH, 0.7]} position={[0, (HALL.height + colH) / 2, 0]} material={mat.wainscot} />
      <Box size={[W, 0.05, 0.74]} position={[0, colH + 0.02, 0]} material={mat.gold} />
      <mesh position={[0, colH + 0.72, 0.36]}>
        <planeGeometry args={[6.2, (6.2 * 360) / 2048]} />
        <meshBasicMaterial map={title} transparent toneMapped={false} />
      </mesh>
      <pointLight position={[0, colH - 0.6, 1.6]} intensity={6} distance={5} decay={2} color="#ffd9a0" />
    </group>
  )
}
