import { Suspense } from "react"
import dynamic from "next/dynamic"

import { AppCard } from "@/components/app-card"
import { HallStage } from "@/components/hall/hall-stage"
import { EntrancePlacard, ExhibitPlacard, ReservedPlacard } from "@/components/hall/placards"
import { Navbar } from "@/components/navbar"
import { SectionHeading } from "@/components/section-heading"
import { getApprovedApps } from "@/lib/apps"

const SiteFooter = dynamic(() =>
  import("@/components/site-footer").then((module) => module.SiteFooter)
)

function FooterFallback() {
  return <div className="h-24" />
}

export const metadata = {
  title: "Hall of Fame",
  description:
    "Walk the ALIANCICS Hall of Fame: every app and project built by students, hung as a painting.",
}

export default function ShowcasePage() {
  const apps = getApprovedApps()
  const builders = new Set(apps.flatMap((app) => app.author.split(/\s*&\s*/))).size

  return (
    <>
      <Navbar />
      <HallStage apps={apps} />
      <main className="relative z-10">
        <EntrancePlacard count={apps.length} builders={builders} />
        {apps.map((app, index) => (
          <ExhibitPlacard key={app.slug} app={app} index={index} />
        ))}
        <ReservedPlacard />

        <section id="catalogue" className="relative bg-background">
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
      </main>
      <div className="relative z-10 bg-background">
        <Suspense fallback={<FooterFallback />}>
          <SiteFooter />
        </Suspense>
      </div>
    </>
  )
}
