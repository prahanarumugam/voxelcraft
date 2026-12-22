import * as THREE from 'three';
import { getBlockDef } from './blocks';
import { TextureAtlas } from './textures';
import { BlockId, CHUNK_SIZE, WORLD_HEIGHT } from './types';
import { Chunk, VoxelWorld } from './world';

interface MeshBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createBuffers(): MeshBuffers {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function buildGeometry(buf: MeshBuffers): THREE.BufferGeometry | null {
  if (buf.positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
  geo.setIndex(buf.indices);
  geo.computeBoundingSphere();
  return geo;
}

export interface ChunkMeshSet {
  opaque: THREE.BufferGeometry | null;
  cutout: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
  translucent: THREE.BufferGeometry | null;
}

interface FaceDef {
  dir: [number, number, number];
  corners: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
  shade: number;
  side: 'top' | 'bottom' | 'side';
  // AO tangent axes
  uAxis: [number, number, number];
  vAxis: [number, number, number];
}

// CCW winding outward faces
const FACES: FaceDef[] = [
  { // +Y (top)
    dir: [0, 1, 0],
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    shade: 1.0, side: 'top', uAxis: [1, 0, 0], vAxis: [0, 0, 1],
  },
  { // -Y (bottom)
    dir: [0, -1, 0],
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    shade: 0.56, side: 'bottom', uAxis: [1, 0, 0], vAxis: [0, 0, 1],
  },
  { // +X (east)
    dir: [1, 0, 0],
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    shade: 0.82, side: 'side', uAxis: [0, 0, 1], vAxis: [0, 1, 0],
  },
  { // -X (west)
    dir: [-1, 0, 0],
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    shade: 0.78, side: 'side', uAxis: [0, 0, 1], vAxis: [0, 1, 0],
  },
  { // +Z (south)
    dir: [0, 0, 1],
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    shade: 0.88, side: 'side', uAxis: [1, 0, 0], vAxis: [0, 1, 0],
  },
  { // -Z (north)
    dir: [0, 0, -1],
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    shade: 0.76, side: 'side', uAxis: [1, 0, 0], vAxis: [0, 1, 0],
  },
];

// Ambient occlusion curve for 0, 1, 2, 3 occluders
const AO_CURVE = [1.0, 0.78, 0.58, 0.42];

function vertexAO(side1: boolean, side2: boolean, corner: boolean): number {
  if (side1 && side2) return AO_CURVE[3];
  return AO_CURVE[(side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0)];
}

export function buildChunkMeshes(
  world: VoxelWorld,
  chunk: Chunk,
  atlas: TextureAtlas,
  enableAO = true
): ChunkMeshSet {
  const opaque = createBuffers();
  const cutout = createBuffers();
  const water = createBuffers();
  const translucent = createBuffers();

  const baseX = chunk.cx * CHUNK_SIZE;
  const baseZ = chunk.cz * CHUNK_SIZE;

  const isOccluder = (wx: number, wy: number, wz: number): boolean => {
    const id = world.getBlock(wx, wy, wz);
    if (id === BlockId.Air) return false;
    return getBlockDef(id).opaque;
  };

  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const id = chunk.get(lx, y, lz);
        if (id === BlockId.Air) continue;
        const wx = baseX + lx;
        const def = getBlockDef(id);

        // Cross-shaped flora (tall grass, flowers)
        if (def.isCross) {
          const uv = atlas.getUV(def.textures.side);
          const vBase = cutout.positions.length / 3;
          const quads = [
            [[lx + 0.12, y, lz + 0.12], [lx + 0.88, y, lz + 0.88], [lx + 0.88, y + 0.85, lz + 0.88], [lx + 0.12, y + 0.85, lz + 0.12]],
            [[lx + 0.88, y, lz + 0.12], [lx + 0.12, y, lz + 0.88], [lx + 0.12, y + 0.85, lz + 0.88], [lx + 0.88, y + 0.85, lz + 0.12]],
          ];
          let vi = vBase;
          for (const q of quads) {
            cutout.positions.push(
              q[0][0], q[0][1], q[0][2],
              q[1][0], q[1][1], q[1][2],
              q[2][0], q[2][1], q[2][2],
              q[3][0], q[3][1], q[3][2]
            );
            cutout.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
            cutout.uvs.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1);
            cutout.colors.push(0.86, 0.86, 0.86, 0.86, 0.86, 0.86, 1, 1, 1, 1, 1, 1);
            cutout.indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
            vi += 4;
          }
          continue;
        }

