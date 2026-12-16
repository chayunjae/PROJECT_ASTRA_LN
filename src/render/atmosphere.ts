import {
  AdditiveBlending, BufferGeometry, Color, ConeGeometry, DirectionalLight, DoubleSide,
  DynamicDrawUsage, Float32BufferAttribute, Fog, Group, HemisphereLight, LineBasicMaterial,
  LineSegments, Mesh, PlaneGeometry, PointLight, ShaderMaterial, SpotLight, Vector3,
  type Scene,
} from 'three'
import { clamp, direction, dist2, type Point } from '../core/math.ts'
import { darkness } from '../core/light.ts'
import type { Run } from '../core/state.ts'
import type { Preferences } from '../platform/preferences.ts'

const axis = new Vector3(0, -1, 0)
const ray = new Vector3()
const amber = new Color(0xff9956)
const dawn = new Color(0xff9360)
const daylight = new Color(0xffffec)
const moon = new Color(0x80a8de)
const steel = new Color(0x61858f)
const mist = new Color(0x8da6a7)
const nightFog = new Color(0x13222e)

function scatteringCone(color: number, width: number, length: number) {
  const geometry = new ConeGeometry(width, length, 20, 1, true)
  geometry.translate(0, -length / 2, 0)
  const material = new ShaderMaterial({
    uniforms: {
      glow: { value: new Color(color) },
      density: { value: .12 },
      reach: { value: length },
    },
    vertexShader: `
      varying vec3 local;
      varying vec3 cameraLocal;
      void main() {
        local = position;
        cameraLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform vec3 glow;
      uniform float density;
      uniform float reach;
      varying vec3 local;
      varying vec3 cameraLocal;
      void main() {
        // Approximate the illuminated path length through a cone of water droplets.
        vec3 dir = normalize(cameraLocal-local);
        vec3 side = normalize(vec3(local.x, length(local.xz)/max(.01,-local.y), local.z));
        float angle = pow(abs(dot(side,dir)), 1.6);
        float progression = clamp(-local.y/reach,0.,1.);
        float fade = (1.-smoothstep(.32,1.,progression)) * (.4 + angle);
        gl_FragColor = vec4(glow, density * fade * .43);
        #include <colorspace_fragment>
      }
    `,
    side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
  })
  material.forceSinglePass = true
  return new Mesh(geometry, material)
}

function fogVolume() {
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: .05 }, fogTint: { value: new Color(0x96b9ba) } },
    vertexShader: `
      varying vec3 location;
      void main() {
        location = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(location,1.);
      }
    `,
    fragmentShader: `
      varying vec3 location;
      uniform float time;
      uniform float amount;
      uniform vec3 fogTint;
      float hash(vec2 v) {
        vec3 p = fract(v.xyx*vec3(.1031,.103,.0973));
        p += dot(p,p.yzx + 33.33);
        return fract((p.x+p.y)*p.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
      }
      void main() {
        vec3 direction = normalize(cameraPosition-location);
        float vapor = 0.;
        for(int j=0;j<4;j++) {
          vec3 v = location - direction*(float(j)*.8);
          vec2 c = v.xz * .14 + vec2(time*.043, time*-.019);
          vapor += (noise(c)+.38*noise(c*3.9+time*.016))*.25;
        }
        gl_FragColor=vec4(fogTint,amount*smoothstep(.29,.98,vapor));
        #include <colorspace_fragment>
      }
    `,
    depthWrite: false, transparent: true, side: DoubleSide,
  })
  material.forceSinglePass = true
  const plane = new Mesh(new PlaneGeometry(88, 88), material)
  plane.rotation.x = -Math.PI / 2
  return plane
}

class Precipitation {
  private readonly count = 1500
  private readonly vertices = new Float32Array(this.count * 6)
  private readonly drops = new Float32Array(this.count * 3)
  private readonly geom = new BufferGeometry()
  private readonly paint = new LineBasicMaterial({ color: 0xb4d3e0, depthWrite: false, transparent: true, opacity: .28 })
  readonly lines = new LineSegments(this.geom, this.paint)

  constructor() {
    for (let i = 0; i < this.drops.length; i += 3) {
      this.drops[i] = Math.random() * 42
      this.drops[i+1] = Math.random() * 14
      this.drops[i+2] = Math.random() * 42
    }
    this.geom.setAttribute('position', new Float32BufferAttribute(this.vertices, 3).setUsage(DynamicDrawUsage))
    this.lines.frustumCulled = false
  }

