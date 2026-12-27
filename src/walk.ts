import { distanceToHall } from './site.ts'

const inner = 1.1
const outer = 15
const step = 0.1

export function move(x: number, z: number, dx: number, dz: number): [number, number] {
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / step))
  const sx = dx / count, sz = dz / count
  for (let i = 0; i < count; i++) {
    let px = x + sx, pz = z + sz
    for (let j = 0; j < 4; j++) {
      const d = distanceToHall(px, pz)
      if (d >= inner && d <= outer) break
      const e = 0.001
      const gx = (distanceToHall(px + e, pz) - distanceToHall(px - e, pz)) / (2 * e)
      const gz = (distanceToHall(px, pz + e) - distanceToHall(px, pz - e)) / (2 * e)
      const norm = gx * gx + gz * gz
      if (norm < 1e-8) break
      const error = d < inner ? inner - d : outer - d
      px += error * gx / norm
      pz += error * gz / norm
    }
    x = px
    z = pz
  }
  return [x, z]
}
