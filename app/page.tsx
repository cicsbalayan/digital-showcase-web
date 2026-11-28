import { Suspense } from "react"
import dynamic from "next/dynamic"

import { AppCard } from "@/components/app-card"
import { HallStage } from "@/components/hall/hall-stage"
import { EntrancePlacard, ExhibitPlacard, ReservedPlacard } from "@/components/hall/placards"
import { Navbar } from "@/components/navbar"
import { SectionHeading } from "@/components/section-heading"
import { Hero } from "@/components/sections/hero"
import { countBuilders, getApprovedApps } from "@/lib/apps"

const AboutSection = dynamic(() =>
  import("@/components/sections/about").then((module) => module.AboutSection)
)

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
        <div className="relative z-10 bg-background">
          <Hero count={apps.length} />
        </div>
        <div
          aria-hidden
          className="pointer-events-none relative z-10 -mb-32 h-32 bg-gradient-to-b from-background to-transparent"
        />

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
          <section id="catalogue" className="scroll-mt-16">
            <div className="mx-auto w-full max-w-6xl px-6 py-24">
              <SectionHeading
                eyebrow="Catalogue"
                title="Every work in the hall"
                description="The same collection as a list, for a quick look."
              />
              <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {apps.map((app) => (
                  <AppCard key={app.slug} app={app} />
                ))}
              </div>
            </div>
          </section>
          <Suspense fallback={<SectionFallback />}>
            <AboutSection />
          </Suspense>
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
