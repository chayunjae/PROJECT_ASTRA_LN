// A loft is a sequence of horizontal garment cross-sections, specified by
// height, half-width, half-depth, centre Y, centre X. Larger power gives a
// round section. Accessories and cloth folds follow swept paths.
import { add, mul, sub, unit, cross } from './rig.mjs'

const circle = (n, i) => 2 * Math.PI * i / n
const power = (n, p) => Math.sign(n) * Math.pow(Math.abs(n), p)
export function sculpt() {
  const meshes = {}
  let node, part
  function bind(name) {
    node = name
    part = meshes[node] ??= { vertices: [], faces: [] }
  }
  function bridge(loops, color, cap = true) {
    const n = loops[0].length
    const offset = part.vertices.length
    for (const loop of loops) part.vertices.push(...loop)
    for (let l = 0; l < loops.length - 1; l++) {
      const tint = Array.isArray(color) ? color[l] ?? color.at(-1) : color
      const base = offset + l * n
      for (let i = 0; i < n; i++) {
        const a = base + i, b = base + (i + 1) % n
        part.faces.push([a,b,b+n,tint], [a,b+n,a+n,tint])
      }
    }
    if (cap) {
      const top = offset + (loops.length - 1) * n
      for (let i = 1; i < n - 1; i++) {
        part.faces.push([offset,offset+i+1,offset+i,Array.isArray(color) ? color[0] : color])
        part.faces.push([top,top+i,top+i+1,Array.isArray(color) ? color.at(-1) : color])
      }
    }
  }
  function loft(color, rows, n = 10, p = 1, distort) {
    const loops = rows.map(([z,x,y,cy=0,cx=0], k) => Array.from({ length:n }, (_,i) => {
      const a = circle(n,i) + Math.PI / n
      const v = [cx + x * power(Math.cos(a), p), cy + y * power(Math.sin(a), p), z]
      return distort ? distort(v,k,i) : v
    }))
    bridge(loops, color)
  }
  function pad(color, x,y,z, w,d,h, slope=0) {
    const r = Math.min(w,d,h) * .24
    loft(color, [
      [z-h/2,w/2-r,d/2-r,y,x-slope],
      [z-h/2+r,w/2,d/2,y,x-slope],
      [z+h/2-r,w/2,d/2,y,x+slope],
      [z+h/2,w/2-r,d/2-r,y,x+slope]
    ],8,.35)
  }
  function path(color, points, radius=.01, n=5) {
    let oldSide = [1,0,0]
    const loops = points.map((point, i) => {
      const tangent = unit(sub(points[Math.min(points.length-1, i+1)], points[Math.max(0, i-1)]))
      let wing = cross(tangent, oldSide)
      if (Math.hypot(...wing)<.03) wing = cross(tangent, [0,1,0])
      const up = unit(wing), side = unit(cross(up, tangent))
      oldSide = side
      return Array.from({length:n}, (_,j) => {
        const a = circle(n,j), r = point[3] ?? radius
        return add(point, add(mul(side, Math.cos(a)*r), mul(up, Math.sin(a)*r)))
      })
    })
    bridge(loops, color)
  }
  return { meshes, bind, loft, pad, path }
}