  update(run: Run, time: number, low: boolean) {
    const { weather, player } = run.state
    const snow = weather === 'snow'
    this.lines.visible = snow || weather === 'rain' || weather === 'storm'
    if (!this.lines.visible) return
    const n = Math.floor(this.count * (low ? .29 : 1) * (weather === 'storm' ? 1 : .73))
    const attr = this.geom.attributes.position
    const room = run.world.interior(player)
    let written = 0
    this.paint.color.setHex(snow ? 0xf1fbff : 0x99bbd5)
    this.paint.opacity = snow ? .67 : weather === 'storm' ? .37 : .24
    const speed = snow ? 1.24 : weather === 'storm' ? 22 : 16
    for (let i = 0; i < n; i++) {
      const rawX = this.drops[i * 3] + time * (snow ? -.44 : -2.9)
      const rawZ = this.drops[i * 3 + 2] + (snow ? Math.sin(i + time) * .36 : 0)
      const x = rawX - Math.floor((rawX - player.x + 21) / 42) * 42
      const z = rawZ - Math.floor((rawZ - player.z + 21) / 42) * 42
      const y = 14 - ((this.drops[i * 3 + 1] + time * speed * (.85 + i % 5 * .07)) % 14)
      const length = snow ? .062 : .26 + (i % 3) * .09
      if (room) {
        // The roof is transparent during exploration. Clip rain against the revealed floor
        // in orthographic projection too, otherwise drops above the roof appear inside.
        const slope = y * .97325
        if ((Math.abs(x-room.x) < 6.1 && Math.abs(z-room.z) < 6.1) ||
            (Math.abs(x-slope-room.x) < 6.25 && Math.abs(z-slope-room.z) < 6.25)) continue
      }
      attr.setXYZ(written++, x, y, z)
      attr.setXYZ(written++, x + (snow ? .028 : length * .19), y + length, z)
    }
    this.geom.setDrawRange(0, written)
    attr.needsUpdate = true
  }

  dispose() {
    this.geom.dispose()
    this.paint.dispose()
  }
}

export class Atmosphere {
  private readonly scene: Scene
  private readonly sun = new DirectionalLight()
  private readonly sky = new HemisphereLight(0xc3e2ff, 0x948278)
  private readonly spot = new SpotLight(0xffedc8, 0, 15, .4, .57, 1.18)
  private readonly cone = scatteringCone(0xffedbc, 3.4, 10)
  private readonly fog = new Fog(0x708591, 39, 77)
  private readonly layer = fogVolume()
  private readonly weather = new Precipitation()
  private readonly torch = new PointLight(0xffd4aa, 5, 5, 1.3)
  private readonly streetLights: PointLight[] = []
  private readonly shafts: ReturnType<typeof scatteringCone>[] = []
  private readonly lights = new Group()
  private readonly transient = new PointLight(0xff9342, 0, 7, 1.55)
  private readonly target = new Vector3()

