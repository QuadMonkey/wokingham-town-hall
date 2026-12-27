const ELEVATION_BASE_M = 70;
const GRID_COLUMNS = 67;
const GRID_ROWS = 64;
const FIRST_EASTING_M = 481175.5;
const FIRST_NORTHING_M = 168590.5;
const GRID_CM_BASE64 =
  'jo+Ojo6Ojo2Nh4B8fX16fH2AhIOJiYqMjI2IiIiIiIiIiIiIiIiIiIiIh4iIiIiIiIeGhYaHiYyMiYmJiYiHiIiJioyMjIyMjIuL' +
  'i4mEgH5/fnx7foKChYeJi4qNjImIiIiIh4eHh4eHh4eHh4iIh4eHhoaFhYWHiYqNjImIiIiIh4eHiImKioqKiYmJiYmIhIGBf35/' +
  'fnyBgoSFh4qKjY2LioeHh4eHh4eHh4eHh4eHhoaGhYSEhIWHiIiKjIyJh4eHh4aGh4aIiIiIh4eHh4eGhoN/f4F+fH+CgX+DhYWI' +
  'iIaMioyMiIeHh4eGh4eGhoaFhYWFhIOEhIWHiIiGiYuKiYaGhoaFhYaGhoaFhYWFhYWEhISDfnx/fHx/gYOAhIeGhYGFi4mMjYuL' +
  'hoaGhoWFhYWEhISDgoODhIaHh4eIhoiKiImFhYWFhYSFhYWDg4ODg4KCgoKCgX57fHt8fn+ChISEhYqKh4uJjI6LjIyLhYSEhIOD' +
  'g4OCgoODhIWGh4aIh4WHiYeIhYSEhISDhIWEgYGBgYCAgICAf399eXp7en19gYKEhYWIi4qKioqMi4uNjY2Hg4KCgoGBgoKDhIWF' +
  'hoaHh4WEh4eFhoWDg4ODgoOEg39/fn5+fn5+fX19fHh3e3h7fn+BgoaIiImIh4iJi4uMjIyMjIqEgYCBgYKDhISFhYWFiIaDhIaG' +
  'g4SFgoKCgoKCg4N8fHx8fHx7e3t7e3p3dXh3ent+gIGFh4eJhYqKioqIioyLi4uJiYeIgYKCg4SEhYWFhoeFgIOFhIGChIGBgYGB' +
  'gYKDenp6enp5eXl5eXh4dnV3dnl6fX9/g4WGiYaJiouMiYmKiYmIiImIi4mGhoOEhISEhYeGhICChIKAgIKBgICAgICBgnd4d3d3' +
  'd3d3d3Z2dnZ0dXN3eXp+foGEhYiHiYmJioqJioeIiIaJiYqJiIiIh4iDhIaHhYN/gYKBfn6AgX9/f39/gIF0dHV1dXV1dHR0dHRz' +
  'c3Rydnl5fX6Ag4OIh4qLioiHiYqIhoaFh4aIioqJiomKiYeHhoSBfoGBf3x8foB+fn5+fn+AcnFxcnJzcnJycnJxcm9zcnZ3d3t9' +
  'f4GBhIaHioyMi4aIh4qIhoWGh4iHiIqJiYmJioaGf36AgH17enx+fX19fX1+f3Bwb25vb29wcHBvbm9ucHJ0d3V6en2BgISGhomJ' +
  'i4uJiISGiYiGhoWHhYiJhoiJiIqIiIeGg4B8eXl6e318fHx8fX5vbm1tbGxsbG1tbWxtbG9xc3Z1eXt8f3+EhYSHiYiKioyKhYiF' +
  'hoeFhoSGiIaHioiIhYiJhoWEg4J9eXl7e3t7e3x9amxsa2pqaWlpampramxucXF1dHh7fH6AgIWEhYiHiYqLi4qJhIODiIiFhIeE' +
  'h4qIiIiIioiHiIWGg4KDgYB+fHp7fGZnaGpoaGdnZmZqaGxqbHFxcnN3e3t9gICCgoWIh4iIioyKiomGhIGDhoaIhYaIh4mKiYuJ' +
  'iouHiIeFiIeFhIODgHpiYmRlZmZlZWRkZ2Zna2pvcHF0dnh5fH9/goSIjYmJiImKiYmKiImFhIWDh4eIiYaHi4qNi4uMiYyKioqJ' +
  'iIiGh4aEYWFhYWJjZGNiYmZkaGpqbnBxc3R3eXyBfoiNkJKUkouJi4mJi4iJiIiHhYSDhomFh4eGiYyOjo2PjY2PjY2NiouKiV5f' +
  'X19gYGBhYWFlZGZpZ2xtb3Fzd3l8gImOkJKUk5ORkZCNjIuKi4qJioiJiIaFg4WKio6Njo6NkJGPkpCQkY+Pj41cXV1eXl5eXl9f' +
  'Y2JkaGZrbG9xcnR3fIOMjo+Pjo2PkpaclJGQjoyLiYuKiYqHiYiIi4uLj4+QjpGQjpGTkJOSlJSSWltbXFxcXV1fXWBhYmZlaWtt' +
  'bnFyd4KKioqJiIiMj5OXm56bl5WRj46Ni4qKiIeGh4yKi4uNkI+RkpKUk5KSkZCUlFdZWVlaWltbXFpeYGBlZWdpam1wc3aAhIOC' +
  'gYWJjJCTlpiampqbmJSUk5CNi4iGg4SHio2RkI6Mi4+NkJOSlJSSlpVVVVZXWFhZWVpYXF1dYmJmaWltb3F0fX18foKGiIuNkJKV' +
  'lpWWlpOVmJmWk4+MiIOBhYeIjo+QkpORkZCQjpGSkpaXU1NTVFZWVldXV1tcXGBiZWhoa25ucXZ3e36AgoWHioyPkZGRkpCQk5aY' +
  'mJOQjImEg4KChoqMjZCSkZKTlJOUlJKXmlFRUVFSVFRVVVZZW11eYWNmZ2psbnBzdXd6fH+BhIaJi42NjY2LjpCTlZWSjoqIh4KA' +
  'g4SIiouOj4+TkpSTlZeUmZlQUFBQUFBTU1RWV1haXWBhY2Rna2ptb3J0dnl7foCDhYiJiYqHiYuOkJGRkYyJhoSDfYCAhYiHi46O' +
  'kpCTkpSWk5iYTk5OTk5OUVJSU1VXWVteYGJiZmhnaWxucHN1eHp9f4KEhYWFhIaJi4yNjo2Lh4OCgH5/foOFhImMi5GQkpSUlZSX' +
  'l0xMTEtLS1BPUFNUVVhYW15eYWRnZmZoa21vcnR3eXx+gYCBf4GEhoeIiYqJiYWBgH59fX2AhIKIi4qPjpKTk5SUl5VKSklJSUtO' +
  'TU1RUVRXV1lcXV9hZGVlZWdqbG5xc3Z4e318fHx/gYKDhIWGhYWEgH18enx9f4KEh4qIjY6Rk5OSlZeVR0dHRkZKSkpLT09RVFVa' +
  'WltdYGNjY2NjZmhrbXBydXd4eXd6fH1+f4CBgoKBgX57eXd6fH+CgIWIh4yNjpKTk5WVlERERERESEhKSk1NT1FTV1lYXGBiYmJi' +
  'YmJlZ2psb3F0dHR1d3l6ent8fX5+fX19eHZ0eH5+gYGFiIqLjI2RkpKUlZRCQkFBQ0ZHSEdKTE1RU1VXVlpfYWFgYGBgYWRmaWtu' +
  'cHBwcnR1dnd3eHl6enp5eXd3dHh+gYGChoiGi46NkJGRk5SUPz8/P0BDRUdESUpLT05UVVRZXV5fX19fX19gY2VoamxrbW9wcXJz' +
  'dHV2dnZ2dXV1c3N3fYCBg4aIiIqNjZCRj5GQkj0+Pj9BQUFFREdKSUxNUlJSV1lbXl5eXl5dXV9iZGdoaGprbG1ub3BxcnNycnFx' +
  'cXJ1eH9/gYOGiImKjo6NjoyPkJE8PT08Pj5AQkNGR0dKTE9RUlRWV1lcXFxcXFxcXmFjY2VmZ2hpamtsbW5vbm5ub3Bzd3p+gICF' +
  'hYeKiYuIi42Kjo+POzw8Oj49P0FCQ0dHR0tPT1JTUlRWWVtbW1tbW1tdX2BhYmNkZWZnaGlqa2tqa25vcnh7foGAh4eHiYaHh4qN' +
  'iIqOjzs7OTg9PT1AQkJERkdLTU1NT1FQUlRZWVlZWVlZWltcXV5fYGFiY2RlZmdnZ2ptb3R4fIGEgYWFg4WDh4aIiIiLj4w3Njg4' +
  'Ojs+P0JBQkRGSUtLSkpMTlBQVFhYWFhYWFhZWVpaW1xdXl9gYWJjY2lqb3N1en6ChH+CgX+DgYOEhoiJi4qHNTQ2ODg5O0BCQUJD' +
  'RUhKS0xMTExMTk9UVlZWVlZYWFlbW1xdXV5eX19gYWZtbXF2d3t+fn55fX99fX6DhoOEhYaGgjQ0Nzg3ODo9QT9CQ0RISUpLTExM' +
  'TExOUVRVVVVXV1dXWVtdXl5fX2BhY2hsb3F2eXh6eXh5dnx+en5/gIF/goODgX4zMzY3Nzc6O0A+QUNER0dJSkpKSkpNU1ZVVFRU' +
  'V1dXV1dZXF1fYGBhZWdpbXF0dXZwdHZ4dXF3e3h7fXt+fX1/foCBMjIyMzU3OTk9Pj5CQ0ZISElIR0dNUlZWVlRTVFdXV1dXV1lc' +
  'Xl9hZGZpa25ycnFycHJ0cnN1dnl5enx4e3l4fX+BhDAyMDMzNjg4PD09QkJFSEdHRUZKTlFTVFNSUlFVV1dXV1ZXWVxeYWZpam5x' +
  'b21tbmxucXFyc3R1c3V4dXh6en+EhIYxMC4yMzU3Nzs9PUFAQ0ZFR0dGSUxOUVFQUE9QTlNVWFhXVldcYmRobGprZ2pramprbW9w' +
  'cXRxc3Jzdnh6fH+Bg4WGLi8xMjM0NjU6Ozs/P0JFRUZHR0hJSk9OTk1OT0xMUVRWWVldYGRmaGlkZWVkZ2pqamxvb29xcG9ycnZ4' +
  'f4OCgoWHhystMTIyNDU2OTo7PkBARERFRkZHRUhMTEtLTk1KSEtQU1dbXmFkY2JlYmJiYWZoamxqbnBucHFyc3R6foGEg4SGiIgr' +
  'LCwxMjMzNjc6OjxAQkREREdGSEdHSUlJTE1MSEtPUlVZXF9eX15fYVxeY2RnaWlsa21vb3FydHV4e3+ChYSGiImIKissLzExNDY2' +
  'OTk7P0BCQkJERUlJSUpJSktMSkxOUVVZXFpcWltdXV1cYGRkZ2hpbG1tb250dnd3eX2AhIeFh4mKiSgqLC0wMTI3Njc4Oj89QEFC' +
  'Q0dISEdLSk1OS01NT1NWWFhWVldZWlpdXWBlZGhqaWxscHF2d3h5eXt+gYWIh4mLioolKCwrLzAxNTQ3OTk7PT9BQENER0lHSkpL' +
  'TkpOT1BVV1NUU1VUVlhbXWBhZWZpampxc3N3eHl6e3x8f4OGiYiKjIuKJikrKy4wMTQxNjg3PDw/QD1BQ0RISkpKSk5OT1JSVFFQ' +
  'UE9PUlVaXV9hY2hnaWx2e3p6enp7fH1+foCEh4qJjIyMiyUmKistMC80MTY4Nzo7PT49QUNDRkRJSkpNTU9QUFBOS0xMUFRYXWBh' +
  'ZGVqamt6fX5+fX19fX5/gICChYiLi42NjIwkJSkqLC4tMTI0Nzg5Ojs9Pj9CQkZFSUhIS0xNTkxOT0ZMUVRYW19kZmdpa2xzeHx/' +
  'gIGAgH+AgYKDg4aKjIyOjo2NJSQoKSwtLDExMTU5OTo6PDs/QUFDRUhHSUpLSEpJS0tLT1JYW19kaWpsbHRtb3N3fIGChIOCgoOE' +
  'hYWIi42Oj46OjSUjJygqLCovMTE0NTk7OTo6PUJCQkVFRUNESEZHRklJTFJWW19kaW1ucHdybnBxcnd8gISGhoWFhoeIiYyOkJCP' +
  'jo4jIycoKSsqLzEwMzU3OTc4Ojw/QUJCQUE/Q0VDREVITE5UWF1iZWxwc3R3cG9wcnN1dXuAhYiJiIiIioqNj5GQkI+PIyMmKCgq' +
  'KywxLzM2NTk4OTo6Oz5APzs9Pjw+P0JFSUxNVFpgZmxwc3F0dm9vcXJ0dXd4eH+EiYuLi4uMj5CSkZCQjyEjJScoKS0tMC4yNTM4' +
  'ODo5ODw8OTw9Ozw7Oj1AREdITFRbYmhub3FvdHRvcHJzdXZ3eXt8e4KJjY6OjpCSkpKRkJAiJCUmJygtLC0tLzU0Njc2OTw5ODc6' +
  'ODY4Ojs8PEJFSEtRW2RobGxvb3Rzb3FydHV3eHp7fX6AfoaNkJCRk5OSkpGRIiIjJiYmLCotLS4zNDc3NTg3NTUzNTE1NzY5OTo+' +
  'Q0dKTltjZWhrbW90cXBxc3R2d3l6fH1/gIKDgomRk5SUk5OSkSIjIyQlKCoqKy8vMjQ0NjQ2MTAzMTMzNDY1NjY4PUJER09XX2Nl' +
  'aWtwdG9wcnR1d3h6e31+gIGDhIaGhYyUlJOTkpIgIiIjJSYqKSovLjAyNDUyMjEwMTI0MjI1MzQ4Oj5DRUdLU1tgY2hpcHRwcXN0' +
  'dnd5enx9f4CCg4WGiImJjpGRkJCQICEjJCUmKSksLy0wMjQyLDEuLC8uMjAyMzQ3OTxDRUZISVBXXmFmaHBzcHJzdXZ4eXt8fn+B' +
  'goSFh4iKi4+Pj46OjQ=='  ;

