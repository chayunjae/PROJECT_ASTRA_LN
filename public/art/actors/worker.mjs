import { anatomy, gearNames } from './rig.mjs'
import { bake, movementLayout, mobile, equipment } from './raster.mjs'

// Preview is eight idle directions. Movement sheets include the carried item,
// the dash, and separate stride phases for each moving action.
self.onmessage = ({ data: { id, look, weapon, preview = false, movement = false, compact = false } }) => {
  try {
    const shape = anatomy('survivor', look)
    if (gearNames.includes(weapon)) shape.weapon = weapon
    const { width, height, rgba } = bake(shape, preview, movement, compact && !preview ? mobile : undefined)
    const layout = movement && !preview ? movementLayout(shape.weapon) : undefined
    if (layout) layout.pixelsPerMeter = (compact ? mobile : equipment).pixelsPerMeter
    self.postMessage({ id, width, height, rgba, layout }, [rgba.buffer])
  } catch (error) {
    self.postMessage({ id, error: String(error) })
  }
}