  constructor(scene: Scene,compact=false) {
    this.scene = scene
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 2, far: 82 })
    this.sun.shadow.camera.updateProjectionMatrix()
    const shadowSize = compact?1024:2048
    this.sun.shadow.mapSize.set(shadowSize,shadowSize)
    this.sun.shadow.bias = -.00022
    this.sun.shadow.normalBias = .032
    this.lights.add(this.sun, this.sun.target, this.sky, this.spot, this.spot.target, this.torch,
      this.transient, this.cone, this.layer, this.weather.lines)
    for (let i = 0; i < 5; i++) {
      const light = new PointLight(0xffac51, 15, 10.2, 1.62)
      const beam = scatteringCone(0xffb16b, 2.9, 4.52)
      this.streetLights.push(light)
      this.shafts.push(beam)
      this.lights.add(light, beam)
    }
    scene.add(this.lights)
    scene.fog = this.fog
    scene.background = this.fog.color
  }

  flare(at: Point, intensity: number) {
    this.transient.position.set(at.x, 1.12, at.z)
    this.transient.intensity = Math.max(this.transient.intensity, intensity)
  }

  update(run: Run, lamps: Point[], settings: Preferences, dt: number, time: number) {
    const s = run.state
    const p = s.player
    const low = settings.quality === 'low'
    const indoor = !!run.world.interior(p)
    const dark = darkness(s, indoor)
    const wet = s.weather === 'rain' || s.weather === 'storm'
    const misty = s.weather === 'fog'
    const flash = settings.flash && s.time - s.lastLightning < .11 ? 2.35 : 0
    const gold = clamp(1 - Math.abs((s.clock % 12) - 6) / 2.35)
    this.sun.color.copy(daylight).lerp(dawn, gold).lerp(moon, dark)
    this.sun.intensity = (3.08 - dark * 2.79) * (wet ? .9 : 1) + flash
    this.sky.intensity = (1.43 - dark * 1.17) * (indoor ? .8 : 1) + flash * .45
    this.sky.color.setHex(wet ? 0x9bcbef : 0xd1ecff)
    this.sky.groundColor.setHex(indoor ? 0x877468 : 0x647282)
    const x = Math.round(p.x * 4) / 4
    const z = Math.round(p.z * 4) / 4
    this.sun.target.position.set(x, 0, z)
    this.sun.position.set(x - 17 - gold * 9, 28 - gold * 9, z + 11)
    this.fog.color.copy(misty ? mist : steel).lerp(nightFog, dark)
    this.fog.near = misty ? 40 : indoor ? 50 : 44
    this.fog.far = misty ? 68 : 87
    this.layer.visible = !low && !indoor
    this.layer.position.set(x, 3.65, z)
    this.layer.material.uniforms.time.value = time
    this.layer.material.uniforms.amount.value = misty ? .17 : wet ? .047 : .033
    this.layer.material.uniforms.fogTint.value.copy(this.fog.color)

    const aim = p.vehicle ? { x: Math.sin(p.angle), z: Math.cos(p.angle) } : direction(p.dir)
    const spotlight = !!p.vehicle || p.light
    this.spot.position.set(p.x + aim.x * .38, 1.31, p.z + aim.z * .38)
    this.target.set(p.x + aim.x * 8.5, -.47, p.z + aim.z * 8.5)
    this.spot.target.position.lerp(this.target, Math.min(1, dt * 17))
    this.spot.intensity = spotlight ? (p.vehicle ? 64 : 26 + 20 * dark) : 0
    this.cone.position.copy(this.spot.position)
    this.cone.quaternion.setFromUnitVectors(axis, ray.subVectors(this.spot.target.position, this.spot.position).normalize())
    this.cone.visible = !low && spotlight
    this.cone.material.uniforms.density.value = .049 + dark * .15 + (misty ? .085 : 0)
    this.torch.position.set(p.x, 1.65, p.z)
    this.torch.intensity = spotlight ? 1.4 + dark * 3.8 : .28
    this.transient.intensity *= settings.flash ? Math.exp(-dt * 17) : 0
    const powered = s.structures.filter(o => o.hp > 0 && ['lamp','generator','relay'].includes(o.kind) && dist2(o,p) < 256)
    for (let i = 0; i < this.streetLights.length; i++) {
      const light = this.streetLights[i]
      const beam = this.shafts[i]
      // When needed, allocate the last pooled light to the deployed flame.
      if (i===this.streetLights.length-1 && s.torch && dist2(s.torch,p)<22*22) {
        const ember = s.torch
        const flicker = settings.flash ? Math.sin(time*19.8)*2.6 + Math.sin(time*9.7)*4.1 : 0
        light.position.set(ember.x,1.35,ember.z)
        light.color.setHex(0xff8a32)
        light.intensity = (47+flicker)*clamp(ember.expires-s.time)
        beam.visible = false
        continue
      }
      const at = powered[i] ?? lamps[i - powered.length]
      if (!at || (low && i > 1) || (!powered[i] && (dist2(at,p) > 525 || s.event?.kind === 'blackout'))) {
        light.intensity = 0
        beam.visible = false
        continue
      }
      const intensity = (i === 0 && settings.flash && Math.sin(time * 3.61) > .988) ? .56 : 1
      light.position.set(at.x, powered[i] ? 2.3 : 3.96, at.z)
      light.color.copy(amber)
      if (powered[i]) light.color.setHex(0x81eef1)
      light.intensity = (powered[i] ? 29 : 37 + dark * 39) * intensity
      beam.position.set(at.x, 4.21, at.z)
      beam.visible = !low && !powered[i]
      beam.material.uniforms.density.value = (.125 + dark * .118) * intensity
    }
    this.weather.update(run, time, low)
  }

  dispose() {
    this.sun.shadow.dispose()
    for (const mesh of [this.cone, this.layer, ...this.shafts]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.weather.dispose()
    this.lights.removeFromParent()
    this.scene.fog = null
  }
}
