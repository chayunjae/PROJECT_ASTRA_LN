import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3 } from 'three'
import type { SurfaceAtlas } from './surfaces.ts'
import type { RGB } from './paint.ts'

export type Point3 = [number, number, number]

const pigments = new Map<number, Color>()
const white = 0xffffff

function pigment(color: RGB) {
  let value = pigments.get(color)
  if (!value) {
    value = new Color(color)
    pigments.set(color, value)
  }
  return value
}

// A batch is one independently visible, shadow-casting part, sharing the city's single atlas.
// Authored in metres. A local wall looks out along +Z. Quarter turns preserve face winding.
export class Batch {
  private readonly vertices: number[] = []
  private readonly tints: number[] = []
  private readonly uvs: number[] = []
  private readonly indices: number[] = []
  side = 0

  constructor(private readonly atlas: SurfaceAtlas) {}

  private put([x, y, z]: Point3, color: Color, u: number, v: number) {
    switch (this.side & 3) {
      case 0: this.vertices.push(x, y, z); break
      case 1: this.vertices.push(z, y, -x); break
      case 2: this.vertices.push(-x, y, -z); break
      case 3: this.vertices.push(-z, y, x); break
    }
    this.tints.push(color.r, color.g, color.b)
    this.uvs.push(u, v)
  }

  // Counterclockwise when seen from outside, starting at the lower left of the image.
  face(a: Point3, b: Point3, c: Point3, d: Point3, color: RGB, tile = 'paint') {
    const offset = this.vertices.length / 3
    const [l, t, r, bottom] = this.atlas.bounds(tile)
    const ink = pigment(color)
    this.put(a, ink, l, bottom)
    this.put(b, ink, r, bottom)
    this.put(c, ink, r, t)
    this.put(d, ink, l, t)
    this.indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
  }

  triangle(a: Point3, b: Point3, c: Point3, color: RGB) {
    const offset = this.vertices.length / 3
    const [l, t, r, bottom] = this.atlas.bounds('paint')
    const ink = pigment(color)
    this.put(a, ink, l, t)
    this.put(b, ink, r, t)
    this.put(c, ink, l, bottom)
    this.indices.push(offset, offset + 1, offset + 2)
  }

  sign(x: number, y: number, z: number, w: number, h: number, tile: string, color = white) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2
    this.face([l, b, z], [r, b, z], [r, t, z], [l, t, z], color, tile)
  }

  pad(x: number, y: number, z: number, w: number, d: number, tile: string, color = white) {
    const l = x - w / 2, r = x + w / 2, b = z + d / 2, t = z - d / 2
    this.face([l, y, b], [r, y, b], [r, y, t], [l, y, t], color, tile)
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: RGB, tile = 'paint') {
    const l = x - w / 2, r = x + w / 2, bottom = y - h / 2, top = y + h / 2
    const f = z + d / 2, b = z - d / 2
    const a: Point3 = [l, bottom, f], e: Point3 = [l, top, f]
    const j: Point3 = [r, bottom, f], k: Point3 = [r, top, f]
    const m: Point3 = [r, bottom, b], n: Point3 = [r, top, b]
    const p: Point3 = [l, bottom, b], q: Point3 = [l, top, b]
    this.face(a, j, k, e, color, tile)
    this.face(j, m, n, k, color, tile)
    this.face(m, p, q, n, color, tile)
    this.face(p, a, e, q, color, tile)
    this.face(e, k, n, q, color, tile)
    this.face(a, p, m, j, color, tile)
  }

  tube(start: Point3, end: Point3, radius: number, color: RGB, sides = 8, endRadius = radius, caps = true) {
    const direction = new Vector3(...end).sub(new Vector3(...start)).normalize()
    const u = Math.abs(direction.y) < .96 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
    u.cross(direction).normalize()
    const v = new Vector3().crossVectors(direction, u)
    const lower: Point3[] = [], upper: Point3[] = []
    for (let i = 0; i < sides; i++) {
      const angle = (i + .5) * Math.PI * 2 / sides
      const normal = u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle))
      lower.push([start[0] + radius * normal.x, start[1] + radius * normal.y, start[2] + radius * normal.z])
      upper.push([end[0] + endRadius * normal.x, end[1] + endRadius * normal.y, end[2] + endRadius * normal.z])
    }
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides
      this.face(lower[i], lower[next], upper[next], upper[i], color)
      if (caps) {
        this.triangle(lower[next], lower[i], start, color)
        this.triangle(upper[i], upper[next], end, color)
      }
    }
  }

  // Sloping rectangular strips, useful for braces, rails and peeling sign frames.
  strip(x: number, y: number, tx: number, ty: number, z: number, width: number, color: RGB) {
    const scale = .5 * width / Math.hypot(tx - x, ty - y)
    const dx = -(ty - y) * scale, dy = (tx - x) * scale
    this.face([x - dx, y - dy, z], [tx - dx, ty - dy, z],
      [tx + dx, ty + dy, z], [x + dx, y + dy, z], color)
  }

  finish(name: string, shadow = true, cutout = false) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.tints, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    const mesh = new Mesh(geometry, cutout ? this.atlas.cutout : this.atlas.material)
    mesh.name = name
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    return mesh
  }
}
