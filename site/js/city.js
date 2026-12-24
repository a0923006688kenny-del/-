// 3D 量體模型：一塊模型底板、一張都市計畫圖、一棟一棟的樓
import * as THREE from '../vendor/three.module.min.js'
import { BOARD, PARK, ROADS, makePlan, inset, sub, bil, center, rng } from './layout.js'
import { Walk, Fireworks, XmasTree, festival, PLAZA } from './street.js'
import { Pace } from './pace.js'

export const ZONES = {
  work: { fill: '#efa195', deep: '#c93a2b' },
  study: { fill: '#c9b6e4', deep: '#6b49b8' },
  tool: { fill: '#dcbf98', deep: '#8a5a24' },
  life: { fill: '#f4db78', deep: '#b07f00' },
  park: { fill: '#abd59b', deep: '#2f8a46' },
}
const FLOOR = 0.36 // 單字大樓一層的高度
const TOWER_FLOORS = 90
const EYE_UP = 1.8

// 太陽高度角與方位角（弧度），夠畫光影用的近似式
export function sun(date, lat = 24.15, lon = 120.67) {
  const rad = Math.PI / 180, d = date / 864e5 + 2440587.5 - 2451545
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = 23.439 * rad
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L))
  const ha = (18.697374558 + 24.06570982441908 * d) * 15 * rad + lon * rad - ra
  const alt = Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha))
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat * rad) - Math.sin(lat * rad) * Math.cos(ha))
  return { alt, az }
}

// 光線：依太陽高度角（度）內插
const SKY = [
  { a: -9, top: '#0d1430', bot: '#2b3768', hs: '#5a6cb4', hg: '#1c2142', hi: 0.8, sc: '#9fb4ff', si: 0.62, night: 1 },
  { a: -4, top: '#2c3470', bot: '#c9798a', hs: '#8d92d8', hg: '#5a4664', hi: 1.2, sc: '#ffb3a0', si: 0.7, night: 0.85 },
  { a: 3, top: '#e98f6a', bot: '#fbd9b0', hs: '#ffd9c2', hg: '#b98f86', hi: 1.5, sc: '#ffb27a', si: 2.7, night: 0.25 },
  { a: 14, top: '#74bbe6', bot: '#dff2f3', hs: '#f2f8ff', hg: '#ddd5c8', hi: 2.15, sc: '#fff1dc', si: 2.6, night: 0 },
  { a: 90, top: '#5fb0e4', bot: '#d6eff5', hs: '#f4f9ff', hg: '#e2dbd0', hi: 2.25, sc: '#fffaf0', si: 2.6, night: 0 },
]
function skyAt(deg) {
  let i = 0
  while (i < SKY.length - 2 && deg > SKY[i + 1].a) i++
  const p = SKY[i], q = SKY[i + 1], t = Math.min(1, Math.max(0, (deg - p.a) / (q.a - p.a)))
  const col = (k) => new THREE.Color(p[k]).lerp(new THREE.Color(q[k]), t), num = (k) => p[k] + (q[k] - p[k]) * t
  return { top: col('top'), bot: col('bot'), hs: col('hs'), hg: col('hg'), sc: col('sc'), hi: num('hi'), si: num('si'), night: num('night') }
}

/* ── 幾何 ─────────────────────────────── */
class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.w = [] }
  tri(a, b, c, n, col, uv, win) {
    for (const [i, v] of [a, b, c].entries()) {
      this.p.push(...v); this.n.push(...n); this.c.push(col, col, col)
      this.u.push(uv ? uv[i][0] : 0, uv ? uv[i][1] : v[1]); this.w.push(win ? 1 : 0)
    }
  }
  wall(p, q, y0, y1, win = 1, col = 1, y2 = y1) {
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), n = [dz / l, 0, -dx / l]
    const a = [p[0], y0, p[1]], b = [q[0], y0, q[1]], c = [q[0], y2, q[1]], d = [p[0], y1, p[1]]
    this.tri(b, a, d, n, col, [[l, y0], [0, y0], [0, y1]], win); this.tri(b, d, c, n, col, [[l, y0], [0, y1], [l, y2]], win)
  }
  cap(poly, y, col = 1) {
    for (let i = 1; i < poly.length - 1; i++) this.tri([poly[0][0], y, poly[0][1]], [poly[i + 1][0], y, poly[i + 1][1]], [poly[i][0], y, poly[i][1]], [0, 1, 0], col)
  }
  prism(poly, y0, y1, win = 1, col = 1) {
    poly.forEach((p, i) => this.wall(p, poly[(i + 1) % poly.length], y0, y1, win, col)); this.cap(poly, y1, col * 0.97)
    return this
  }
  face(pts, col) { // 任意平面多邊形，法線朝上
    const [a, b, c] = pts.map((p) => new THREE.Vector3(...p)), n = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    const up = n.y < 0; if (up) n.negate()
    for (let i = 1; i < pts.length - 1; i++) this.tri(...(up ? [pts[0], pts[i + 1], pts[i]] : [pts[0], pts[i], pts[i + 1]]), n.toArray(), col)
  }
  gable(q, y, h, col = 0.93) { // 斜屋頂，屋脊沿著 u 方向
    const m0 = bil(q, 0, 0.5), m1 = bil(q, 1, 0.5), P = (p, yy) => [p[0], yy, p[1]]
    this.face([P(q[0], y), P(q[1], y), P(m1, y + h), P(m0, y + h)], col)
    this.face([P(q[3], y), P(q[2], y), P(m1, y + h), P(m0, y + h)], col)
    for (const [a, b, m] of [[q[1], q[2], m1], [q[3], q[0], m0]]) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz)
      this.tri(P(b, y), P(a, y), P(m, y + h), [dz / l, 0, -dx / l], 1)
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n)
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3))
    g.setAttribute('aUv', f(this.u, 2)); g.setAttribute('aWin', f(this.w, 1))
    return g
  }
}

