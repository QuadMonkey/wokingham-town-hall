// Ground-floor walls in local metres east and south, clockwise from the north-west corner.
// Traced from the site plan used by Working/build_hall.py; the north front is pushed out to clear its buttresses.
export const ring: [number,number][] = [
  [-9.792,-11.499],
  [-7.014,-13.028],
  // round the drinking fountain: the walker keeps 1.1 m off this line, so stops about 0.3 m short of the trough
  [-5.652,-12.889],
  [-5.133,-12.707],
  [-3.770,-11.890],
  [-3.453,-12.822],
  [-2.334,-12.431],
  [10.902,-7.808],
  // round the telephone box
  [12.930,-7.820],
  [13.970,-7.470],
  [14.202,-5.589],
  [15.600,-2.606],
  [12.468,4.553],
  [-1.179,13.688],
  [-1.943,13.315],
  [-3.173,14.284],
  [-4.311,15.123],
  [-5.671,15.626],
  [-7.182,15.943],
  [-8.039,16.018],
  [-9.736,15.831],
  [-10.276,15.720],
  [-11.208,15.160],
  [-13.520,13.744],
  [-14.452,13.184],
  [-15.608,11.581],
  [-16.018,10.742],
  [-16.242,10.276],
  [-16.596,8.654],
  [-16.708,7.796],
  [-17.286,7.442],
  [-16.000,4.049],
  [-15.533,2.875],
  [-15.123,2.912],
]

export function distanceToHall(x:number,z:number) {
  let inside=false, d2=Infinity
  for(let i=0;i<ring.length;i++) {
    const [a,b]=ring[i], [c,d]=ring[(i+1)%ring.length]
    const dx=c-a, dz=d-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    d2=Math.min(d2,(x-a-t*dx)**2+(z-b-t*dz)**2)
    if((b>z)!==(d>z) && x<a+dx*(z-b)/dz) inside=!inside
  }
  return inside ? -Math.sqrt(d2) : Math.sqrt(d2)
}
