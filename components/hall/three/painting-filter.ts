import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from "three"

/**
 * Turns a screenshot into an oil painting, once, on the GPU.
 *
 * A generalised Kuwahara filter (eight weighted sectors) flattens the image
 * into paint-like patches while keeping edges, then brush streaks that follow
 * the image's edges, a canvas weave and a varnish grade are laid on top. The
 * result is rendered into a texture, so the hall draws it as cheaply as any
 * other image.
 */

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const fragmentShader = /* glsl */ `
precision highp float;

uniform sampler2D uMap;
uniform vec2 uSize;
uniform float uRadius;
uniform float uSeed;
varying vec2 vUv;

const int R = 6;
const vec2 DIRS[8] = vec2[8](
  vec2(1.0, 0.0), vec2(0.7071, 0.7071), vec2(0.0, 1.0), vec2(-0.7071, 0.7071),
  vec2(-1.0, 0.0), vec2(-0.7071, -0.7071), vec2(0.0, -1.0), vec2(0.7071, -0.7071)
);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 kuwahara(vec2 uv, vec2 texel) {
  vec3 m[8];
  vec3 s[8];
  float w[8];
  for (int k = 0; k < 8; k++) {
    m[k] = vec3(0.0);
    s[k] = vec3(0.0);
    w[k] = 0.0;
  }

  float r = uRadius;
  float stride = r / float(R);
  float inv2s2 = 1.0 / (2.0 * (0.5 * r) * (0.5 * r));

  for (int j = -R; j <= R; j++) {
    for (int i = -R; i <= R; i++) {
      vec2 o = vec2(float(i), float(j)) * stride;
      float d2 = dot(o, o);
      if (d2 > r * r) continue;
      vec3 c = texture2D(uMap, uv + o * texel).rgb;
      float g = exp(-d2 * inv2s2);
      vec2 dir = d2 > 0.0 ? o * inversesqrt(d2) : vec2(0.0);
      for (int k = 0; k < 8; k++) {
        float lobe = 0.125;
        if (d2 > 0.0) {
          float x = max(0.0, dot(dir, DIRS[k]));
          lobe = x * x * x;
        }
        float wk = g * lobe;
        m[k] += c * wk;
        s[k] += c * c * wk;
        w[k] += wk;
      }
    }
  }

  vec3 result = vec3(0.0);
  float total = 0.0;
  for (int k = 0; k < 8; k++) {
    if (w[k] <= 0.0) continue;
    vec3 mean = m[k] / w[k];
    vec3 v = abs(s[k] / w[k] - mean * mean);
    float sigma2 = v.r + v.g + v.b;
    float a = 1.0 / (1.0 + pow(255.0 * sigma2, 4.0));
    result += mean * a;
    total += a;
  }
  return result / max(total, 1e-5);
}

void main() {
  vec2 texel = 1.0 / uSize;
  vec2 px = vUv * uSize;

  // A slow wobble so ruler-straight interface lines waver like hand-drawn ones.
  vec2 warp = vec2(noise(px * 0.03 + uSeed), noise(px * 0.03 + uSeed + 17.0)) - 0.5;
  vec2 uv = vUv + warp * texel * uRadius * 1.1;

  vec3 col = kuwahara(uv, texel);

  // Brush streaks: noise smeared along the local edge direction, falling back
  // to a slowly turning stroke direction where the image is flat.
  vec2 e = texel * 2.0;
  float gx = luma(texture2D(uMap, uv + vec2(e.x, 0.0)).rgb) - luma(texture2D(uMap, uv - vec2(e.x, 0.0)).rgb);
  float gy = luma(texture2D(uMap, uv + vec2(0.0, e.y)).rgb) - luma(texture2D(uMap, uv - vec2(0.0, e.y)).rgb);
  vec2 grad = vec2(gx, gy);
  float glen = length(grad);
  float a0 = noise(px * 0.006 + uSeed * 3.0) * 6.2832;
  vec2 flowFlat = vec2(cos(a0), sin(a0));
  vec2 flowEdge = glen > 1e-4 ? vec2(-grad.y, grad.x) / glen : flowFlat;
  vec2 flow = normalize(mix(flowFlat, flowEdge, smoothstep(0.02, 0.12, glen)) + 1e-4);

  float streak = 0.0;
  for (int i = -6; i <= 6; i++) {
    streak += noise((px + flow * float(i) * 1.6) * 0.55 + uSeed * 11.0);
  }
  streak = streak / 13.0 - 0.5;

  // Canvas weave under the paint.
  vec2 wv = px * 1.7;
  float thread = sin(wv.x + noise(px * 0.15) * 1.2) * 0.5 + sin(wv.y) * 0.5;

  // Grade in display space: richer colour, cool shadows, warm varnish,
  // and no pure black or white, as with real pigment.
  vec3 c = pow(max(col, 0.0), vec3(1.0 / 2.2));
  c *= 1.0 + streak * 0.22 + thread * 0.025;
  float L = luma(c);
  c = mix(vec3(L), c, 1.2);
  c = mix(c, c * vec3(0.9, 0.96, 1.1), (1.0 - L) * 0.35);
  c *= vec3(1.03, 0.99, 0.88);
  c = mix(vec3(0.075, 0.06, 0.05), vec3(0.95, 0.91, 0.82), clamp(c, 0.0, 1.0));

  vec2 q = vUv - 0.5;
  c *= 1.0 - 0.45 * dot(q, q);

  gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
}
`

const cache = new WeakMap<WebGLRenderer, Map<string, WebGLRenderTarget>>()

/** Largest side of a baked painting, in pixels. */
function maxSide() {
  return typeof window !== "undefined" && window.innerWidth < 768 ? 1024 : 1600
}

/**
 * Bakes `source` into an oil painting and returns the painted texture.
 * Results are cached per renderer, so remounts don't repaint.
 */
export function paintTexture(gl: WebGLRenderer, source: Texture, key: string, seed = 0) {
  let byKey = cache.get(gl)
  if (!byKey) {
    byKey = new Map()
    cache.set(gl, byKey)
  }
  const hit = byKey.get(key)
  if (hit) return hit.texture

  const image = source.image as { width: number; height: number }
  const scale = Math.min(1, maxSide() / Math.max(image.width, image.height))
  const width = Math.max(2, Math.round(image.width * scale))
  const height = Math.max(2, Math.round(image.height * scale))

  source.colorSpace = SRGBColorSpace
  source.needsUpdate = true

  const target = new WebGLRenderTarget(width, height, {
    colorSpace: SRGBColorSpace,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  })
  target.texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uMap: { value: source },
      uSize: { value: new Vector2(width, height) },
      // Brush size scales with the canvas so every painting reads the same.
      uRadius: { value: Math.max(3, width / 260) },
      uSeed: { value: seed * 7.31 },
    },
    depthTest: false,
    depthWrite: false,
  })
  const geometry = new PlaneGeometry(2, 2)
  const scene = new Scene()
  scene.add(new Mesh(geometry, material))
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const previous = gl.getRenderTarget()
  gl.setRenderTarget(target)
  gl.render(scene, camera)
  gl.setRenderTarget(previous)

  material.dispose()
  geometry.dispose()

  byKey.set(key, target)
  return target.texture
}
