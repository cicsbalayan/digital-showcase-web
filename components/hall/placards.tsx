import Image from "next/image"
import Link from "next/link"
import { ArrowDown, ArrowRight, Download, Globe } from "lucide-react"
import type { ReactNode } from "react"

import { GithubIcon } from "@/components/github-icon"
import { launchLabel, type App } from "@/lib/apps"
import { ENTRANCE_ID, RESERVED_ID, exhibitId } from "@/lib/hall"
import { REPO_URL } from "@/lib/constants"
import { cn } from "@/lib/utils"

/**
 * One full-height scroll stop per camera shot. The section lets pointer
 * events fall through to the 3D hall; only the placard takes them.
 * Phones: hall on top, placard below. Desktop: placard left, hall right.
 */
function Stop({ id, children }: { id: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="group/stop pointer-events-none relative z-10 flex min-h-svh scroll-mt-16 flex-col justify-end px-4 pt-[45svh] pb-36 sm:px-6 lg:justify-center lg:px-12 lg:pt-24 lg:pb-24 2xl:px-24"
    >
      {children}
    </section>
  )
}

const ink = "inline-flex h-9 items-center gap-1.5 px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#8a6a22] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2ecdf]"

/** Museum wall label: cream card, serif title, inked buttons. */
function Placard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <article
      className={cn(
        "pointer-events-auto relative w-full max-w-md bg-[#f2ecdf] p-6 text-[#1d1a14] shadow-[0_30px_60px_-25px_rgb(0_0_0/0.85)] transition-[opacity,translate] duration-500 sm:p-7",
        "opacity-70 group-data-live/stop:opacity-100 lg:translate-y-2 lg:group-data-live/stop:translate-y-0",
        "before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-[linear-gradient(90deg,#8a6a22,#e2b85a,#8a6a22)]",
        className
      )}
    >
      {children}
    </article>
  )
}

export function EntrancePlacard({ count, builders }: { count: number; builders: number }) {
  return (
    <Stop id={ENTRANCE_ID}>
      <div className="pointer-events-auto max-w-xl">
        <h1
          id={`${ENTRANCE_ID}-title`}
          className="font-display text-5xl leading-[0.95] font-semibold text-balance text-[#f6ecd2] sm:text-7xl"
        >
          The Hall of Fame
        </h1>
        <p className="mt-5 max-w-md text-base leading-relaxed text-pretty text-foreground/75">
          Every painting on these walls is an app designed, built and shipped by a student. Scroll
          to walk the hall. Each painting is filmed from its own angle, and you can switch cameras
          at any stop.
        </p>
        <dl className="mt-7 flex gap-8">
          {[
            [count, count === 1 ? "work on display" : "works on display"],
            [builders, builders === 1 ? "student builder" : "student builders"],
          ].map(([value, label]) => (
            <div key={label}>
              <dt className="sr-only">{label}</dt>
              <dd className="font-display text-4xl font-semibold text-[#e2b85a] tabular-nums">
                {value}
              </dd>
              <dd className="mt-0.5 text-sm text-muted-foreground">
                {label}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-9 inline-flex items-center gap-2 text-sm text-foreground/60">
          <ArrowDown className="size-4 animate-bounce text-[#e2b85a]" />
          Scroll or use ← → to move, C to change the angle
        </p>
      </div>
    </Stop>
  )
}

export function ExhibitPlacard({ app, index }: { app: App; index: number }) {
  const id = exhibitId(app.slug)
  const year = app.createdAt.slice(0, 4)
  return (
    <Stop id={id}>
      <Placard>
        <div className="flex items-center gap-3">
          <Image
            src={app.icon}
            alt=""
            width={32}
            height={32}
            unoptimized
            className="size-8 shrink-0 rounded-md ring-1 ring-black/10"
          />
          <p className="font-display text-base text-[#7a6230] italic">
            No. {String(index + 1).padStart(2, "0")}
          </p>
        </div>
        <h2 id={`${id}-title`} className="mt-4 font-display text-4xl leading-none font-semibold text-balance">
          {app.name}
        </h2>
        <p className="mt-2 font-display text-lg text-[#5b5240] italic">
          {app.author}, {year}
        </p>
        <p className="mt-4 text-sm leading-relaxed text-pretty text-[#3b362c]">{app.tagline}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={`/showcase/${app.slug}`} className={cn(ink, "bg-[#1d1a14] text-[#f2ecdf] hover:bg-[#3a3428]")}>
            View exhibit
            <ArrowRight className="size-4" />
          </Link>
          {app.url ? (
            <a href={app.url} target="_blank" rel="noreferrer" className={cn(ink, "border border-[#1d1a14]/25 hover:bg-[#1d1a14]/5")}>
              {app.platform === "android" ? <Download className="size-4" /> : <Globe className="size-4" />}
              {launchLabel(app)}
            </a>
          ) : null}
          {app.github ? (
            <a
              href={app.github}
              target="_blank"
              rel="noreferrer"
              aria-label={`${app.name} source on GitHub`}
              className={cn(ink, "px-2.5 text-[#3b362c] hover:bg-[#1d1a14]/5")}
            >
              <GithubIcon className="size-4" />
            </a>
          ) : null}
        </div>
      </Placard>
    </Stop>
  )
}

export function ReservedPlacard() {
  return (
    <Stop id={RESERVED_ID}>
      <Placard>
        <p className="font-display text-base text-[#7a6230] italic">Reserved wall</p>
        <h2 id={`${RESERVED_ID}-title`} className="mt-3 font-display text-4xl leading-none font-semibold text-balance">
          This frame is waiting for you
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-pretty text-[#3b362c]">
          Build something, add it to <code className="font-mono text-[13px]">data/apps.json</code>,
          and open a pull request. Once it is merged, your project hangs here.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/#contribute" className={cn(ink, "bg-[#1d1a14] text-[#f2ecdf] hover:bg-[#3a3428]")}>
            Hang your project
            <ArrowRight className="size-4" />
          </Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={cn(ink, "border border-[#1d1a14]/25 hover:bg-[#1d1a14]/5")}>
            <GithubIcon className="size-4" />
            Repository
          </a>
        </div>
      </Placard>
    </Stop>
  )
}
