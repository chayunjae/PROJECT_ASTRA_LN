import { Mesh, type BufferGeometry, type Object3D } from 'three'
import type { BuildingKind, PropKind, Landmark } from '../../data/districts.ts'
import { makeBuilding } from './architecture.ts'
import { makeSite } from './landmarks.ts'
import { makeProp } from './props.ts'
import { makeGround } from './street.ts'
import { SurfaceAtlas } from './surfaces.ts'

export type { BuildingKind, PropKind }

export interface CityKit {
  readonly atlas: SurfaceAtlas
  ground(district: number, variant: number): Object3D
  building(kind: BuildingKind, variant: number, district?: number): {
    root: Object3D
    fade: Object3D[]
    outsideOccluders: Object3D[]
  }
  site(kind: Landmark): Object3D
  prop(kind: PropKind, variant: number): Object3D
  dispose(): void
}

// Templates own shared geometry, maps and materials. Streaming a block only clones scene nodes.
// Shell visibility is local to a building. Clone its material before applying a per-block opacity.
export async function loadCityKit(): Promise<CityKit> {
  const atlas = new SurfaceAtlas()
  const templates = new Map<string, Object3D>()

  function instance(key: string, build: () => Object3D) {
    let source = templates.get(key)
    if (!source) {
      source = build()
      templates.set(key, source)
    }
    return source.clone()
  }

  return {
    atlas,
    ground(district, variant) {
      const turn = variant % 4
      return instance('street-' + district + '-' + turn, () => makeGround(atlas, district, turn))
    },
    building(kind, variant, district = 0) {
      const detail = variant % 4
      const root = instance(kind + '-' + detail + '-' + district, () => makeBuilding(atlas, kind, detail, district))
      return { root, fade: [root.getObjectByName('shell')!], outsideOccluders: [root.getObjectByName('interior')!] }
    },
    site(kind) {
      return instance(kind, () => makeSite(atlas,kind))
    },
    prop(kind, variant) {
      const detail = variant % (kind === 'car' ? 6 : 3)
      return instance(kind + '-' + detail, () => makeProp(atlas, kind, detail))
    },
    dispose() {
      const geometries = new Set<BufferGeometry>()
      for (const source of templates.values()) {
        source.traverse(node => {
          if (node instanceof Mesh) geometries.add(node.geometry)
        })
      }
      for (const geometry of geometries) geometry.dispose()
      templates.clear()
      atlas.dispose()
    },
  }
}