        // Torch mini-block
        if (def.isTorch) {
          const uv = atlas.getUV(def.textures.side);
          const x0 = lx + 0.42;
          const x1 = lx + 0.58;
          const z0 = lz + 0.42;
          const z1 = lz + 0.58;
          const y0 = y;
          const y1 = y + 0.65;
          const tQuads = [
            { p: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], n: [0, 0, 1] },
            { p: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], n: [0, 0, -1] },
            { p: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], n: [1, 0, 0] },
            { p: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], n: [-1, 0, 0] },
            { p: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], n: [0, 1, 0] },
          ];
          for (const q of tQuads) {
            const vi = cutout.positions.length / 3;
            for (const c of q.p) {
              cutout.positions.push(c[0], c[1], c[2]);
              cutout.normals.push(q.n[0], q.n[1], q.n[2]);
              cutout.colors.push(1.0, 0.92, 0.72);
            }
            cutout.uvs.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1);
            cutout.indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
          }
          continue;
        }

        const buf =
          def.renderLayer === 'water'
            ? water
            : def.renderLayer === 'translucent'
            ? translucent
            : def.renderLayer === 'cutout'
            ? cutout
            : opaque;

        for (let fi = 0; fi < 6; fi++) {
          const face = FACES[fi];
          const nx = wx + face.dir[0];
          const ny = y + face.dir[1];
          const nz = wz + face.dir[2];

          const neighborId = world.getBlock(nx, ny, nz);
          const neighborDef = getBlockDef(neighborId);

          // Hidden face culling
          if (def.renderLayer === 'opaque') {
            if (neighborDef.opaque) continue;
          } else if (def.renderLayer === 'water') {
            const isSubmergedFlora =
              neighborId === BlockId.Kelp ||
              neighborId === BlockId.CoralPink ||
              neighborId === BlockId.CoralBlue;
            if (neighborId === BlockId.Water || neighborDef.opaque || isSubmergedFlora) continue;
          } else if (def.renderLayer === 'translucent') {
            if (neighborId === id || neighborDef.opaque) continue;
          } else if (def.renderLayer === 'cutout') {
            if (neighborId === id && id !== BlockId.Leaves) continue;
            if (neighborDef.opaque) continue;
          }

          const texName = face.side === 'top' ? def.textures.top : face.side === 'bottom' ? def.textures.bottom : def.textures.side;
          const uv = atlas.getUV(texName);
          const vi = buf.positions.length / 3;

          const waterDrop = def.renderLayer === 'water' && world.getBlock(wx, y + 1, wz) !== BlockId.Water ? 0.14 : 0;

          const aos: number[] = [1, 1, 1, 1];
          for (let ci = 0; ci < 4; ci++) {
            const c = face.corners[ci];
            const py = y + c[1] - (c[1] === 1 ? waterDrop : 0);
            buf.positions.push(lx + c[0], py, lz + c[2]);
            buf.normals.push(face.dir[0], face.dir[1], face.dir[2]);

            let ao = 1.0;
            if (enableAO && def.renderLayer === 'opaque') {
              const su = c[0] * face.uAxis[0] + c[1] * face.uAxis[1] + c[2] * face.uAxis[2] === 1 ? 1 : -1;
              const sv = c[0] * face.vAxis[0] + c[1] * face.vAxis[1] + c[2] * face.vAxis[2] === 1 ? 1 : -1;
              const s1 = isOccluder(nx + face.uAxis[0] * su, ny + face.uAxis[1] * su, nz + face.uAxis[2] * su);
              const s2 = isOccluder(nx + face.vAxis[0] * sv, ny + face.vAxis[1] * sv, nz + face.vAxis[2] * sv);
              const cr = isOccluder(
                nx + face.uAxis[0] * su + face.vAxis[0] * sv,
                ny + face.uAxis[1] * su + face.vAxis[1] * sv,
                nz + face.uAxis[2] * su + face.vAxis[2] * sv
              );
              ao = vertexAO(s1, s2, cr);
            }
            aos[ci] = ao;

            const light = face.shade * ao;
            buf.colors.push(light, light, light);
          }

          buf.uvs.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1);

          // Flip quad diagonal to avoid AO interpolation artifacts
          if (aos[0] + aos[2] > aos[1] + aos[3]) {
            buf.indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
          } else {
            buf.indices.push(vi + 1, vi + 2, vi + 3, vi + 1, vi + 3, vi);
          }
        }
      }
    }
  }

  return {
    opaque: buildGeometry(opaque),
    cutout: buildGeometry(cutout),
    water: buildGeometry(water),
    translucent: buildGeometry(translucent),
  };
}
