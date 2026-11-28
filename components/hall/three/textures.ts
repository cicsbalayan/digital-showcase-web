import { CanvasTexture, SRGBColorSpace } from "three"

/** Font stacks set by next/font on <html>, so canvas text matches the page. */
export function fontStack(variable: "--font-display" | "--font-sans") {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable)
  return value.trim() || (variable === "--font-display" ? "Georgia, serif" : "sans-serif")
}

/** Resolves once the display and body fonts can be drawn on a canvas. */
export async function fontsReady() {
  if (typeof document === "undefined" || !document.fonts) return
  const display = fontStack("--font-display")
  const sans = fontStack("--font-sans")
  await Promise.all([
    document.fonts.load(`600 64px ${display}`),
    document.fonts.load(`italic 500 32px ${display}`),
    document.fonts.load(`500 24px ${sans}`),
  ]).catch(() => undefined)
}

function texture(canvas: HTMLCanvasElement) {
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function fitText(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, start: number, max: number) {
  let px = start
  ctx.font = font(px)
  while (px > 10 && ctx.measureText(text).width > max) {
    px -= 2
    ctx.font = font(px)
  }
  return px
}

/** Engraved brass name plate under each painting. */
export function plaqueTexture(title: string, byline: string, number: string) {
  const w = 1024
  const h = 320
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")!
  const display = fontStack("--font-display")
  const sans = fontStack("--font-sans")

  const brass = ctx.createLinearGradient(0, 0, w, h)
  brass.addColorStop(0, "#d9b866")
  brass.addColorStop(0.45, "#f3dc94")
  brass.addColorStop(0.55, "#c9a24f")
  brass.addColorStop(1, "#9c7a32")
  ctx.fillStyle = brass
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = "rgba(60,40,10,0.55)"
  ctx.lineWidth = 6
  ctx.strokeRect(18, 18, w - 36, h - 36)

  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillStyle = "rgba(48,32,8,0.8)"
  ctx.font = `600 30px ${sans}`
  ctx.fillText(`No. ${number}`, w / 2, 70)

  fitText(ctx, title, (px) => `600 ${px}px ${display}`, 104, w - 140)
  ctx.fillStyle = "#2b1d06"
  ctx.fillText(title, w / 2, 160)

  fitText(ctx, byline, (px) => `italic 500 ${px}px ${display}`, 44, w - 160)
  ctx.fillStyle = "rgba(43,29,6,0.85)"
  ctx.fillText(byline, w / 2, 245)

  return texture(canvas)
}

/** Gilded lettering for the entrance arch. */
export function titleTexture(title: string, subtitle: string) {
  const w = 2048
  const h = 360
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")!
  const display = fontStack("--font-display")

  const gold = ctx.createLinearGradient(0, 40, 0, 230)
  gold.addColorStop(0, "#fff0b8")
  gold.addColorStop(0.5, "#e2b85a")
  gold.addColorStop(1, "#a97a26")

  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `600 200px ${display}`
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "18px"
  ctx.shadowColor = "rgba(0,0,0,0.6)"
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 6
  ctx.fillStyle = gold
  ctx.fillText(title, w / 2, 150)

  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
  ctx.font = `italic 500 64px ${display}`
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "1px"
  ctx.fillStyle = "rgba(232,200,120,0.85)"
  ctx.fillText(subtitle, w / 2, 300)

  return texture(canvas)
}

/**
 * Stand-in for apps without screenshots: the icon as the subject of a still
 * life. It goes through the paint filter like every other painting.
 */
export function portraitTexture(opts: {
  title: string
  caption: string
  icon: HTMLImageElement | ImageBitmap
}) {
  const w = 1280
  const h = 800
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")!
  const display = fontStack("--font-display")

  // Dark ground with a warm pool of light, like a studio still life.
  const bg = ctx.createRadialGradient(w * 0.46, h * 0.36, 30, w * 0.5, h * 0.5, w * 0.72)
  bg.addColorStop(0, "#5b4a7a")
  bg.addColorStop(0.45, "#2b2a52")
  bg.addColorStop(1, "#0d1022")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Table edge the icon rests on.
  const table = ctx.createLinearGradient(0, h * 0.62, 0, h)
  table.addColorStop(0, "#6b4a2a")
  table.addColorStop(1, "#2a1a10")
  ctx.fillStyle = table
  ctx.fillRect(0, h * 0.64, w, h * 0.36)

  const size = 300
  const x = (w - size) / 2
  const y = h * 0.64 - size + 18
  ctx.save()
  ctx.fillStyle = "rgba(0,0,0,0.45)"
  ctx.beginPath()
  ctx.ellipse(w / 2, h * 0.655, size * 0.48, 26, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowColor = "rgba(0,0,0,0.55)"
  ctx.shadowBlur = 50
  ctx.drawImage(opts.icon, x, y, size, size)
  ctx.restore()

  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  fitText(ctx, opts.title, (px) => `600 ${px}px ${display}`, 92, w - 260)
  ctx.fillStyle = "#f1dfb0"
  ctx.fillText(opts.title, w / 2, h * 0.8)
  if (opts.caption) {
    fitText(ctx, opts.caption, (px) => `italic 500 ${px}px ${display}`, 46, w - 300)
    ctx.fillStyle = "rgba(241,223,176,0.75)"
    ctx.fillText(opts.caption, w / 2, h * 0.9)
  }

  return texture(canvas)
}

/** A primed, unpainted canvas for the reserved frame, with a pencil note. */
export function blankCanvasTexture(title: string, caption: string) {
  const w = 1280
  const h = 800
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")!
  const display = fontStack("--font-display")

  ctx.fillStyle = "#e6dfcf"
  ctx.fillRect(0, 0, w, h)

  // Weave: faint horizontal and vertical threads.
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = `rgba(120,105,80,${y % 6 === 0 ? 0.07 : 0.035})`
    ctx.fillRect(0, y, w, 1)
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = `rgba(120,105,80,${x % 6 === 0 ? 0.06 : 0.03})`
    ctx.fillRect(x, 0, 1, h)
  }
  // Uneven gesso.
  for (let i = 0; i < 260; i++) {
    const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * w
    const py = Math.abs((Math.sin(i * 78.233) * 12345.6789) % 1) * h
    ctx.fillStyle = `rgba(255,252,240,${0.05 + (i % 4) * 0.02})`
    ctx.fillRect(px, py, 60 + (i % 9) * 22, 6 + (i % 3) * 3)
  }
  const shade = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7)
  shade.addColorStop(0, "rgba(0,0,0,0)")
  shade.addColorStop(1, "rgba(70,55,30,0.22)")
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)

  // Pencil composition marks, as if the next work is being planned.
  ctx.strokeStyle = "rgba(60,55,50,0.28)"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(w / 3, 70)
  ctx.lineTo(w / 3, h - 70)
  ctx.moveTo((w * 2) / 3, 70)
  ctx.lineTo((w * 2) / 3, h - 70)
  ctx.moveTo(70, h / 3)
  ctx.lineTo(w - 70, h / 3)
  ctx.moveTo(70, (h * 2) / 3)
  ctx.lineTo(w - 70, (h * 2) / 3)
  ctx.stroke()

  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  fitText(ctx, title, (px) => `italic 500 ${px}px ${display}`, 104, w - 280)
  ctx.fillStyle = "rgba(48,42,36,0.82)"
  ctx.fillText(title, w / 2, h * 0.46)
  fitText(ctx, caption, (px) => `italic 500 ${px}px ${display}`, 44, w - 320)
  ctx.fillStyle = "rgba(48,42,36,0.6)"
  ctx.fillText(caption, w / 2, h * 0.58)

  return texture(canvas)
}
