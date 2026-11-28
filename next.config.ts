import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  // The Hall of Fame now lives on the home page. Exhibit pages stay at
  // /showcase/[slug].
  redirects() {
    return [{ source: "/showcase", destination: "/#hall-of-fame", permanent: false }]
  },
}

export default nextConfig
