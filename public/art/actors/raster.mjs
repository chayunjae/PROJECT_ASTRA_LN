// Orthographic offline-style sprite baker shared by Node and the equipment
// preview worker. Only small scratch buffers survive between animation frames.
import { clipMap } from './rig.mjs'
import { pose, walkingAction } from './motion.mjs'
import { buildActor } from './model.mjs'
import { buildProp } from './props.mjs'

export const tile = 144
export const pivot = [72,108]
export const pixelsPerMeter = 56
const pitch = 35 * Math.PI / 180
const tilt = Math.sin(pitch), rise = Math.cos(pitch)
const resolution = 2
const full = { tile, pivot, pixelsPerMeter }
export const mobile = { tile:72, pivot:[36,54], pixelsPerMeter:27 }
// Additional headroom for a high reach on the rising phase of a stride.
export const equipment = { ...full, pixelsPerMeter:54 }
const clamp = v => Math.max(0, Math.min(255, v)) | 0

export function baker(shape, dimensions = full) {
  const { tile, pivot, pixelsPerMeter } = dimensions
  const size = tile * resolution
  const m = pixelsPerMeter * resolution
  const depth = new Float32Array(size * size)
  const colors = new Uint32Array(size * size)
  const front = new Float32Array(tile * tile)
  const meshes = buildActor(shape)
  const pos = new Float32Array(3 * Math.max(...Object.values(meshes).map(g=>g.vertices.length)))
  const layers = Object.entries(meshes)
  const hero = shape.hero
  const props = {}

  function triangles(mesh, bone, dx, dy) {
    const [x,y,z,p] = bone
    for (let i=0, j=0; i<mesh.vertices.length; i++, j+=3) {
      const v = mesh.vertices[i]
      const a = p[0]+x[0]*v[0]+y[0]*v[1]+z[0]*v[2]
      const b = p[1]+x[1]*v[0]+y[1]*v[1]+z[1]*v[2]
      const h = p[2]+x[2]*v[0]+y[2]*v[1]+z[2]*v[2]
      const length = b*dx-a*dy
      pos[j] = pivot[0]*resolution + m*(a*dx+b*dy) - .5
      pos[j+1] = pivot[1]*resolution + m*(length*tilt-h*rise) - .5
      pos[j+2] = m*(length*rise+h*tilt)
    }
    for (let i=0; i<mesh.faces.length; i++) {
      const face = mesh.faces[i]
      const a = face[0]*3, b = face[1]*3, c = face[2]*3
      const x0 = pos[a], y0 = pos[a+1], z0 = pos[a+2]
      const ux = pos[b]-x0, uy = pos[b+1]-y0, uz = pos[b+2]-z0
      const vx = pos[c]-x0, vy = pos[c+1]-y0, vz = pos[c+2]-z0
      const area = ux*vy-uy*vx
      if (area < .00001) continue
      const left = Math.max(0, Math.ceil(Math.min(x0,pos[b],pos[c])))
      const right = Math.min(size-1, Math.floor(Math.max(x0,pos[b],pos[c])))
      const top = Math.max(0, Math.ceil(Math.min(y0,pos[b+1],pos[c+1])))
      const bottom = Math.min(size-1, Math.floor(Math.max(y0,pos[b+1],pos[c+1])))
      if (top>bottom || left>right) continue
      const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz
      const inv = 1/Math.sqrt(nx*nx+ny*ny+area*area)
      const key = Math.max(0, (-.37*nx-.69*ny+.61*area)*inv)
      const edge = Math.max(0, (-.91*nx-.36*ny-.23*area)*inv)
      const sky = Math.max(0, (.75*nx-.64*ny)*inv)
      const diffuse = .474 + Math.floor(key*5+.4)*.166
      const rim = edge*edge*edge, cold = sky*sky
      const color = face[3]
      const r = clamp((color>>16)*diffuse + 216*rim + 22*cold + 1)
      const g = clamp(((color>>8)&255)*(diffuse+.04) + 96*rim + 48*cold + 3)
      const blue = clamp((color&255)*(diffuse+.11) + 23*rim + 65*cold + 7)
      const pixel = r<<16 | g<<8 | blue
      const inverse = 1/area
      for (let row=top; row<=bottom; row++) {
        const sy = row-y0
        for (let col=left; col<=right; col++) {
          const sx = col-x0
          const u = (sx*vy-sy*vx)*inverse
          const v = (sy*ux-sx*uy)*inverse
          if (u<0 || v<0 || u+v>1) continue
          const z = z0+uz*u+vz*v
          const index = row*size+col
          if (z<depth[index]) continue
          depth[index] = z
          colors[index] = pixel
        }
      }
    }
  }

  function stamp(bones, dir, destination, width = tile, startX = 0, startY = 0) {
    const angle = dir * Math.PI / 4
    const dx = Math.cos(angle), dy = Math.sin(angle)
    depth.fill(-1000)
    for (const [key,mesh] of layers) triangles(mesh, bones[key], dx,dy)
    if (bones.prop) triangles(props[bones.prop] ??= buildProp(bones.prop), bones.gear, dx,dy)
    // Resolve visible coverage to crisp, palette-stepped squares.
    front.fill(-1000)
    for (let y = 0; y<tile; y++) {
      for (let x = 0; x<tile; x++) {
        const p = y*2*size+x*2
        let count=0, red=0, green=0, blue=0, nearest=-1000
        for (let k=0; k<4; k++) {
          const index = p + (k&1) + (k>>1)*size
          if (depth[index] < -999) continue
          const color = colors[index]
          nearest = Math.max(nearest, depth[index])
          red+=color>>16
          green+=color>>8 & 255
          blue+=color & 255
          count++
        }
        if (count<2) continue
        front[y*tile+x] = nearest
        const address = ((y+startY)*width+startX+x)*4
        destination[address] = red/count
        destination[address+1] = green/count
        destination[address+2] = blue/count
        destination[address+3] = 255
      }
    }
    // Neighbour depth gives small contact shadows, separations and a broken
    // sodium rim. The outermost ink line keeps silhouettes clear on wet roads.
    for (let y=1; y<tile-1; y++) {
      for (let x=1; x<tile-1; x++) {
        const p = y*tile+x
        const index = ((y+startY)*width+startX+x)*4
        const here = front[p], left = front[p-1], above = front[p-tile]
        const right = front[p+1], below = front[p+tile]
        if (here < -999) {
          if (Math.max(left,above,right,below)>-999) {
            destination[index]=9
            destination[index+1]=15
            destination[index+2]=23
            destination[index+3]=221
          }
          continue
        }
        const gleam = left < here-17 && above < here-4
        const edge = gleam ? (hero ? .72 : .48) : 0
        const shade = Math.max(above,left) > here + 8 ? .66 : (Math.min(below,right)<-999 ? .79 : 1)
        const red = destination[index], green = destination[index+1], blue = destination[index+2]
        destination[index] = clamp(red * shade + (255-red)*edge) & 248
        destination[index+1] = clamp(green * shade + (149-green)*edge) & 248
        destination[index+2] = clamp(blue * shade + (75-blue)*edge) & 248
      }
    }
  }
  return stamp
}