const SHAPES = {
  work(m, q, r) { // 辦公大樓：裙樓加塔樓，偶爾雙塔
    const base = inset(q, 0.7), pod = 1.6 + r() * 1.4, h = 8 + r() * 11
    m.prism(base, 0, pod)
    if (r() < 0.32) {
      const a = sub(base, 0.06, 0.45, 0.1, 0.9), b = sub(base, 0.56, 0.94, 0.12, 0.78)
      m.prism(a, pod, h).prism(b, pod, h * (0.55 + r() * 0.25)).prism(inset(a, 0.7), h, h + 0.7, 0)
    } else {
      const t = inset(base, 0.5 + r() * 0.7), step = r() < 0.5 ? h * (0.6 + r() * 0.2) : h
      m.prism(t, pod, step)
      const u = step < h ? inset(t, 0.75) : t
      if (step < h) m.prism(u, step, h)
      m.prism(inset(u, 1), h, h + 0.8, 0)
    }
  },
  study(m, q, r) { // 校舍：ㄇ字形，中間留中庭
    const b = inset(q, 0.8), h = 3 + r() * 2.2, k = 0.3
    m.prism(sub(b, 0, k, 0, 1), 0, h).prism(sub(b, 1 - k, 1, 0, 1), 0, h * 0.82).prism(sub(b, k, 1 - k, 0, 0.36), 0, h + 1)
    m.gable(sub(b, k, 1 - k, 0, 0.36), h + 1, 1.1)
  },
  tool(m, q, r) { // 廠房：鋸齒屋頂和煙囪
    const b = inset(q, 0.8), h = 2.4 + r() * 1.2, n = 3 + Math.floor(r() * 2)
    b.forEach((p, i) => m.wall(p, b[(i + 1) % 4], 0, h))
    for (let i = 0; i < n; i++) {
      const s = sub(b, i / n, (i + 1) / n, 0, 1), P = (p, y) => [p[0], y, p[1]], up = 1.35
      m.face([P(s[0], h), P(s[3], h), P(s[2], h + up), P(s[1], h + up)], 0.94)
      m.wall(s[1], s[2], h, h + up)
      m.tri(P(s[1], h), P(s[0], h), P(s[1], h + up), [0, 0, -1], 1); m.tri(P(s[3], h), P(s[2], h), P(s[2], h + up), [0, 0, 1], 1)
    }
    const c = sub(b, 0.08, 0.2, 0.1, 0.2); m.prism(c, 0, h + 4.2, 0, 0.92)
  },
  life(m, q, r) { // 透天厝：兩三戶連棟，斜屋頂
    const b = inset(q, 0.9), n = 2 + Math.floor(r() * 2)
    for (let i = 0; i < n; i++) {
      const s = sub(b, i / n + (i ? 0.02 : 0), (i + 1) / n, r() * 0.12, 0.86 + r() * 0.14), h = 2.3 + r() * 2.6
      s.forEach((p, k) => m.wall(p, s[(k + 1) % 4], 0, h)); m.gable([s[1], s[2], s[3], s[0]], h, 1.15)
    }
  },
  park(m, q) { // 池邊的亭子
    const b = inset(q, 0.6), c = center(b), y = 2.1
    for (const [u, v] of [[0.08, 0.08], [0.92, 0.08], [0.92, 0.92], [0.08, 0.92]]) m.prism(sub(b, u - 0.05, u + 0.05, v - 0.05, v + 0.05), 0, y, 0)
    m.prism(b, 0, 0.25, 0)
    const e = inset(b, -0.7), P = (p, h) => [p[0], h, p[1]]
    e.forEach((p, i) => m.face([P(p, y), P(e[(i + 1) % 4], y), P(c, y + 2.2)], 0.94))
  },
}

