import assert from 'node:assert/strict'
import test from 'node:test'
import { distanceToHall, ring } from '../src/site.ts'
import { move } from '../src/walk.ts'

const BOX = [[11.97, -6.74], [12.28, -7.63], [12.86, -6.44], [13.17, -7.33]]     // corners, printed by build_hall.py

test('keeps an inward and outward circuit inside the walkable band', () => {
  let area = 0
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i], [nx, nz] = ring[(i + 1) % ring.length]
    area += x * nz - nx * z
  }
  const orientation = Math.sign(area)
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length]
    const ex = bx - ax, ez = bz - az
    let ox = orientation * ez / Math.hypot(ex, ez)
    let oz = -orientation * ex / Math.hypot(ex, ez)
    const mx = (ax + bx) / 2, mz = (az + bz) / 2
    if (distanceToHall(mx + ox, mz + oz) < 0) { ox = -ox; oz = -oz }
    for (const t of [0.2, 0.5, 0.8]) {
      const x = ax + ex * t + ox * 2, z = az + ez * t + oz * 2
      if (distanceToHall(x, z) < 0) continue
      const [ix, iz] = move(x, z, -ox * 30, -oz * 30)
      const [rx, rz] = move(x, z, ox * 30, oz * 30)
      assert.ok(distanceToHall(ix, iz) >= 1.1 - 0.01)
      assert.ok(distanceToHall(ix, iz) <= 15 + 0.01)
      assert.ok(distanceToHall(rx, rz) <= 15 + 0.01)
      assert.ok(distanceToHall(rx, rz) >= 1.1 - 0.01)
    }
  }
})

test('walks a full 7 m offset circuit and returns to the starting point', () => {
  // Find one point on each radial from an interior reference.
  let x=0,z=0, startX=0
  for(let i=0;i<=720;i++){
    const angle=i*Math.PI/360, c=Math.cos(angle),s=Math.sin(angle)
    let lo=0,hi=40
    for(let j=0;j<18;j++){
      const r=(lo+hi)/2
      if(distanceToHall(c*r,s*r)<7)lo=r
      else hi=r
    }
    if(!i)x=startX=hi
    ;[x,z]=move(x,z,c*hi-x,s*hi-z)
    assert.ok(Math.abs(distanceToHall(x,z)-7)<.001)
  }
  assert.ok(Math.hypot(startX-x,z)<.001)
})

test('the telephone box is inside the collision outline', () => {
  for (const [x, z] of BOX) assert.ok(distanceToHall(x, z) < 0)
})

test('walking at the drinking fountain stops short of it from any side', () => {
  // wall normal and viewer's right in map metres; u across from the niche's middle, o out from the wall
  const at = (u: number, o: number) => [-5.56 - .944 * u + .331 * (o - .1), -12.624 - .331 * u - .944 * (o - .1)]
  for (let u = -2; u <= 2; u += .25) for (const aim of [-.45, 0, .5]) {
    const [sx, sz] = at(u, 4), [tx, tz] = at(aim, .2)
    let x = sx, z = sz
    for (let i = 0; i < 80; i++) {
      ;[x, z] = move(x, z, (tx - sx) / 40, (tz - sz) / 40)
      const du = (x + 5.56) * -.944 + (z + 12.624) * -.331, o = (x + 5.56) * .331 + (z + 12.624) * -.944 + .1
      const gap = Math.hypot(Math.max(0, -.51 - du, du - .56), Math.max(0, o - 1.11))
      assert.ok(gap > .15, `inside the fountain at u ${du.toFixed(2)} o ${o.toFixed(2)}`)
    }
  }
})
