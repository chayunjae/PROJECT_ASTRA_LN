// The street grid is projected at 45 degrees. The labels below use screen compass directions.
export const entrances=[
  {x:1,z:0,label:'남동'}, {x:0,z:1,label:'남서'}, {x:-1,z:0,label:'북서'}, {x:0,z:-1,label:'북동'},
]

const fronts=[
  [[2],[0,2],[1,2,3]],
  [[0,1],[1,3],[0,2,3],[0,1,3]],
  [[3,2],[2,0],[2,3,1],[1,3,0]],
  [[0,2],[2,1],[0,1,3],[1,2,3],[0,1,2,3]],
  [[3,1],[2,0,3],[1,3,0],[3,0,1,2],[0,1,2,3]],
]

export function approaches(stage:number,wave:number) {
  const paths=fronts[stage]
  return paths[Math.min(paths.length-1, Math.max(0,wave-1))]
}
