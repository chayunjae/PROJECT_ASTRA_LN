import { Box3, Group, Raycaster, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadCityKit } from '../../src/render/city/index.ts'
import { landmarks } from '../../src/data/districts.ts'
import { facilityIds } from '../../src/data/items.ts'
import { makeFacility } from '../../src/render/outpost.ts'
import { shops } from '../../src/render/city/surfaces.ts'

function inspect(root) {
  let batches = 0, triangles = 0
  const textures = new Set()
  root.traverse(node => {
    if (!node.isMesh) return
    batches++
    const { geometry, material } = node
    if (!geometry.index) throw new Error('Unindexed city mesh ' + node.name)
    triangles += geometry.index.count / 3
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      if (!attribute.array.every(Number.isFinite)) throw new Error('Invalid ' + name + ' on ' + node.name)
    }
    if (!material.map || !material.emissiveMap) throw new Error('Missing city maps on ' + node.name)
    textures.add(material.map)
    textures.add(material.emissiveMap)
  })
  return { batches, triangles, maps: textures.size }
}

function dimensions(model) {
  return new Box3().setFromObject(model).getSize(new Vector3())
}

// The physical world uses two 2.5 m entrances per block. Test decorative geometry as well as
// logical collision, including the lower edge of signs and the remains of each storefront.
function inspectEntries(kit) {
  const ray = new Raycaster()
  ray.far = 2
  let entranceRays = 0
  for (const district of [0, 1, 2]) for (const variant of [0, 1, 2, 3]) {
    for (const kind of Object.keys(shops)) {
      const { root } = kit.building(kind, variant, district)
      root.updateMatrixWorld()
      inspect(root)
      for (const offset of [-1.21, 0, 1.21]) for (const height of [.26, 1.3, 1.84]) {
        for (const east of [false, true]) {
          const origin = east ? new Vector3(7.03, height, offset) : new Vector3(offset, height, 7.03)
          ray.set(origin, east ? new Vector3(-1, 0, 0) : new Vector3(0, 0, -1))
          if (ray.intersectObject(root).length) throw new Error('Obstructed entrance on ' + kind)
          entranceRays++
        }
      }
    }
  }
  for (const [kind, width, length, variants] of [['car', 1.9, 4.25, 6], ['van', 2, 4.6, 3]]) {
    for (let i = 0; i < variants; i++) {
      const bounds = dimensions(kit.prop(kind, i))
      if (Math.abs(width - bounds.x) > .025 || Math.abs(length - bounds.z) > .025) {
        throw new Error('Unexpected vehicle extent on ' + kind + '-' + i)
      }
    }
  }
  return entranceRays
}

// Preserve templates in an editable metric gallery. Building shells and walkable interiors
// stay separate, and each named object's origin remains at its gameplay pivot.
export async function exportLibrary() {
  const kit = await loadCityKit()
  const entranceRays = inspectEntries(kit)
  const catalog = new Group()
  catalog.name = 'afterline-city'
  const register = (model, name, x, z) => {
    model.name = name
    model.position.set(x, 0, z)
    catalog.add(model)
  }
  for (let i = 0; i < 3; i++) {
    const ground = kit.ground(i, 0)
    const size = dimensions(ground)
    if (size.x !== 24 || size.z !== 24) throw new Error('Unexpected cell size')
    register(ground, 'street-' + i, i * 28, -28)
  }
  for (const [i, kind] of Object.keys(shops).entries()) {
    const district = kind === 'clinic' ? 2 : kind === 'warehouse' || kind === 'workshop' ? 1 : 0
    const { root, fade, outsideOccluders } = kit.building(kind, i % 4, district)
    if (fade.length !== 1 || fade[0].parent !== root || outsideOccluders[0]?.parent !== root) throw new Error('Invalid fade layer on ' + kind)
    register(root, kind, i % 3 * 23, Math.floor(i / 3) * 22)
  }
  const props = ['car', 'van', 'lamp', 'hydrant', 'bin', 'crate', 'drum', 'barrier',
    'tree', 'bench', 'kiosk', 'cone', 'fence', 'radio', 'checkout', 'gurney', 'toolCart', 'records', 'settee', 'freightPallet']
  for (const [i, kind] of props.entries()) register(kit.prop(kind, 1), kind, i * 4, 37)
  for (const variant of [0, 2, 3, 4, 5]) register(kit.prop('car', variant), 'car-' + variant, variant * 4, 45)

  for (const variant of [0, 2]) register(kit.prop('van', variant), 'van-' + variant, 28 + variant * 4, 45)
  for (const [i, kind] of ['relay',...facilityIds].entries()) {
    register(makeFacility(kit.atlas,kind), 'post-' + kind, i*4, 53)
  }
  for (const [i, site] of landmarks.entries()) register(kit.site(site), 'site-'+site, i*18, 69)
  const source = inspect(catalog)
  const binary = await new GLTFExporter().parseAsync(catalog, { binary: true, onlyVisible: false })
  const copy = await new GLTFLoader().parseAsync(binary, '')
  const roundTrip = inspect(copy.scene)
  if (JSON.stringify(roundTrip) !== JSON.stringify(source)) throw new Error('Geometry or images changed on export')
  for (const model of catalog.children) {
    const imported = copy.scene.getObjectByName(model.name)
    if (!imported || dimensions(imported).distanceTo(dimensions(model)) > .001) {
      throw new Error('Geometry mismatch on ' + model.name)
    }
  }
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.readAsDataURL(new Blob([binary], { type: 'model/gltf-binary' }))
  })
  kit.dispose()
  return { entranceRays, catalog: catalog.children.map(node => node.name), ...roundTrip, data }
}