export function movementLayout(weapon) {
  const all = clipMap('survivor').clips
  const clips = {}
  let start = 0
  function append(name, base, phases = 1) {
    clips[name] = { ...all[base], start, phases }
    start += all[base].count * phases
  }
  for (const base of ['idle','walk','sprint','dash']) append(base,base)
  if (weapon) {
    append('movingAttack',weapon,4)
    if (!['axe','bat','knife'].includes(weapon)) {
      append('reload','reload')
      append('movingReload','reload',4)
    }
  }
  // 24 columns and up to 27 rows always fit within a 4096px texture.
  return { columns:24, rows:Math.ceil(start / 3), clips, weapon }
}

export function bake(shape, preview = false, movement = false, dimensions = movement ? equipment : full) {
  const { tile } = dimensions
  const layout = movement ? movementLayout(shape.weapon) : clipMap(shape.id)
  const columns = preview ? 8 : layout.columns
  const width = tile * columns, height = tile * (preview ? 1 : layout.rows)
  const rgba = new Uint8ClampedArray(width * height * 4)
  const stamp = baker(shape,dimensions)
  const clips = preview ? { idle: { start:0, count:1, loop:true } } : layout.clips
  for (const [name,clip] of Object.entries(clips)) {
    for (let f=0; f<clip.count; f++) {
      const t = f/Math.max(1, clip.count - (clip.loop ? 0 : 1))
      const phases = clip.phases ?? 1
      for (let phase = 0; phase < phases; phase++) {
        const bones = phases === 1 ? pose(shape,name,t) :
          walkingAction(shape,name === 'movingAttack' ? shape.weapon : 'reload',t,phase / phases)
        for (let dir=0; dir<8; dir++) {
          const cell = (clip.start + f * phases + phase) * 8 + dir
          stamp(bones, dir, rgba, width, (cell%columns)*tile, Math.floor(cell/columns)*tile)
        }
      }
    }
  }
  return { width, height, rgba }
}
