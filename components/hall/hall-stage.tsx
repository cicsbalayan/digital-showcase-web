"use client"

import { useEffect, useMemo, useRef } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { SwitchCamera } from "lucide-react"

import type { App } from "@/lib/apps"
import { buildHall, type Shot } from "@/lib/hall"
import { hallMotion, hallNav, hallStore, useHall } from "@/lib/hall-store"
import { cn } from "@/lib/utils"

const HallCanvas = dynamic(() => import("./three/hall-canvas"), {
  ssr: false,
  loading: () => null,
})

/** Height of the sticky navbar; a section is "on" when its top meets it. */
const HEADER = 64

/** Load the 3D scene once the hall is this many screens away. */
const PRELOAD_SCREENS = 1.5

function sectionTops(ids: string[]) {
  const tops = ids.map((id) => {
    const el = document.getElementById(id)
    return el ? el.getBoundingClientRect().top + window.scrollY : Infinity
  })
  const last = document.getElementById(ids[ids.length - 1])
  const bottom = last ? last.getBoundingClientRect().bottom + window.scrollY : Infinity
  return { tops, bottom }
}

/** Fractional shot index for the current scroll position. */
function progressAt(tops: number[]) {
  const y = window.scrollY + HEADER
  if (y <= tops[0]) return 0
  for (let i = 0; i < tops.length - 1; i++) {
    if (y < tops[i + 1]) return i + (y - tops[i]) / (tops[i + 1] - tops[i])
  }
  return tops.length - 1
}

