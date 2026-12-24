// 走進街上的路線、煙火、節日布置
import * as THREE from '../vendor/three.module.min.js'
import { PARK, inset, rng } from './layout.js'

/* ── 路線：貼著公園繞一圈，四角修圓，左手邊是房子 ── */
const EYE = 1.6
const LOOP = (() => {
  const ring = inset(PARK, -0.7).map(([x, z]) => new THREE.Vector3(x, 0, z)), path = new THREE.CurvePath(), cut = 3.4
  const part = ring.map((p, i) => { const to = (q) => p.clone().add(q.clone().sub(p).setLength(cut)); return [to(ring[(i + 3) % 4]), p, to(ring[(i + 1) % 4])] })
  part.forEach((c, i) => { path.add(new THREE.LineCurve3(c[2], part[(i + 1) % 4][0])); path.add(new THREE.QuadraticBezierCurve3(...part[(i + 1) % 4])) })
  return path
})()
const LEN = LOOP.getLength(), wrap = (s) => ((s % LEN) + LEN) % LEN

export class Walk {
  constructor() { this.s = 0; this.push = 0; this.yaw = 0; this.pitch = 0; this.turn = 0 }
  startAt(c) { // 從離這棟最近的地方開始，退後幾步才看得到它
    let best = Infinity
    if (c) for (let s = 0; s < LEN; s += 0.5) { const p = LOOP.getPoint(s / LEN), d = (p.x - c[0]) ** 2 + (p.z - c[1]) ** 2; if (d < best) { best = d; this.s = s } }
    this.s = wrap(this.s - 7); this.push = this.yaw = this.pitch = 0
  }
  step(dt, speed) { const j = this.push * (1 - Math.exp(-dt * 4)); this.push -= j; this.s = wrap(this.s + j + speed * dt); return Math.abs(this.push) > 0.02 }
  look(dx, dy) { this.yaw += dx * 0.0045; this.pitch = Math.max(-0.35, Math.min(0.7, this.pitch + dy * 0.003)) }
  pose(cam) {
    const p = LOOP.getPoint(this.s / LEN), a = LOOP.getPoint(wrap(this.s + 1.2) / LEN), h = Math.atan2(a.x - p.x, a.z - p.z) + (cam.aspect < 1 ? 0.5 : 0.36) + this.yaw, v = 0.13 + this.pitch
    cam.position.set(p.x, EYE, p.z); cam.lookAt(p.x + Math.sin(h) * Math.cos(v), EYE + Math.sin(v), p.z + Math.cos(h) * Math.cos(v))
  }
}