const terrainCm = Uint8Array.from(atob(GRID_CM_BASE64), (byte) => byte.charCodeAt(0));
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function elevationAt(column: number, row: number): number {
  const x = clamp(column, 0, GRID_COLUMNS - 1);
  const z = clamp(row, 0, GRID_ROWS - 1);
  return ELEVATION_BASE_M + terrainCm[z * GRID_COLUMNS + x] / 100 - 71.4;
}

function cubic(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}

export const terrainBounds = {
  minX: FIRST_EASTING_M - 481210 - 0.5,
  maxX: FIRST_EASTING_M + GRID_COLUMNS - 1 - 481210 + 0.5,
  minZ: 168560 - FIRST_NORTHING_M - 0.5,
  maxZ: 168560 - (FIRST_NORTHING_M - GRID_ROWS + 1) + 0.5,
};

export function sampleTerrain(x: number, z: number): number {
  const gridX = x + 481210 - FIRST_EASTING_M;
  const gridZ = 168560 - z - FIRST_NORTHING_M;
  const column = Math.floor(gridX);
  const row = Math.floor(gridZ);
  const tx = gridX - column;
  const tz = gridZ - row;
  const across: number[] = [];
  for (let dz = -1; dz <= 2; dz++) {
    const values = [-1, 0, 1, 2].map((dx) => elevationAt(column + dx, row + dz));
    across.push(cubic(values[0], values[1], values[2], values[3], tx));
  }
  return cubic(across[0], across[1], across[2], across[3], tz);
}
