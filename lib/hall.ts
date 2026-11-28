import type { App } from "@/lib/apps"

/**
 * Layout of the 3D Hall of Fame, shared by the page (placards, camera
 * controls) and the WebGL scene. Units are metres. The hall runs down -Z from
 * the entrance; paintings alternate between the left and right walls.
 */

export type Vec3 = [number, number, number]

export const HALL = {
  width: 8,
  height: 5.2,
  spacing: 4.6,
  firstZ: -6,
  /** Centre height of every painting. */
  hang: 2.25,
  entranceZ: 6.5,
  archZ: -2.4,
} as const

export type Placement = {
  /** Centre of the painting, on the wall surface. */
  position: Vec3
  /** Points from the wall into the room. */
  normal: Vec3
  rotationY: number
}

/** One camera set-up: where it stands, what it looks at, and its lens. */
export type Pose = {
  name: string
  position: Vec3
  target: Vec3
  /** Focal length in mm (full-frame equivalent). Sets the field of view. */
  lens: number
}

export type Shot = {
  id: string
  /** Short label for the floor plan, e.g. "01". */
  short: string
  title: string
  poses: Pose[]
  /** The pose this stop opens on. */
  initial: number
}

export type Exhibit = {
  app: App
  index: number
  placement: Placement
}

/**
 * Camera set-ups available at every painting. Each painting opens on a
 * different one (cycled by index) and visitors can switch between them.
 *  d: distance out from the wall, along: offset down the hall,
 *  dy: camera height relative to the painting's centre,
 *  ta / ty: where on the painting the camera aims.
 */
const ANGLES = [
  { name: "Head-on", lens: 35, d: 5.2, along: 0, dy: -0.45, ta: 0, ty: 0 },
  { name: "Three-quarter", lens: 40, d: 4.4, along: -3.4, dy: -0.35, ta: 0.3, ty: 0 },
  { name: "Low angle", lens: 24, d: 2.5, along: 0.9, dy: -1.45, ta: 0, ty: 0.25 },
  { name: "Over the rope", lens: 35, d: 4.2, along: 2.1, dy: 1.15, ta: 0, ty: -0.25 },
  { name: "Close study", lens: 50, d: 2.1, along: -0.7, dy: -0.25, ta: 0.25, ty: -0.15 },
  { name: "Across the hall", lens: 50, d: 7.3, along: -1.3, dy: 0.05, ta: 0, ty: 0 },
] as const

export const ANGLE_COUNT = ANGLES.length

export function placementFor(index: number): Placement {
  const left = index % 2 === 0
  const x = (left ? -1 : 1) * (HALL.width / 2)
  const z = HALL.firstZ - index * HALL.spacing
  return {
    position: [x, HALL.hang, z],
    normal: [left ? 1 : -1, 0, 0],
    rotationY: left ? Math.PI / 2 : -Math.PI / 2,
  }
}

export function endZ(count: number) {
  return HALL.firstZ - Math.max(count - 1, 0) * HALL.spacing - 6
}

export function exhibitId(slug: string) {
  return `exhibit-${slug}`
}

export const ENTRANCE_ID = "hall-of-fame"
export const RESERVED_ID = "your-frame"

function posesFor(placement: Placement): Pose[] {
  const [px, py, pz] = placement.position
  const [nx] = placement.normal
  // "Down the hall" is -Z for both walls.
  return ANGLES.map((angle) => ({
    name: angle.name,
    lens: angle.lens,
    position: [px + nx * angle.d, py + angle.dy, pz - angle.along],
    target: [px, py + angle.ty, pz - angle.ta],
  }))
}

export function buildHall(apps: App[]) {
  const exhibits: Exhibit[] = apps.map((app, index) => ({
    app,
    index,
    placement: placementFor(index),
  }))

  const end = endZ(apps.length)
  const middle = (HALL.firstZ + end) / 2

  const shots: Shot[] = [
    {
      id: ENTRANCE_ID,
      short: "In",
      title: "Entrance",
      initial: 0,
      poses: [
        {
          name: "Grand entrance",
          lens: 28,
          position: [0, 1.65, 5.2],
          target: [0, 2.85, -12],
        },
        {
          name: "Crane shot",
          lens: 24,
          position: [2.6, 4.55, 5.6],
          target: [-0.6, 1.2, middle],
        },
        {
          name: "Under the arch",
          lens: 35,
          position: [-1.4, 0.7, HALL.archZ + 2.2],
          target: [0.4, 4.1, HALL.archZ],
        },
      ],
    },
    ...exhibits.map(({ app, index, placement }) => ({
      id: exhibitId(app.slug),
      short: String(index + 1).padStart(2, "0"),
      title: app.name,
      initial: index % ANGLES.length,
      poses: posesFor(placement),
    })),
    {
      id: RESERVED_ID,
      short: "You",
      title: "Your frame",
      initial: 0,
      poses: [
        {
          name: "Reserved wall",
          lens: 35,
          position: [0.7, 1.9, end + 5],
          target: [0, HALL.hang + 0.15, end],
        },
        {
          name: "Down the hall",
          lens: 50,
          position: [-0.9, 1.7, end + 13],
          target: [0, HALL.hang, end],
        },
      ],
    },
  ]

  return { exhibits, shots, end }
}

/** Vertical field of view, in degrees, for a full-frame lens. */
export function lensToFov(lens: number) {
  return (2 * Math.atan(12 / lens) * 180) / Math.PI
}
