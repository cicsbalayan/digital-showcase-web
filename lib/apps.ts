import rawApps from "@/data/apps.json"

export type AppStatus = "draft" | "submitted" | "approved" | "rejected"

/** Where the app runs. Web apps open in the browser; Android apps link to an APK. */
export type AppPlatform = "web" | "android"

export type App = {
  slug: string
  name: string
  tagline: string
  description: string
  purpose: string
  target: string
  howItWorks: string
  icon: string
  url: string
  /** Defaults to "web". */
  platform?: AppPlatform
  screenshots: string[]
  github?: string
  author: string
  status: AppStatus
  createdAt: string
}

export const apps: App[] = rawApps.apps as App[]

export function getApprovedApps(): App[] {
  return apps.filter((app) => app.status === "approved")
}

export function getAppBySlug(slug: string): App | undefined {
  return apps.find((app) => app.slug === slug)
}

/** Label for the button that takes a visitor to the app itself. */
export function launchLabel(app: App) {
  return app.platform === "android" ? "Download APK" : "Open app"
}

/** Distinct people credited across apps; "A & B" counts as two. */
export function countBuilders(list: App[]) {
  return new Set(list.flatMap((app) => app.author.split(/\s*&\s*/))).size
}