function useHallWiring(shots: Shot[], ids: string[], apps: App[]) {
  const router = useRouter()

  // Fresh visit: every stop opens on its default camera.
  useEffect(() => {
    hallStore.set({ ready: false, hovered: null, poses: shots.map((s) => s.initial) })
  }, [shots])

  useEffect(() => {
    let layout = sectionTops(ids)
    const update = () => {
      const p = progressAt(layout.tops)
      const y = window.scrollY
      const vh = window.innerHeight
      const start = layout.tops[0]
      const middle = y + vh * 0.5
      hallMotion.progress = p
      hallStore.set({
        active: Math.round(p),
        near: hallStore.get().near || y + vh * (1 + PRELOAD_SCREENS) > start,
        visible: y + vh > start && y < layout.bottom,
        inside: middle > start && middle < layout.bottom,
      })
    }
    const measure = () => {
      layout = sectionTops(ids)
      update()
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(document.body)
    window.addEventListener("scroll", update, { passive: true })
    window.addEventListener("resize", measure)
    return () => {
      ro.disconnect()
      window.removeEventListener("scroll", update)
      window.removeEventListener("resize", measure)
    }
  }, [ids])

  useEffect(() => {
    hallNav.goTo = (shot) => {
      const el = document.getElementById(ids[shot])
      if (!el) return
      const near = Math.abs(shot - hallStore.get().active) <= 1
      const top = el.getBoundingClientRect().top + window.scrollY - HEADER
      // Far jumps cut the scroll and let the camera glide there on its own.
      window.scrollTo({ top, behavior: near && !hallMotion.reduced ? "smooth" : "instant" })
    }
    hallNav.open = (shot) => {
      const app = apps[shot - 1]
      if (app) router.push(`/showcase/${app.slug}`)
      else hallNav.goTo(shot)
    }
  }, [ids, apps, router])

  // While in the hall: arrow keys step through exhibits, number keys jump.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return
      const { active, inside } = hallStore.get()
      if (!inside) return
      if (e.key === "ArrowRight") hallNav.goTo(Math.min(active + 1, ids.length - 1))
      else if (e.key === "ArrowLeft") hallNav.goTo(Math.max(active - 1, 0))
      else if (e.key === "c" || e.key === "C") {
        hallStore.cyclePose(active, shots[active].poses.length, e.shiftKey ? -1 : 1)
      } else {
        const n = Number(e.key)
        if (e.key !== " " && Number.isInteger(n) && n >= 0 && n < ids.length) hallNav.goTo(n)
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [ids, shots])

  // Light up the live placard.
  useEffect(() => {
    const mark = (i: number) => {
      document.querySelectorAll("[data-live]").forEach((el) => el.removeAttribute("data-live"))
      document.getElementById(ids[i])?.setAttribute("data-live", "")
    }
    mark(hallStore.get().active)
    return hallStore.subscribe((s, prev) => {
      if (s.active !== prev.active) mark(s.active)
    })
  }, [ids])
}

function Backdrop({ apps }: { apps: App[] }) {
  const ready = useHall((s) => s.ready)
  const near = useHall((s) => s.near)
  const visible = useHall((s) => s.visible)
  return (
    // Sized to the large viewport so the canvas doesn't resize (and reallocate)
    // every time a phone's address bar slides in or out.
    <div aria-hidden className="fixed inset-x-0 top-0 z-0 h-screen bg-[#070a14] supports-[height:100lvh]:h-lvh">
      <div className="absolute inset-0 bg-[radial-gradient(55%_45%_at_65%_35%,rgb(201_157_69/0.16),transparent_70%),radial-gradient(45%_40%_at_20%_80%,rgb(40_60_140/0.25),transparent_70%)]" />
      <div className={cn("absolute inset-0 transition-opacity duration-1000", ready ? "opacity-100" : "opacity-0")}>
        {near ? <HallCanvas apps={apps} paused={!visible} /> : null}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,#070a14_6%,transparent_50%)] lg:bg-[linear-gradient(to_right,rgb(7_10_20/0.8),transparent_45%)]" />
    </div>
  )
}

/**
 * Viewfinder corners plus the camera switcher: which set-up is live at this
 * stop, its lens, one dot per available angle, and a button that moves the
 * camera to the next one (also the C key).
 */
function Viewfinder({ shots }: { shots: Shot[] }) {
  const active = useHall((s) => s.active)
  const inside = useHall((s) => s.inside)
  const chosen = useHall((s) => s.poses[s.active])
  if (!inside) return null
  const shot = shots[active] ?? shots[0]
  const current = chosen ?? shot.initial
  const pose = shot.poses[current] ?? shot.poses[0]
  const corner = "absolute size-6 border-[#e2b85a]/35"
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-3 top-[4.75rem] bottom-3 z-20 sm:inset-x-5 sm:bottom-5">
        <span className={cn(corner, "top-0 left-0 border-t border-l")} />
        <span className={cn(corner, "top-0 right-0 border-t border-r")} />
        <span className={cn(corner, "bottom-14 left-0 border-b border-l lg:bottom-0")} />
        <span className={cn(corner, "right-0 bottom-14 border-r border-b lg:bottom-0")} />
      </div>
      <div
        role="group"
        aria-label="Camera"
        className="fixed top-[5.25rem] right-5 z-30 flex items-center gap-1 border border-[#e2b85a]/20 bg-[#070a14]/90 py-1 pr-1 pl-2.5 sm:right-8 lg:bg-[#070a14]/70 lg:backdrop-blur-sm"
      >
        <p aria-live="polite" className="flex items-baseline gap-2 font-mono text-xs whitespace-nowrap">
          <span className="text-[#e2b85a]">CAM {current + 1}</span>
          <span key={`${active}-${current}`} className="animate-in text-foreground/80 duration-500 fade-in">
            {pose.name}
          </span>
          <span className="hidden text-foreground/45 tabular-nums sm:inline">{pose.lens}mm</span>
        </p>
        {shot.poses.length > 1 ? (
          <>
            <div className="ml-1 flex">
              {shot.poses.map((option, k) => (
                <button
                  key={option.name}
                  type="button"
                  aria-label={`${option.name}, ${option.lens}mm`}
                  aria-pressed={k === current}
                  onClick={() => hallStore.setPose(active, k)}
                  className="group/pip grid size-5 place-items-center sm:size-6 outline-none focus-visible:ring-2 focus-visible:ring-[#e2b85a]"
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full transition-colors",
                      k === current ? "bg-[#e2b85a]" : "bg-foreground/30 group-hover/pip:bg-foreground/70"
                    )}
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-keyshortcuts="C"
              onClick={() => hallStore.cyclePose(active, shot.poses.length)}
              className="inline-flex h-7 items-center gap-1.5 px-2 text-xs text-[#f3dc94] transition-colors outline-none hover:bg-[#e2b85a]/15 focus-visible:ring-2 focus-visible:ring-[#e2b85a]"
            >
              <SwitchCamera className="size-3.5" />
              <span className="sr-only sm:not-sr-only">Change angle</span>
            </button>
          </>
        ) : null}
      </div>
    </>
  )
}

function Rail({ shots }: { shots: Shot[] }) {
  const active = useHall((s) => s.active)
  const inside = useHall((s) => s.inside)
  const strip = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = strip.current
    const chip = el?.querySelector<HTMLElement>(`[data-shot="${active}"]`)
    if (!el || !chip || el.scrollWidth <= el.clientWidth) return
    el.scrollTo({ left: chip.offsetLeft - el.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" })
  }, [active])

  return (
    <nav
      aria-label="Exhibits"
      inert={!inside}
      className={cn(
        "fixed transition-[opacity,translate] duration-300",
        !inside && "pointer-events-none translate-y-4 opacity-0",
        "inset-x-0 bottom-0 z-30 border-t border-[#e2b85a]/20 bg-[#070a14]/95 pb-[env(safe-area-inset-bottom)] lg:bg-[#070a14]/90 lg:backdrop-blur-md lg:inset-x-auto lg:bottom-5 lg:left-1/2 lg:w-max lg:max-w-[calc(100vw-4rem)] lg:-translate-x-1/2 lg:border"
      )}
    >
      <div ref={strip} className="flex gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none] lg:px-1.5 lg:py-1.5">
        {shots.map((shot, i) => {
          const on = i === active
          return (
            <button
              key={shot.id}
              type="button"
              data-shot={i}
              onClick={() => hallNav.goTo(i)}
              aria-current={on ? "true" : undefined}
              aria-label={shot.title}
              className={cn(
                "flex h-9 shrink-0 items-center gap-2 px-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e2b85a]",
                on ? "bg-[#e2b85a]/15 text-[#f3dc94]" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <span className={cn("font-mono text-xs", on ? "text-[#e2b85a]" : "text-foreground/50")}>
                {shot.short}
              </span>
              <span className={cn("whitespace-nowrap", on ? "inline" : "hidden xl:inline")}>{shot.title}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function HallStage({ apps }: { apps: App[] }) {
  const { shots } = useMemo(() => buildHall(apps), [apps])
  const ids = useMemo(() => shots.map((s) => s.id), [shots])
  useHallWiring(shots, ids, apps)

  return (
    <>
      <Backdrop apps={apps} />
      <Viewfinder shots={shots} />
      <Rail shots={shots} />
    </>
  )
}
