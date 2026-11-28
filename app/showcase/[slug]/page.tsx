import { Suspense } from "react"
import type { Metadata } from "next"
import dynamic from "next/dynamic"
import Link from "next/link"
import Image from "next/image"
import { notFound } from "next/navigation"
import { ArrowLeft, Download, ExternalLink, Globe } from "lucide-react"

import { GiltFrame } from "@/components/gilt-frame"
import { GithubIcon } from "@/components/github-icon"
import { Navbar } from "@/components/navbar"
import { ScreenshotLightboxWrapper } from "@/components/screenshot-lightbox-wrapper"
import { cn } from "@/lib/utils"
import { apps, getAppBySlug, getApprovedApps, launchLabel } from "@/lib/apps"
import { exhibitId } from "@/lib/hall"

const SiteFooter = dynamic(() =>
  import("@/components/site-footer").then((module) => module.SiteFooter)
)

function FooterFallback() {
  return <div className="h-24" />
}

export function generateStaticParams() {
  return apps.map((app) => ({ slug: app.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const app = getAppBySlug(slug)
  if (!app) return {}

  return {
    title: app.name,
    description: app.tagline,
  }
}

const action =
  "inline-flex h-10 items-center gap-2 px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e2b85a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a14]"

export default async function AppDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const app = getAppBySlug(slug)

  if (!app) {
    notFound()
  }

  const position = getApprovedApps().findIndex((item) => item.slug === app.slug)
  const hung = position >= 0
  const year = app.createdAt.slice(0, 4)
  const [cover, ...studies] = app.screenshots

  const details = [
    { title: "Purpose", description: app.purpose },
    { title: "Who it's for", description: app.target },
    { title: "How it works", description: app.howItWorks },
  ]

  return (
    <>
      <Navbar />
      <main className="relative overflow-hidden bg-[#070a14]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[36rem] bg-[radial-gradient(50%_60%_at_50%_0%,rgb(201_157_69/0.14),transparent_70%)]"
        />

        <div className="relative mx-auto w-full max-w-5xl px-6 pt-12 pb-24 sm:pt-16">
          <Link
            href={hung ? `/#${exhibitId(app.slug)}` : "/#hall-of-fame"}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-[#f3dc94]"
          >
            <ArrowLeft className="size-4" />
            Back to the hall
          </Link>

          {cover ? (
            <figure className="mt-10">
              <GiltFrame>
                <Image
                  src={cover}
                  alt={`${app.name}, main screen`}
                  width={1600}
                  height={900}
                  sizes="(min-width: 1024px) 960px, 100vw"
                  preload
                  className="block h-auto w-full"
                />
              </GiltFrame>
            </figure>
          ) : null}

          <header className="mx-auto mt-12 grid max-w-3xl gap-8 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="flex items-start gap-5">
              <Image
                src={app.icon}
                alt=""
                width={56}
                height={56}
                unoptimized
                className="mt-1 size-14 shrink-0 rounded-xl ring-1 ring-[#e2b85a]/30"
              />
              <div>
                {hung ? (
                  <p className="font-display text-lg text-[#c9a24f] italic">
                    No. {String(position + 1).padStart(2, "0")}
                  </p>
                ) : null}
                <h1 className="font-display text-4xl leading-tight font-semibold text-balance text-[#f6ecd2] sm:text-5xl">
                  {app.name}
                </h1>
                <p className="mt-2 font-display text-xl text-foreground/70 italic">
                  {app.author}, {year}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {app.url ? (
                <a
                  href={app.url}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(action, "bg-[#e2b85a] text-[#1d1a14] hover:bg-[#f3dc94]")}
                >
                  {app.platform === "android" ? <Download className="size-4" /> : <Globe className="size-4" />}
                  {launchLabel(app)}
                </a>
              ) : null}
              {app.github ? (
                <a
                  href={app.github}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(action, "border border-[#e2b85a]/35 text-[#f3dc94] hover:bg-[#e2b85a]/10")}
                >
                  <GithubIcon className="size-4" />
                  Source
                  <ExternalLink className="size-3.5 opacity-70" />
                </a>
              ) : null}
            </div>
          </header>

          <div className="mx-auto mt-12 max-w-3xl border-t border-[#e2b85a]/20 pt-10">
            <p className="font-display text-2xl leading-relaxed text-pretty text-[#efe6cf] sm:text-[1.7rem]">
              {app.description}
            </p>

            <dl className="mt-12 grid gap-10 sm:grid-cols-2">
              {details.map((detail) => (
                <div
                  key={detail.title}
                  className={detail.title === "How it works" ? "sm:col-span-2" : undefined}
                >
                  <dt className="font-display text-xl font-semibold text-[#e2b85a]">{detail.title}</dt>
                  <dd className="mt-2 max-w-prose text-base leading-relaxed text-pretty text-foreground/75">
                    {detail.description}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {studies.length > 0 ? (
            <section className="mt-20">
              <h2 className="font-display text-3xl font-semibold text-[#f6ecd2]">More from this work</h2>
              <p className="mt-2 text-sm text-muted-foreground">Select a screen to see it full size.</p>
              <ScreenshotLightboxWrapper screenshots={studies} name={app.name} />
            </section>
          ) : null}
        </div>
      </main>
      <Suspense fallback={<FooterFallback />}>
        <SiteFooter />
      </Suspense>
    </>
  )
}
