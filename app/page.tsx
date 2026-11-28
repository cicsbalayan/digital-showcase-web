import { Suspense } from "react"
import dynamic from "next/dynamic"

import { HallStage } from "@/components/hall/hall-stage"
import { EntrancePlacard, ExhibitPlacard, ReservedPlacard } from "@/components/hall/placards"
import { Navbar } from "@/components/navbar"
import { countBuilders, getApprovedApps } from "@/lib/apps"

const ContributeSection = dynamic(() =>
  import("@/components/sections/contribute").then((module) => module.ContributeSection)
)

const SiteFooter = dynamic(() =>
  import("@/components/site-footer").then((module) => module.SiteFooter)
)

function SectionFallback() {
  return <div className="h-64" />
}

/**
 * The whole site on one page. The 3D hall is a fixed backdrop: sections
 * before and after it are opaque and sit above it, and the hall's own stops
 * are transparent so the scene shows through them. Everything in the hall,
 * from the paintings to the floor plan, is built from data/apps.json.
 */
export default function Page() {
  const apps = getApprovedApps()
  const builders = countBuilders(apps)

  return (
    <>
      <Navbar />
      <HallStage apps={apps} />
      <main>
        <EntrancePlacard count={apps.length} builders={builders} />
        {apps.map((app, index) => (
          <ExhibitPlacard key={app.slug} app={app} index={index} />
        ))}
        <ReservedPlacard />

        <div className="relative z-10 bg-background">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-32 h-32 bg-gradient-to-t from-background to-transparent"
          />
          <Suspense fallback={<SectionFallback />}>
            <ContributeSection />
          </Suspense>
        </div>
      </main>
      <div className="relative z-10 bg-background">
        <Suspense fallback={<SectionFallback />}>
          <SiteFooter />
        </Suspense>
      </div>
    </>
  )
}