function buildingMaterial(seed) {
  const m = new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.92, vertexColors: true })
  const u = { uNight: { value: 0 }, uSel: { value: 0 }, uCol: { value: new THREE.Color() }, uSeed: { value: seed } }
  m.userData.u = u
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv;attribute float aWin;varying vec2 vU;varying float vWin;varying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=aUv;vWin=aWin;vH=position.y;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vU;varying float vWin;varying float vH;uniform float uNight,uSel,uSeed;uniform vec3 uCol;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21)+uSeed);p+=dot(p,p+45.32);return fract(p.x*p.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 cell=vec2(vU.x/.95,vU.y/1.02),f=fract(cell),id=floor(cell),w=fwidth(cell)*.7;
float win=vWin*smoothstep(.2-w.x,.2+w.x,f.x)*(1.-smoothstep(.8-w.x,.8+w.x,f.x))*smoothstep(.3-w.y,.3+w.y,f.y)*(1.-smoothstep(.82-w.y,.82+w.y,f.y));
float far=clamp(max(w.x,w.y)*1.6-.25,0.,1.);win=mix(win,vWin*.31,far);
diffuseColor.rgb=mix(diffuseColor.rgb,uCol*diffuseColor.rgb*1.06,uSel);
diffuseColor.rgb*=mix(.7,1.,smoothstep(0.,3.2,vH))*(1.-win*mix(.26,.42,uNight));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float lit=mix(step(.5,h21(id)),.5,far);
totalEmissiveRadiance+=win*lit*uNight*mix(vec3(1.,.72,.38),vec3(1.,.86,.62),h21(id+7.))*1.15+uCol*uSel*uNight*.55;`)
  }
  m.customProgramCacheKey = () => 'b1'
  return m
}

/* ── 都市計畫圖（底板貼圖） ─────────────────── */
function drawPlan(cv, plan, name, roads, px) {
  cv.width = Math.round(BOARD.w * px); cv.height = Math.round(BOARD.d * px)
  const g = cv.getContext('2d'), X = (p) => (p[0] + BOARD.w / 2) * px, Y = (p) => (p[1] + BOARD.d / 2) * px
  const path = (q) => { g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p)))); g.closePath() }
  g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, cv.width, cv.height)
  g.fillStyle = '#d5d6d3'; g.fillRect(X([-57, 0]), Y([0, -46]), 114 * px, 92 * px)
  // 道路中線
  g.strokeStyle = '#fbfbf8'; g.lineWidth = 0.16 * px; g.setLineDash([1.3 * px, 1.1 * px])
  for (const [a, b] of ROADS) { g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke() }
  g.setLineDash([])
  const ink = 'rgba(30,32,36,.62)'
  for (const [z, { blocks, lots }] of Object.entries(plan)) {
    for (const b of blocks) { g.fillStyle = ZONES[z].fill; path(b); g.fill(); g.lineWidth = 0.13 * px; g.strokeStyle = ink; g.stroke() }
    g.lineWidth = 0.07 * px
    for (const l of lots) { path(l.quad); g.stroke() }
  }
  g.fillStyle = ZONES.park.fill; path(PARK); g.fill(); g.lineWidth = 0.13 * px; g.strokeStyle = ink; g.stroke()
  g.strokeStyle = '#e9e4d2'; g.lineWidth = 0.9 * px; g.lineCap = 'round' // 園路
  g.beginPath(); const A = [-23, 5], B = [23.5, -4]; g.moveTo(X(A), Y(A)); g.bezierCurveTo(X([-10, -13]), Y([0, -13]), X([6, 14]), Y([0, 14]), X(B), Y(B)); g.stroke()
  // 路名
  g.fillStyle = '#5d6063'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${2.1 * px}px "Noto Sans TC","PingFang TC",sans-serif`
  const label = (t, x, z, rot) => { g.save(); g.translate(X([x, 0]), Y([0, z])); g.rotate(rot); g.lineWidth = 0.9 * px; g.strokeStyle = '#d5d6d3'; g.strokeText(t, 0, 0); g.fillText(t, 0, 0); g.restore() }
  const spots = [[-9, -14.5, 0.05], [-13, 14.1, -0.045], [-25.2, 26, Math.PI / 2], [28.2, -27, Math.PI / 2], [30, 43.5, 0], [38, 11.8, -0.045]]
  roads.slice(0, spots.length).forEach((t, i) => label(t.split('').join(' '), ...spots[i]))
  // 圖框
  g.strokeStyle = 'rgba(30,32,36,.75)'; g.lineWidth = 0.1 * px; g.strokeRect(1.4 * px, 1.4 * px, cv.width - 2.8 * px, cv.height - 2.8 * px)
  g.lineWidth = 0.26 * px; g.strokeRect(2 * px, 2 * px, cv.width - 4 * px, cv.height - 4 * px)
}