/* ── 煙火 ── */
const SHELLS = 9, SPARKS = 120, GAP = 0.62
export class Fireworks {
  constructor(scene) {
    const n = SHELLS * SPARKS, g = this.g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    this.m = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.05, map: dot(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })) // 只加光不加不透明度，天空是網頁背景，不然熄掉的火花會變黑點
    this.m.frustumCulled = false; this.m.visible = false
    this.glow = new THREE.PointLight('#fff', 0, 130, 1.1); scene.add(this.m, this.glow)
    this.v = new Float32Array(n * 3); this.c = new THREE.Color(); this.t = -1
  }
  start(az = -0.5) { // 一律放在城市後方的天空，不管現在從哪個方向看
    const cols = ['#ff6a4a', '#ffd257', '#7ee0a0', '#8fb7ff', '#ff9ad5', '#fff1c9']
    this.shells = Array.from({ length: SHELLS }, (_, i) => { const a = ((i * 0.38 + Math.random() * 0.2) % 1 - 0.5) * 78, b = -16 - Math.random() * 12; return { at: i * GAP + Math.random() * 0.3, x: a * Math.cos(az) + b * Math.sin(az), y: 31 + Math.random() * 11, z: b * Math.cos(az) - a * Math.sin(az), c: new THREE.Color(cols[i % cols.length]), r: 10 + Math.random() * 7 } })
    for (let i = 0; i < SHELLS * SPARKS; i++) { // 球面上平均散開
      const k = i % SPARKS, y = 1 - (2 * k + 1) / SPARKS, q = Math.sqrt(1 - y * y), a = k * 2.39996, s = this.shells[Math.floor(i / SPARKS)].r * (0.86 + Math.random() * 0.2)
      this.v.set([q * Math.cos(a) * s, y * s, q * Math.sin(a) * s], i * 3)
    }
    this.t = 0; this.m.visible = true
  }
  still(az, fov, tall) { // 停在五發都開著的那一刻，拍照用；直的照片天空高，往上放
    this.start(az); this.shells.forEach((s, i) => { s.at = [0.2, 0.55, 0.85, 1.15, 1.3][i] ?? 9; s.y += tall ? [18, 34, 25, 40, 14][i] || 0 : 5; if (tall) { s.x *= 0.7; s.z *= 0.7 } }); this.step(1.75, fov)
  }
  stop() { this.t = -1; this.m.visible = false; this.glow.intensity = 0 }
  step(dt, fov = 24) {
    if (this.t < 0) return false
    this.m.material.size = 1.25 / Math.tan((fov * Math.PI) / 360) // three 的點大小不管視角，要自己換算
    this.t += dt; const P = this.g.attributes.position.array, C = this.g.attributes.color.array; let best = 0
    this.shells.forEach((s, j) => {
      const t = this.t - s.at, rise = t < 0, k = rise ? 0 : (1 - Math.exp(-2.4 * t)), f = rise ? 0 : Math.max(0, 1 - t / 2.3) ** 1.4, up = Math.max(0, 1 + t / 0.8) // 上升 0.8 秒再炸開
      for (let i = j * SPARKS; i < (j + 1) * SPARKS; i++) {
        const o = i * 3, tail = (i % SPARKS) / SPARKS, lead = rise && i % SPARKS < 14
        P[o] = s.x + this.v[o] * k; P[o + 1] = rise ? s.y * (up - tail * 0.6) : s.y + this.v[o + 1] * k - 2.6 * t * t; P[o + 2] = s.z + this.v[o + 2] * k
        const w = lead && up > 0 ? 0.55 * (1 - tail * 6) : f * (t > 1.2 && (i * 7 + Math.floor(t * 16)) % 3 ? 0.35 : 1)
        C[o] = s.c.r * w; C[o + 1] = s.c.g * w; C[o + 2] = s.c.b * w
      }
      if (t >= 0 && f > best) { best = f; this.glow.color.copy(s.c); this.glow.position.set(s.x, s.y, s.z) }
    })
    this.glow.intensity = best * best * 260
    this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true
    if (this.t > SHELLS * GAP + 2.7) this.stop()
    return this.t >= 0
  }
}
function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 32
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c)
}

/* ── 節日 ── */
export function festival(d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate(), h = d.getHours()
  if ((m === 12 && day === 31 && h >= 18) || (m === 1 && day === 1 && h < 5)) return 'newyear'
  return m === 12 && day >= 15 && day <= 27 ? 'xmas' : ''
}
export const PLAZA = [17, 6.4] // 公園東邊固定留一塊空地，聖誕樹放這裡
export class XmasTree {
  constructor(scene, lines) {
    const g = this.g = new THREE.Group(), leaf = new THREE.MeshStandardMaterial({ color: '#3d8a55', roughness: 1, flatShading: true }), r = rng('xmas')
    const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); return m }
    add(new THREE.CylinderGeometry(0.4, 0.5, 1.4, 8), new THREE.MeshStandardMaterial({ color: '#8d7a66' }), 0.7)
    const tiers = [[3.3, 4.2, 1.2], [2.6, 3.8, 3.4], [1.9, 3.3, 5.5], [1.2, 2.7, 7.4]], spots = []
    for (const [rad, h, y] of tiers) {
      const c = add(new THREE.ConeGeometry(rad, h, 10), leaf, y + h / 2); g.add(new THREE.LineSegments(new THREE.EdgesGeometry(c.geometry, 30), lines).translateY(y + h / 2))
      for (let i = 0, n = Math.round(rad * 9); i < n; i++) { const t = 0.04 + r() * 0.5, a = r() * 6.283, q = rad * (1 - t) + 0.06; spots.push([Math.cos(a) * q, y + h * t, Math.sin(a) * q]) }
    }
    const d = new THREE.Object3D()
    this.bulbs = ['#ff5a3d', '#ffd866', '#ffffff'].map((col, k) => {
      const list = spots.filter((_, i) => i % 3 === k), m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true }), list.length)
      list.forEach((p, i) => { d.position.set(...p); d.updateMatrix(); m.setMatrixAt(i, d.matrix) }); m.frustumCulled = false; g.add(m); return m
    })
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.62), new THREE.MeshBasicMaterial({ color: '#ffd23f' })); star.position.y = 10.5; star.scale.y = 1.35; g.add(star); this.star = star
    g.position.set(PLAZA[0], 0.32, PLAZA[1]); scene.add(g)
  }
  step(now, night) { this.star.rotation.y = now / 1400; this.bulbs.forEach((b, i) => { b.material.opacity = night > 0.5 ? 0.62 + 0.38 * Math.sin(now / 420 + i * 2.1) : 1 }) }
}