/* ── 城市 ─────────────────────────────── */
export class City {
  constructor(canvas, { onPick, onSky, reduced }) {
    Object.assign(this, { canvas, onPick, onSky, reduced })
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1, 10, 900)
    this.hemi = new THREE.HemisphereLight('#fff', '#ccc', 1.7); this.sun = new THREE.DirectionalLight('#fff', 2.7)
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 3; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.12
    Object.assign(s.shadow.camera, { left: -82, right: 82, top: 82, bottom: -82, near: 10, far: 400 })
    this.scene.add(this.hemi, s, s.target)
    this.az = -0.5; this.pol = 0.98; this.zoom = 1; this.focus = new THREE.Vector3(); this.want = { zoom: 1, focus: new THREE.Vector3() }
    this.safe = [0, 0, 0, 0]; this.b = new Map(); this.day = Infinity; this.sel = null; this.zone = null; this.night = 0
    this.lines = new THREE.LineBasicMaterial({ color: '#22252b', transparent: true, opacity: 0.4 })
    this.base(); this.streetTrees(); this.cars(); this.controls()
    this.walk = new Walk(); this.walking = false; this.wk = 0; this.fire = new Fireworks(this.scene); this.from = new THREE.PerspectiveCamera()
    if (festival() === 'xmas') this.xmas = new XmasTree(this.scene, this.lines)
    this.pace = new Pace((level) => { this.level = level; this.sharp() })
    canvas.addEventListener('webglcontextrestored', () => { this.tex.needsUpdate = true; this.dirty = true; this.kick() }) // 手機切出去再回來
    this.clock = performance.now(); this.live = true
    new IntersectionObserver(([e]) => { this.live = e.isIntersecting; if (this.live) this.kick() }).observe(canvas)
    document.addEventListener('visibilitychange', () => this.kick())
    this.setLight('now')
  }

  base() {
    const px = Math.min(window.devicePixelRatio > 1 && innerWidth < 800 ? 20 : 26, 26)
    this.px = px; this.cv = document.createElement('canvas')
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = this.r.capabilities.getMaxAnisotropy()
    this.ground = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.95 })
    const side = new THREE.MeshStandardMaterial({ color: '#e4e2dc', roughness: 0.9 })
    const slab = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w, 2.4, BOARD.d), [side, side, this.ground, side, side, side])
    slab.position.y = -1.2; slab.receiveShadow = true
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), this.lines); e.position.copy(slab.position)
    // 底板下方的柔和陰影
    const sc = document.createElement('canvas'); sc.width = sc.height = 128
    const g = sc.getContext('2d'), gr = g.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, 'rgba(10,14,30,.5)'); gr.addColorStop(1, 'rgba(10,14,30,0)')
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128)
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w * 1.5, BOARD.d * 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }))
    sh.rotation.x = -Math.PI / 2; sh.position.y = -9
    this.scene.add(slab, e, sh)
    this.pondShape = [[-9, 1.5], [-4, -3.6], [3, -4.6], [8, -2.2], [6.5, 2.4], [10, 5.4], [5, 7.4], [-1.5, 5.4], [-6.5, 6]]
    const c = new THREE.CatmullRomCurve3(this.pondShape.map(([x, z]) => new THREE.Vector3(x, 0, z)), true).getPoints(60)
    const water = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(c.map((p) => new THREE.Vector2(p.x, -p.z)))), this.water = new THREE.MeshStandardMaterial({ color: '#7fc4dc', roughness: 0.25, metalness: 0.15 }))
    water.rotation.x = -Math.PI / 2; water.position.y = 0.36; water.receiveShadow = true
    this.scene.add(water, new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c.map((p) => p.clone().setY(0.38))), this.lines))
  }

  curbs(plan) { // 街廓比路面高一點
    if (this.curb) { this.scene.remove(this.curb); this.curb.geometry.dispose() }
    const p = [], n = [], u = [], add = (v, nn, at = v) => { p.push(...v); n.push(...nn); u.push(at[0] / BOARD.w + 0.5, 0.5 - at[2] / BOARD.d) }
    const y = 0.32
    for (const q of [...Object.values(plan).flatMap((z) => z.blocks), PARK]) {
      for (const [a, b, c] of [[0, 2, 1], [0, 3, 2]]) for (const i of [a, b, c]) add([q[i][0], y, q[i][1]], [0, 1, 0])
      q.forEach((s, i) => {
        const e = q[(i + 1) % 4], l = Math.hypot(e[0] - s[0], e[1] - s[1]), nn = [(e[1] - s[1]) / l, 0, -(e[0] - s[0]) / l]
        for (const v of [[e, 0], [s, 0], [s, y], [e, 0], [s, y], [e, y]]) add([v[0][0], v[1], v[0][1]], nn, [-56.4, 0, 20]) // 側面取路面的灰，不然會吃到地界的黑線
      })
    }
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k)
    g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); g.setAttribute('uv', f(u, 2))
    this.curb = new THREE.Mesh(g, this.ground); this.curb.receiveShadow = true; this.scene.add(this.curb)
  }

  instanced(geo, mat, max) {
    const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false
    this.scene.add(m); return m
  }
  plant(list, crown, trunk) {
    const d = new THREE.Object3D()
    list.forEach(([x, z, s], i) => {
      d.position.set(x, 0.32 + 1.9 * s, z); d.scale.set(s, s * 1.15, s); d.rotation.y = x * 9; d.updateMatrix(); crown.setMatrixAt(i, d.matrix)
      d.position.set(x, 0.32 + 0.5 * s, z); d.scale.setScalar(s); d.updateMatrix(); trunk.setMatrixAt(i, d.matrix)
    })
    crown.count = trunk.count = list.length; crown.instanceMatrix.needsUpdate = trunk.instanceMatrix.needsUpdate = true
  }
  treeKit(max, color) {
    const g = new THREE.IcosahedronGeometry(1.05, 1), leaf = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true })
    return [this.instanced(g, leaf, max), this.instanced(new THREE.CylinderGeometry(0.12, 0.16, 1.3, 5), new THREE.MeshStandardMaterial({ color: '#8d7a66' }), max)]
  }
  streetTrees() { this.street = this.treeKit(260, '#9dbf8e'); this.grove = this.treeKit(600, '#5fae5a') }

  cars() {
    const m = new Mesher(), R = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
    m.prism(R(-1, 1, -0.45, 0.45), 0.12, 0.55, 0).prism(R(-0.5, 0.55, -0.38, 0.38), 0.55, 0.9, 0, 0.55)
    const body = m.geometry(), n = this.reduced ? 0 : 18
    this.car = this.instanced(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 18); this.car.castShadow = false; this.car.count = n
    this.lamp = this.instanced(new THREE.PlaneGeometry(4.2, 1.7).rotateX(-Math.PI / 2).translate(3.1, 0.06, 0), this.lampM = new THREE.MeshBasicMaterial({ color: '#ffe2a8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: beam() }), 18)
    this.lamp.castShadow = this.lamp.receiveShadow = false; this.lamp.count = n
    const r = rng('cars'), cols = ['#ffffff', '#2d3137', '#c93a2b', '#e8e6df', '#8f969e', '#ffffff']
    this.fleet = Array.from({ length: n }, (_, i) => { this.car.setColorAt(i, new THREE.Color(cols[i % 6])); return { road: ROADS[i % ROADS.length], t: r(), v: (0.025 + r() * 0.03) * (i % 2 ? 1 : -1) } })
  }
  drive(dt) {
    const d = new THREE.Object3D()
    this.fleet.forEach((c, i) => {
      c.t = (c.t + c.v * dt + 1) % 1
      const [a, b] = c.road, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), s = Math.sign(c.v)
      d.position.set(a[0] + dx * c.t - (dz / l) * 1.05 * s, 0, a[1] + dz * c.t + (dx / l) * 1.05 * s)
      d.rotation.y = -Math.atan2(dz * s, dx * s); d.scale.setScalar(Math.min(1, c.t * 14, (1 - c.t) * 14)); d.updateMatrix()
      this.car.setMatrixAt(i, d.matrix); this.lamp.setMatrixAt(i, d.matrix)
    })
    this.car.instanceMatrix.needsUpdate = this.lamp.instanceMatrix.needsUpdate = true
  }

  /* data: { name, roads, buildings:[{id,zone,day}], floors, hall, trees } */
  setData(data) {
    const count = {}
    for (const b of data.buildings) count[b.zone] = (count[b.zone] || 0) + 1
    count.study = (count.study || 0) + 1; count.life = (count.life || 0) + 1 // 單字大樓、撲克館各佔一筆
    const key = JSON.stringify([count, data.name, data.roads])
    if (key !== this.planKey) {
      this.planKey = key; this.plan = makePlan(count); this.paint = () => { drawPlan(this.cv, this.plan, data.name, data.roads, this.px); this.tex.needsUpdate = true; this.kick() }
      this.paint(); this.curbs(this.plan)
      document.fonts?.load('500 30px "Noto Sans TC"', data.roads.join('')).then(() => this.paint()).catch(() => {})
      const list = []; const r = rng('street')
      for (const q of [...Object.values(this.plan).flatMap((z) => z.blocks), PARK]) {
        const e = inset(q, 0.55)
        e.forEach((p, i) => { const s = e[(i + 1) % 4], n = Math.floor(Math.hypot(s[0] - p[0], s[1] - p[1]) / 4.6); for (let k = 1; k < n; k++) if (r() < 0.62) list.push([p[0] + (s[0] - p[0]) * k / n, p[1] + (s[1] - p[1]) * k / n, 0.42 + r() * 0.2]) })
      }
      this.plant(list.slice(0, 260), ...this.street)
    }
    const idx = { work: 0, study: 1, tool: 0, life: 1 }, seen = new Set()
    for (const b of [...data.buildings].sort((x, y) => x.day - y.day || (x.id < y.id ? -1 : 1))) {
      const quad = b.zone === 'park' ? [[-19, -8.6], [-13.4, -8.4], [-13.6, -3.6], [-19.2, -3.8]] : this.plan[b.zone].lots[idx[b.zone]++].quad
      seen.add(b.id); this.put(b.id, b.zone, b.day, quad, (m, r) => SHAPES[b.zone](m, quad, r), b.zone + b.id + quad)
    }
    const T = this.plan.study.lots[0].quad, H = this.plan.life.lots[0].quad
    seen.add('@tower'); this.put('@tower', 'study', -1, T, (m) => { const q = inset(T, 1.2); m.prism(inset(T, 0.7), 0, 0.5, 0); if (data.floors) m.prism(q, 0.5, 0.5 + data.floors * FLOOR) }, 't' + T + data.floors)
    this.frame(T, data.floors)
    seen.add('@hall'); this.put('@hall', 'life', -1, H, (m) => {
      const c = center(H), ring = (rad) => Array.from({ length: 20 }, (_, i) => [c[0] + rad * 1.05 * Math.cos((i / 20) * 2 * Math.PI), c[1] + rad * Math.sin((i / 20) * 2 * Math.PI)])
      const h = 1.6 + data.hall * 1.02; m.prism(ring(3.2), 0, 0.5, 0).prism(ring(2.8), 0.5, h).prism(ring(3.1), h, h + 0.35, 0).prism(ring(1.7), h + 0.35, h + 1.1, 0)
    }, 'h' + H + data.hall)
    for (const [id, o] of this.b) if (!seen.has(id)) { this.scene.remove(o.g); this.b.delete(id) }
    // 公園的樹：每完成一件日常就多一棵
    const r = rng('grove'), grove = []
    for (let i = 0, guard = 0; grove.length < Math.min(600, data.trees) && guard < 9000; guard++) {
      const p = bil(inset(PARK, 1.6), r(), r()), k = 0.6 + r() * 0.65
      const pond = ((p[0] - 0.5) / 12.2) ** 2 + ((p[1] - 1.2) / 8) ** 2 < 1, hut = p[0] < -11.5 && p[1] < -2, plaza = Math.hypot(p[0] - PLAZA[0], p[1] - PLAZA[1]) < 4
      if (!pond && !hut && !plaza) grove.push([...p, k])
    }
    this.plant(grove, ...this.grove)
    this.targets(); this.setNight(this.night); this.dirty = true; this.kick()
  }
  put(id, zone, day, quad, build, key) {
    let o = this.b.get(id)
    if (o?.key === key) { o.day = day; return }
    const m = new Mesher(), r = rng(id); build(m, r)
    const geo = m.geometry(); geo.computeBoundingBox()
    const was = o?.cur ?? 0
    if (o) { this.scene.remove(o.g); o.mesh.geometry.dispose() }
    const mat = o?.mesh.material || buildingMaterial(r()); mat.userData.u.uCol.value.set(ZONES[zone].deep)
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.id = id
    const g = new THREE.Group(); g.position.y = 0.32; g.add(mesh, new THREE.LineSegments(new THREE.EdgesGeometry(geo, 24), this.lines))
    this.scene.add(g)
    o = { id, zone, day, key, g, mesh, c: center(quad), h: geo.boundingBox.max.y, cur: id[0] === '@' ? 1 : was, to: 1 }
    g.scale.y = Math.max(0.001, o.cur); g.visible = o.cur > 0.002
    this.b.set(id, o)
  }
  frame(T, floors) { // 單字大樓還沒蓋的部分：虛線框和塔吊
    if (this.ghost?.key === floors + '' + T) return
    if (this.ghost) this.scene.remove(this.ghost.g)
    const q = inset(T, 1.2), g = new THREE.Group(), y = (f) => 0.82 + f * FLOOR, pts = []
    const seg = (a, b) => pts.push(new THREE.Vector3(...a), new THREE.Vector3(...b))
    if (floors < TOWER_FLOORS) {
      for (const p of q) seg([p[0], y(floors), p[1]], [p[0], y(TOWER_FLOORS), p[1]])
      for (let f = Math.ceil((floors + 1) / 10) * 10; f <= TOWER_FLOORS; f += 10) q.forEach((p, i) => { const s = q[(i + 1) % 4]; seg([p[0], y(f), p[1]], [s[0], y(f), s[1]]) })
      const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), this.ghostM ||= new THREE.LineDashedMaterial({ color: ZONES.study.deep, dashSize: 0.55, gapSize: 0.4 })); l.computeLineDistances(); g.add(l)
      const steel = this.steel ||= new THREE.MeshStandardMaterial({ color: '#e2572f', roughness: 0.6 }), box = (w, h, d, x, yy, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel); m.position.set(x, yy, z); return m }
      const at = bil(T, 0.04, 0.96), h = y(floors) + 6.5; g.add(box(0.34, h, 0.34, at[0], h / 2, at[1]))
      const jib = this.jib = new THREE.Group(); jib.position.set(at[0], h, at[1]); jib.add(box(9.5, 0.26, 0.26, 3, 0, 0), box(0.24, 1.6, 0.24, 0, 0.7, 0), box(1.2, 0.8, 0.6, -1.5, -0.3, 0), box(0.06, 3.4, 0.06, 6, -1.8, 0), box(0.8, 0.3, 0.5, 6, -3.6, 0)); jib.rotation.y = 0.7; g.add(jib)
    } else this.jib = null
    this.scene.add(g); this.ghost = { key: floors + '' + T, g, top: y(TOWER_FLOORS) }
  }

  targets() {
    for (const o of this.b.values()) o.to = o.day <= this.day ? 1 : 0
    if (this.reduced) for (const o of this.b.values()) o.cur = o.to
    this.anim = true; this.kick()
  }
  setDay(d) { this.day = d; this.targets() }
  highlight() {
    for (const o of this.b.values()) o.sel = o.id === this.sel ? 1 : this.zone && o.zone === this.zone ? 0.72 : 0
    this.anim = true; this.kick()
  }
  select(id, fly) {
    this.sel = id; this.highlight(); const o = this.b.get(id)
    if (fly && o) { this.want.focus.set(o.c[0], Math.min(6, o.h / 2), o.c[1]); this.want.zoom = 0.5 }
    this.kick()
  }
  pickZone(z) { this.zone = z; this.highlight() }
  home() { this.want.focus.set(0, 0, 0); this.want.zoom = 1; this.kick() }
  nudge(f) { if (this.walking) this.walk.push -= Math.log(f) * 20; else this.want.zoom = Math.min(1.25, Math.max(0.28, this.want.zoom * f)); this.kick() }

  enter() { // 從空中降到街上；選著哪棟就走到哪棟前面
    this.walk.startAt(this.b.get(this.sel)?.c); this.walking = true; this.hold = false; this.home()
  }
  leave() { this.walking = false; this.kick() }
  show() { this.fire.start(this.az); this.kick() }
  photo(kind, light) { // 照現在的方向和時間軸拍一張高解析度的圖，拍完全部還原
    const phone = kind === 'phone', [W, H, q] = phone ? [430, 932, 3] : [1280, 720, 2], { r, scene, safe, mode, onSky } = this, sh = this.sun.shadow
    const glow = [...this.b.values()].map((o) => o.mesh.material.userData.u.uSel), was = glow.map((u) => u.value), out = document.createElement('canvas'), bg = document.createElement('canvas'); let sky
    try {
      this.onSky = (s) => { sky = s }; this.setLight(light === 'party' ? 'night' : light); glow.forEach((u) => { u.value = 0 })
      this.W = W; this.H = H; this.safe = phone ? [H * 0.36, 0, H * 0.13, 0] : [light === 'party' ? 120 : 40, 40, 40, 40] // 手機上面留給時鐘，下面留給按鈕
      r.setPixelRatio(q); r.setSize(W, H, false); sh.mapSize.set(2048, 2048); sh.map?.dispose(); sh.map = null
      this.fit(); this.place(this.dist * this.zoom, this.focus); if (this.wk) this.blend()
      const see = this.cam.getWorldDirection(new THREE.Vector3())
      this.fire.stop(); if (light === 'party') this.fire.still(Math.atan2(-see.x, -see.z), this.cam.fov, phone)
      this.xmas?.step(1000, this.night)
      bg.width = 4; bg.height = 512; const g = bg.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 512); k.addColorStop(0, sky.top); k.addColorStop(1, sky.bot); g.fillStyle = k; g.fillRect(0, 0, 4, 512)
      scene.background = new THREE.CanvasTexture(bg); scene.background.colorSpace = THREE.SRGBColorSpace
      r.shadowMap.needsUpdate = true; r.render(scene, this.cam)
      out.width = W * q; out.height = H * q; out.getContext('2d').drawImage(this.canvas, 0, 0, out.width, out.height)
    } finally {
      scene.background?.dispose(); scene.background = null; this.fire.stop(); glow.forEach((u, i) => { u.value = was[i] })
      this.onSky = onSky; this.setLight(mode); this.resize(safe)
      cancelAnimationFrame(this.raf); this.beat = this.clock = 0; this.tick() // 馬上重畫，畫面才不會閃
    }
    return out
  }
  signs(max) { // 街上看得到的前幾棟，近的優先
    const now = performance.now(), eye = this.cam.position
    if (!this.seenAt || now - this.seenAt > 260) {
      this.seenAt = now; const all = [...this.b.values()].filter((o) => o.id[0] !== '@' && o.cur > 0.9), mesh = all.map((o) => o.mesh), ray = new THREE.Raycaster(), v = new THREE.Vector3()
      this.seen = all.map((o) => [Math.hypot(o.c[0] - eye.x, o.c[1] - eye.z), o]).filter(([d, o]) => d < 46 && Math.abs(v.set(o.c[0], 2, o.c[1]).project(this.cam).x) < 1 && v.z < 1).sort((a, b) => a[0] - b[0]).slice(0, 12)
        .filter(([, o]) => { ray.set(eye, v.set(o.c[0], Math.min(o.h * 0.6, 3), o.c[1]).sub(eye).normalize()); return ray.intersectObjects(mesh)[0]?.object === o.mesh }).slice(0, max)
    }
    return this.seen.map(([, o]) => { const d = Math.hypot(o.c[0] - eye.x, o.c[1] - eye.z), v = new THREE.Vector3(o.c[0], Math.min(o.h * 0.8, EYE_UP + d * 0.2), o.c[1]).project(this.cam); return { id: o.id, x: (v.x + 1) * this.W / 2, y: (1 - v.y) * this.H / 2, ok: v.z < 1 } })
  }

  setLight(mode) { // now｜am｜dusk｜night
    this.mode = mode
    const s = sun(new Date()), deg = mode === 'now' ? (s.alt * 180) / Math.PI : { am: 38, dusk: 3, night: -20 }[mode]
    const az = mode === 'now' ? s.az : { am: 2.72, dusk: -2.05, night: 2.5 }[mode], k = skyAt(deg)
    const a = (Math.max(deg, deg < -3 ? 48 : 9) * Math.PI) / 180, z = deg < -3 ? 2.5 : az
    this.sun.position.set(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a)).multiplyScalar(170)
    this.sun.color.copy(k.sc); this.sun.intensity = k.si; this.hemi.color.copy(k.hs); this.hemi.groundColor.copy(k.hg); this.hemi.intensity = k.hi
    this.setNight(k.night); this.onSky?.({ top: k.top.getStyle(), bot: k.bot.getStyle(), dark: k.night > 0.6, deg }); this.dirty = true; this.kick()
  }
  setNight(n) {
    this.night = n; for (const o of this.b.values()) o.mesh.material.userData.u.uNight.value = n
    this.lampM.opacity = 0.75 * n; this.lines.color.set(n > 0.6 ? '#0a0e20' : '#22252b'); this.lines.opacity = n > 0.6 ? 0.55 : 0.4
    this.water.color.set(n > 0.6 ? '#4a6fb0' : '#7fc4dc'); this.ghostM?.color.set(n > 0.6 ? '#b8a0f0' : ZONES.study.deep)
  }

  controls() {
    const c = this.canvas, P = new Map(); let moved = 0, gap = 0
    c.addEventListener('pointerdown', (e) => { P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; gap = 0; this.touched = true })
    addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy)
      if (P.size === 2) { const [a, b] = [...P.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.nudge(gap / g); gap = g }
      else if (moved > 4 && this.walking) { this.walk.look(dx, e.pointerType === 'mouse' ? dy : 0); c.setPointerCapture?.(e.pointerId) }
      else if (moved > 4) { this.az -= dx * 0.006; if (e.pointerType === 'mouse') this.pol = Math.min(1.3, Math.max(0.45, this.pol - dy * 0.005)); c.setPointerCapture?.(e.pointerId) }
      this.kick()
    })
    const up = (e) => { const had = P.delete(e.pointerId); if (had && e.type === 'pointerup' && moved < 7 && !P.size) this.pick(e) }
    addEventListener('pointerup', up); addEventListener('pointercancel', up)
    c.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); this.nudge(Math.exp(e.deltaY * 0.004)) }, { passive: false })
  }
  pick(e) {
    const b = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.cam)
    const hit = ray.intersectObjects([...this.b.values()].filter((o) => o.g.visible).map((o) => o.mesh))[0]
    this.onPick(hit ? hit.object.userData.id : null)
  }

  resize(safe) {
    this.safe = safe; const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.W = w; this.H = h; this.sharp(); this.fit(); this.pace.reset()
  }
  sharp() { // 解析度和陰影，跟不上時降級
    const n = this.level || 0, top = Math.min(devicePixelRatio, this.W < 800 ? 2 : 1.75), s = this.sun.shadow, size = n || this.W < 800 ? 1024 : 2048
    this.r.setPixelRatio(Math.min(top, [top, 1.5, 1.1, 0.8][n])); this.r.setSize(this.W, this.H, false)
    if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null }
    this.dirty = true; this.kick()
  }
  place(d, f) { const s = Math.sin(this.pol); this.cam.position.set(f.x + d * s * Math.sin(this.az), f.y + d * Math.cos(this.pol), f.z + d * s * Math.cos(this.az)); this.cam.lookAt(f); this.cam.updateMatrixWorld() }
  fit() { // 讓整塊底板剛好放進文字和時間軸之間
    const { W, H, cam } = this, [t, r, b, l] = this.safe, sw = W - l - r, sh = H - t - b, o = new THREE.Vector3(), v = new THREE.Vector3()
    cam.fov = 24; cam.near = 10; cam.clearViewOffset(); cam.aspect = W / H; cam.updateProjectionMatrix()
    const az = this.az, slim = W <= 620, bleed = slim ? 1.34 : 1.03, pts = []
    if (!this.touched) this.pol = slim ? 0.76 : 0.98
    for (const x of [-1, 1]) for (const z of [-1, 1]) pts.push([(x * BOARD.w) / 2, -2.4, (z * BOARD.d) / 2], [x * 44, 16, z * 36])
    pts.push([45.8, 34, -4.5])
    let d = 260, box
    this.az = -0.5
    for (let i = 0; i < 12; i++) {
      this.place(d, o); box = [9, 9, -9, -9]
      for (const p of pts) { v.set(...p).project(cam); box = [Math.min(box[0], v.x), Math.min(box[1], v.y), Math.max(box[2], v.x), Math.max(box[3], v.y)] }
      d *= Math.max(((box[2] - box[0]) * W) / 2 / (sw * bleed), ((box[3] - box[1]) * H) / 2 / (sh * 1.02))
    }
    this.az = az; this.dist = d
    const cx = ((box[0] + box[2]) / 2 + 1) * W / 2, cy = (1 - (box[1] + box[3]) / 2) * H / 2
    this.off = [cx - (l + sw / 2), cy - (t + sh / 2)]
    cam.setViewOffset(W, H, this.off[0], this.off[1], W, H)
  }
  blend() { // 空中和街上兩個鏡位之間的過渡
    const { cam, from, W, H } = this, k = this.wk * this.wk * (3 - 2 * this.wk), far = (1 - k) ** 2.6
    from.position.copy(cam.position); from.quaternion.copy(cam.quaternion); this.walk.pose(cam)
    cam.position.lerp(from.position, far); cam.quaternion.slerp(from.quaternion, 1 - k ** 2.2)
    cam.fov = 24 + ((W / H < 1 ? 70 : 48) - 24) * k; cam.near = 0.25; cam.setViewOffset(W, H, this.off[0] * (1 - k), this.off[1] * (1 - k), W, H); cam.updateMatrixWorld()
  }
  project(id) { // 樓頂在畫面上的位置
    const o = this.b.get(id); if (!o || !this.W) return null
    const top = id === '@tower' ? Math.max(o.h, 3) : o.h
    return this.toScreen(o.c[0], 0.3 + top * Math.max(o.cur, 0.05), o.c[1])
  }
  toScreen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return [(v.x + 1) * this.W / 2, (1 - v.y) * this.H / 2] }
  zoneAt(z) { const c = z === 'park' ? center(PARK) : this.plan?.[z].center; return c && this.toScreen(c[0], z === 'work' ? 23 : z === 'study' ? 9 : z === 'park' ? 5 : 8, c[1]) }

  kick() { if (!this.live || document.hidden) this.beat = 0; else if (!this.raf) this.raf = requestAnimationFrame(() => this.tick()) }
  tick() {
    this.raf = 0
    if (!this.W) return
    const now = performance.now(), slim = this.W < 800
    if (this.beat) this.pace.frame(now - this.beat)
    this.beat = now
    if (slim && this.idle && now - this.clock < 30) return this.kick() // 手機上只剩車子在動時，一秒 30 格就好
    const dt = Math.min(0.05, (now - this.clock) / 1000); this.clock = now
    const e = 1 - Math.exp(-dt * 6); let busy = !this.reduced
    if (this.anim) {
      let on = false
      for (const o of this.b.values()) {
        const d = o.to - o.cur, u = o.mesh.material.userData.u.uSel, s = (o.sel || 0) - u.value
        if (Math.abs(d) > 0.002) { o.cur += d * (1 - Math.exp(-dt * 7)); on = true; this.dirty = true } else if (d) { o.cur = o.to; this.dirty = true }
        if (Math.abs(s) > 0.01) { u.value += s * (1 - Math.exp(-dt * 10)); on = true } else u.value = o.sel || 0
        o.g.scale.y = Math.max(0.001, o.cur); o.g.visible = o.cur > 0.002
      }
      this.anim = on; busy ||= on
    }
    const dz = this.want.zoom - this.zoom; this.zoom += dz * e; this.focus.lerp(this.want.focus, e); if (Math.abs(dz) > 0.001 || this.focus.distanceTo(this.want.focus) > 0.02) busy = true
    if (!this.reduced) {
      this.drive(dt); if (this.jib) this.jib.rotation.y += dt * 0.1
      if (!this.touched) this.az = -0.5 + Math.sin(now / 9000) * 0.13
    }
    const to = this.walking ? 1 : 0
    if (this.wk !== to) { this.wk = this.reduced ? to : Math.min(1, Math.max(0, this.wk + (to ? dt : -dt) / 2.2)); busy = this.anim = true; if (!this.wk) this.fit() }
    if (this.wk && this.walk.step(dt, this.walking && this.wk === 1 && !this.hold && !this.reduced ? 2.6 : 0)) busy = true
    if (this.fire.step(dt, this.wk ? this.cam.fov : 24)) busy = true
    this.xmas?.step(now, this.night)
    this.idle = !this.anim && !this.wk && this.fire.t < 0 && Math.abs(dz) < 0.001
    this.place(this.dist * this.zoom, this.focus); if (this.wk) this.blend()
    if (this.dirty) { this.r.shadowMap.needsUpdate = true; this.dirty = false }
    this.r.render(this.scene, this.cam); this.onFrame?.()
    if (busy) this.kick(); else this.beat = 0
  }
}

function beam() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32
  const g = c.getContext('2d'), r = g.createRadialGradient(4, 16, 0, 4, 16, 58); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 64, 32); return new THREE.CanvasTexture(c)
}
