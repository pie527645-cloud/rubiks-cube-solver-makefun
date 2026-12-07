import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
const MOVE_NAMES = [
  'U', 'U2', "U'",
  'R', 'R2', "R'",
  'F', 'F2', "F'",
  'D', 'D2', "D'",
  'L', 'L2', "L'",
  'B', 'B2', "B'",
];

// Phase 2 allowed moves in full move index 0..17: U, U2, U', R2, F2, D, D2, D', L2, B2
const P2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const P2_FACE = [0, 0, 0, 1, 2, 3, 3, 3, 4, 5];

// Basic face turn definitions matching URFDLB cubie layout
const BASIC_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const BASIC_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const BASIC_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const BASIC_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

const cornerFacelet = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const edgeFacelet = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

interface Cubie {
  cp: Int8Array;
  co: Int8Array;
  ep: Int8Array;
  eo: Int8Array;
}

function makeSolved(): Cubie {
  const cp = new Int8Array(8);
  const co = new Int8Array(8);
  const ep = new Int8Array(12);
  const eo = new Int8Array(12);
  for (let i = 0; i < 8; i++) cp[i] = i;
  for (let i = 0; i < 12; i++) ep[i] = i;
  return { cp, co, ep, eo };
}

function mulCubie(a: Cubie, b: Cubie): Cubie {
  const cp = new Int8Array(8);
  const co = new Int8Array(8);
  const ep = new Int8Array(12);
  const eo = new Int8Array(12);
  for (let i = 0; i < 8; i++) {
    const f = b.cp[i];
    cp[i] = a.cp[f];
    co[i] = (a.co[f] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const f = b.ep[i];
    ep[i] = a.ep[f];
    eo[i] = a.eo[f] ^ b.eo[i];
  }
  return { cp, co, ep, eo };
}

function invCubie(c: Cubie): Cubie {
  const cp = new Int8Array(8);
  const co = new Int8Array(8);
  const ep = new Int8Array(12);
  const eo = new Int8Array(12);
  for (let i = 0; i < 8; i++) {
    const p = c.cp[i];
    cp[p] = i;
    co[p] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const p = c.ep[i];
    ep[p] = i;
    eo[p] = c.eo[i];
  }
  return { cp, co, ep, eo };
}

function parseFacelets(s: string): Cubie {
  const cp = new Int8Array(8);
  const co = new Int8Array(8);
  const ep = new Int8Array(12);
  const eo = new Int8Array(12);
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[cornerFacelet[i][ori]] !== 'U' && s[cornerFacelet[i][ori]] !== 'D') ori++;
    const col0 = s[cornerFacelet[i][ori]];
    const col1 = s[cornerFacelet[i][(ori + 1) % 3]];
    const col2 = s[cornerFacelet[i][(ori + 2) % 3]];
    const tag = col0 + col1 + col2;
    cp[i] = CORNER_COLORS.indexOf(tag);
    co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[edgeFacelet[i][0]];
    const b = s[edgeFacelet[i][1]];
    let idx = EDGE_COLORS.indexOf(a + b);
    let ori = 0;
    if (idx < 0) {
      idx = EDGE_COLORS.indexOf(b + a);
      ori = 1;
    }
    ep[i] = idx;
    eo[i] = ori;
  }
  return { cp, co, ep, eo };
}

function toFacelets(c: Cubie): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    const tag = CORNER_COLORS[c.cp[i]];
    for (let n = 0; n < 3; n++) out[cornerFacelet[i][(n + c.co[i]) % 3]] = tag[n];
  }
  for (let i = 0; i < 12; i++) {
    const tag = EDGE_COLORS[c.ep[i]];
    for (let n = 0; n < 2; n++) out[edgeFacelet[i][n ^ c.eo[i]]] = tag[n];
  }
  return out.join('');
}

// Build 18 move cubies
const MOVE_CUBIES: Cubie[] = [];
{
  const basics: Cubie[] = [];
  for (let f = 0; f < 6; f++) {
    basics.push({
      cp: Int8Array.from(BASIC_CP[f]),
      co: Int8Array.from(BASIC_CO[f]),
      ep: Int8Array.from(BASIC_EP[f]),
      eo: Int8Array.from(BASIC_EO[f]),
    });
  }
  for (let f = 0; f < 6; f++) {
    let cur = basics[f];
    MOVE_CUBIES.push(cur);
    cur = mulCubie(cur, basics[f]);
    MOVE_CUBIES.push(cur);
    cur = mulCubie(cur, basics[f]);
    MOVE_CUBIES.push(cur);
  }
}

// 3D coordinates of all 54 facelets to build exact 120-degree axis rotation (U->F->R->U, D->B->L->D)
function buildRotationMap(): { idxMap: Int8Array; faceCycle: Int8Array; invFaceCycle: Int8Array } {
  const pos: [number, number, number][] = new Array(54);
  const setFace = (base: number, fn: (r: number, c: number) => [number, number, number]) => {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) pos[base + r * 3 + c] = fn(r, c);
    }
  };
  setFace(0, (r, c) => [c - 1, 2, r - 1]);        // U
  setFace(9, (r, c) => [2, 1 - r, 1 - c]);        // R
  setFace(18, (r, c) => [c - 1, 1 - r, 2]);       // F
  setFace(27, (r, c) => [c - 1, -2, 1 - r]);      // D
  setFace(36, (r, c) => [-2, 1 - r, c - 1]);      // L
  setFace(45, (r, c) => [1 - c, 1 - r, -2]);      // B

  // Rotation S: (x, y, z) -> (z, x, y), mapping U(0)->F(2)->R(1)->U(0), D(3)->B(5)->L(4)->D(3)
  const key = (p: [number, number, number]) => `${p[0]},${p[1]},${p[2]}`;
  const posToIdx = new Map<string, number>();
  for (let i = 0; i < 54; i++) posToIdx.set(key(pos[i]), i);

  // idxMap[oldIdx] = newIdx under (x, y, z) -> (z, x, y)
  const idxMap = new Int8Array(54);
  for (let i = 0; i < 54; i++) {
    const [x, y, z] = pos[i];
    idxMap[i] = posToIdx.get(key([z, x, y]))!;
  }
  const faceCycle = Int8Array.from([2, 0, 1, 5, 3, 4]); // U->F, R->U, F->R, D->B, L->D, B->L
  const invFaceCycle = Int8Array.from([1, 2, 0, 4, 5, 3]);
  return { idxMap, faceCycle, invFaceCycle };
}

const ROT = buildRotationMap();

function rotateFaceletsOnce(s: string): string {
  const out = new Array<string>(54);
  for (let oi = 0; oi < 54; oi++) {
    out[ROT.idxMap[oi]] = FACES[ROT.faceCycle[FACES.indexOf(s[oi])]];
  }
  return out.join('');
}

// Factorial and permutation helpers
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];

function permToIdx(p: ArrayLike<number>, n: number): number {
  let idx = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    const pi = p[i];
    for (let j = i + 1; j < n; j++) {
      if (p[j] < pi) smaller++;
    }
    idx += smaller * FACT[n - 1 - i];
  }
  return idx;
}

function idxToPerm(idx: number, n: number, out: Int8Array | Uint8Array): void {
  const avail = new Int8Array(n);
  for (let i = 0; i < n; i++) avail[i] = i;
  let rem = idx;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const q = (rem / f) | 0;
    rem %= f;
    out[i] = avail[q];
    for (let j = q; j < n - 1 - i; j++) avail[j] = avail[j + 1];
  }
}

// Twist (0..2186) & Flip (0..2047)
function getTwist(co: Int8Array): number {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + co[i];
  return t;
}
function setTwist(t: number, co: Int8Array): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const v = t % 3;
    co[i] = v;
    sum += v;
    t = (t / 3) | 0;
  }
  co[7] = (3 - (sum % 3)) % 3;
}

function getFlip(eo: Int8Array): number {
  let f = 0;
  for (let i = 0; i < 11; i++) f = (f << 1) | eo[i];
  return f;
}
function setFlip(f: number, eo: Int8Array): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    const v = f & 1;
    eo[i] = v;
    sum ^= v;
    f >>= 1;
  }
  eo[11] = sum;
}

// Partial 4-of-12 permutation indexing (0..11879):
// combRank[0..4095] maps 4-bit masks to 0..494, with {8,9,10,11} (0xF00) assigned index 0!
const COMB_RANK = new Int16Array(4096).fill(-1);
const RANK_TO_SLOTS = new Uint8Array(495 * 4);
{
  // Put 0xF00 ({8,9,10,11}) at rank 0 first
  let r = 0;
  const addMask = (m: number) => {
    COMB_RANK[m] = r;
    let k = 0;
    for (let i = 0; i < 12; i++) {
      if ((m >> i) & 1) RANK_TO_SLOTS[r * 4 + k++] = i;
    }
    r++;
  };
  addMask(0xF00);
  for (let m = 0; m < 4096; m++) {
    if (m === 0xF00) continue;
    let cnt = 0;
    for (let i = 0; i < 12; i++) cnt += (m >> i) & 1;
    if (cnt === 4) addMask(m);
  }
}

function encodeEp4(pos0: number, pos1: number, pos2: number, pos3: number): number {
  const mask = (1 << pos0) | (1 << pos1) | (1 << pos2) | (1 << pos3);
  const c = COMB_RANK[mask];
  const arr = [pos0, pos1, pos2, pos3];
  let pr = 0;
  for (let i = 0; i < 4; i++) {
    let cnt = 0;
    for (let j = i + 1; j < 4; j++) if (arr[j] < arr[i]) cnt++;
    pr += cnt * FACT[3 - i];
  }
  return c * 24 + pr;
}

const E4_SLOTS = new Uint8Array(11880 * 4);
{
  const perm = new Int8Array(4);
  for (let idx = 0; idx < 11880; idx++) {
    const c = (idx / 24) | 0;
    const pr = idx % 24;
    idxToPerm(pr, 4, perm);
    for (let k = 0; k < 4; k++) {
      E4_SLOTS[idx * 4 + k] = RANK_TO_SLOTS[c * 4 + perm[k]];
    }
  }
}

// Compute positions of edges [start..start+3] inside ep[0..11]
function getChunkPos(ep: Int8Array, start: number): [number, number, number, number] {
  let p0 = 0, p1 = 0, p2 = 0, p3 = 0;
  for (let slot = 0; slot < 12; slot++) {
    const e = ep[slot];
    if (e === start) p0 = slot;
    else if (e === start + 1) p1 = slot;
    else if (e === start + 2) p2 = slot;
    else if (e === start + 3) p3 = slot;
  }
  return [p0, p1, p2, p3];
}

// Move and pruning tables
const twistMove = new Uint16Array(2187 * 18);
const flipMove = new Uint16Array(2048 * 18);
const sliceMove = new Uint16Array(495 * 18);
const ep4Move = new Uint16Array(11880 * 18);
const cpMove = new Uint16Array(40320 * 18);

const cpMove2 = new Uint16Array(40320 * 10);
const udepMove2 = new Uint16Array(40320 * 10);
const sp2Move2 = new Uint8Array(24 * 10);

const pruneSliceFlip = new Uint8Array(495 * 2048).fill(255);
const pruneSliceTwist = new Uint8Array(495 * 2187).fill(255);

const pruneCpSp2 = new Uint8Array(40320 * 24).fill(255);
const pruneUdepSp2 = new Uint8Array(40320 * 24).fill(255);

// Also build 4-corner-of-8 (1680) x 4-edge-of-8 (1680) Phase-2 joint pruning table!
const P8_4_COMB = new Int16Array(256).fill(-1);
const P8_4_SLOTS = new Uint8Array(70 * 4);
{
  let r = 0;
  for (let m = 0; m < 256; m++) {
    let cnt = 0;
    for (let i = 0; i < 8; i++) cnt += (m >> i) & 1;
    if (cnt === 4) {
      P8_4_COMB[m] = r;
      let k = 0;
      for (let i = 0; i < 8; i++) if ((m >> i) & 1) P8_4_SLOTS[r * 4 + k++] = i;
      r++;
    }
  }
}
const c4Move2 = new Uint16Array(1680 * 10);
const e4Move2 = new Uint16Array(1680 * 10);
const prune4c4e = new Uint8Array(1680 * 1680).fill(255);
const cpToC4 = new Uint16Array(40320);

// Exact Phase-1 (D4h 16x symmetry), Exact 8-Corner, and Depth-5 Solved Ball structures
let pruneP1Exact: Uint8Array;
let flipSliceToSymInv: Int32Array;
let twistConj: Uint16Array;

let pruneCornerExact: Uint8Array;
let cpToSymInv: Int32Array;
const ROT1_MOVE = new Uint8Array(18);
const ROT2_MOVE = new Uint8Array(18);

const BALL_SIZE = 1 << 21;
const BALL_MASK = BALL_SIZE - 1;
const ballLo = new Uint32Array(BALL_SIZE);
const ballHi = new Uint32Array(BALL_SIZE);
const ballSeq = new Uint32Array(BALL_SIZE);

const ZLO_CP = new Uint32Array(40320);
const ZHI_CP = new Uint32Array(40320);
const ZLO_TW = new Uint32Array(2187);
const ZHI_TW = new Uint32Array(2187);
const ZLO_FL = new Uint32Array(2048);
const ZHI_FL = new Uint32Array(2048);
const ZLO_EA = new Uint32Array(11880);
const ZHI_EA = new Uint32Array(11880);
const ZLO_EB = new Uint32Array(11880);
const ZHI_EB = new Uint32Array(11880);
const ZLO_EC = new Uint32Array(11880);
const ZHI_EC = new Uint32Array(11880);

let SOLVED_EA = 0;
let SOLVED_EB = 0;
let SOLVED_EC = 0;

function initExactAndOptTables(): void {
  for (let m = 0; m < 18; m++) {
    const f = (m / 3) | 0;
    const p = m % 3;
    const f1 = ROT.faceCycle[f];
    const f2 = ROT.faceCycle[f1];
    ROT1_MOVE[m] = f1 * 3 + p;
    ROT2_MOVE[m] = f2 * 3 + p;
  }

  // 1. Build 16 D4h symmetry permutations (y90, x2, LR mirror)
  const pos: [number, number, number][] = new Array(54);
  const sf = (base: number, fn: (r: number, c: number) => [number, number, number]) => {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) pos[base + r * 3 + c] = fn(r, c);
  };
  sf(0, (r, c) => [c - 1, 2, r - 1]);
  sf(9, (r, c) => [2, 1 - r, 1 - c]);
  sf(18, (r, c) => [c - 1, 1 - r, 2]);
  sf(27, (r, c) => [c - 1, -2, 1 - r]);
  sf(36, (r, c) => [-2, 1 - r, c - 1]);
  sf(45, (r, c) => [1 - c, 1 - r, -2]);
  const posKey = (p: [number, number, number]) => `${p[0]},${p[1]},${p[2]}`;
  const posToIdx = new Map<string, number>();
  for (let i = 0; i < 54; i++) posToIdx.set(posKey(pos[i]), i);

  interface Sym3D {
    perm54: Int8Array;
    cpPerm: Int8Array;
    coNeg: number;
    epPerm: Int8Array;
    epFlip: Int8Array;
  }
  const makeSym = (fn: (x: number, y: number, z: number) => [number, number, number], coNeg: number): Sym3D => {
    const perm54 = new Int8Array(54);
    for (let i = 0; i < 54; i++) perm54[i] = posToIdx.get(posKey(fn(pos[i][0], pos[i][1], pos[i][2])))!;
    const cpPerm = new Int8Array(8);
    for (let j = 0; j < 8; j++) {
      const f0 = perm54[cornerFacelet[j][0]];
      for (let i = 0; i < 8; i++) if (cornerFacelet[i][0] === f0) cpPerm[i] = j;
    }
    const epPerm = new Int8Array(12);
    const epFlip = new Int8Array(12);
    for (let j = 0; j < 12; j++) {
      const f0 = perm54[edgeFacelet[j][0]];
      const f1 = perm54[edgeFacelet[j][1]];
      for (let i = 0; i < 12; i++) {
        if (edgeFacelet[i][0] === f0 && edgeFacelet[i][1] === f1) {
          epPerm[i] = j;
          epFlip[i] = 0;
          break;
        }
        if (edgeFacelet[i][1] === f0 && edgeFacelet[i][0] === f1) {
          epPerm[i] = j;
          epFlip[i] = 1;
          break;
        }
      }
    }
    return { perm54, cpPerm, coNeg, epPerm, epFlip };
  };

  type VecFn = (x: number, y: number, z: number) => [number, number, number];
  const comp = (a: VecFn, b: VecFn): VecFn => (x, y, z) => {
    const [bx, by, bz] = b(x, y, z);
    return a(bx, by, bz);
  };
  const y90: VecFn = (x, y, z) => [z, y, -x];
  const x2: VecFn = (x, y, z) => [x, -y, -z];
  const lr: VecFn = (x, y, z) => [-x, y, z];

  const SYM16: Sym3D[] = [];
  for (let m = 0; m < 2; m++) {
    for (let u = 0; u < 2; u++) {
      for (let r = 0; r < 4; r++) {
        let f: VecFn = (x, y, z) => [x, y, z];
        for (let k = 0; k < r; k++) f = comp(y90, f);
        if (u) f = comp(x2, f);
        if (m) f = comp(lr, f);
        SYM16.push(makeSym(f, m));
      }
    }
  }
  const symInvIdx = new Int8Array(16);
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 16; j++) {
      let ok = true;
      for (let t = 0; t < 54; t++) {
        if (SYM16[i].perm54[SYM16[j].perm54[t]] !== t) {
          ok = false;
          break;
        }
      }
      if (ok) {
        symInvIdx[i] = j;
        break;
      }
    }
  }

  twistConj = new Uint16Array(2187 * 16);
  const coBuf = new Int8Array(8);
  const coOut = new Int8Array(8);
  for (let t = 0; t < 2187; t++) {
    setTwist(t, coBuf);
    for (let s = 0; s < 16; s++) {
      const sym = SYM16[s];
      for (let i = 0; i < 8; i++) {
        const o = sym.cpPerm[i];
        coOut[i] = sym.coNeg ? (3 - coBuf[o]) % 3 : coBuf[o];
      }
      twistConj[t * 16 + s] = getTwist(coOut);
    }
  }

  const twistSymMove = new Uint16Array(16 * 18 * 2187);
  for (let s = 0; s < 16; s++) {
    for (let m = 0; m < 18; m++) {
      const base = (s * 18 + m) * 2187;
      for (let tw = 0; tw < 2187; tw++) {
        twistSymMove[base + tw] = twistConj[twistMove[tw * 18 + m] * 16 + s];
      }
    }
  }

  // 2. Build Exact Phase-1 PDB (64,430 sym-classes * 2,187 twist = 140,908,410 states)
  const N_FS = 495 * 2048;
  const flipSliceToSym = new Int32Array(N_FS).fill(-1);
  const symClassToFS = new Int32Array(65000);
  const symClassSelfMask = new Uint16Array(65000);
  let numClasses = 0;
  const epIn = new Int8Array(12);
  const eoIn = new Int8Array(12);
  const epOut = new Int8Array(12);
  const eoOut = new Int8Array(12);

  for (let sl = 0; sl < 495; sl++) {
    for (let fl = 0; fl < 2048; fl++) {
      const fs = (sl << 11) | fl;
      if (flipSliceToSym[fs] !== -1) continue;
      const cls = numClasses++;
      symClassToFS[cls] = fs;
      epIn.fill(0);
      for (let k = 0; k < 4; k++) epIn[RANK_TO_SLOTS[sl * 4 + k]] = 8 + k;
      setFlip(fl, eoIn);
      let mask = 0;
      for (let s = 0; s < 16; s++) {
        const sym = SYM16[s];
        const sInv = SYM16[symInvIdx[s]];
        for (let i = 0; i < 12; i++) {
          const o = sym.epPerm[i];
          const pOld = epIn[o];
          epOut[i] = pOld >= 8 ? 8 : 0;
          eoOut[i] = eoIn[o] ^ sym.epFlip[i] ^ sInv.epFlip[pOld];
        }
        let nMask = 0;
        for (let i = 0; i < 12; i++) if (epOut[i] >= 8) nMask |= 1 << i;
        const d = (COMB_RANK[nMask] << 11) | getFlip(eoOut);
        if (d === fs) mask |= 1 << s;
        if (flipSliceToSym[d] === -1) flipSliceToSym[d] = (cls << 4) | s;
      }
      symClassSelfMask[cls] = mask;
    }
  }

  flipSliceToSymInv = new Int32Array(N_FS);
  for (let i = 0; i < N_FS; i++) {
    const e = flipSliceToSym[i];
    flipSliceToSymInv[i] = (e & ~15) | symInvIdx[e & 15];
  }

  const clsMoveFS = new Int32Array(numClasses * 18);
  for (let cls = 0; cls < numClasses; cls++) {
    const fs = symClassToFS[cls];
    const csl = fs >> 11;
    const cfl = fs & 2047;
    for (let m = 0; m < 18; m++) {
      const nfs = (sliceMove[csl * 18 + m] << 11) | flipMove[cfl * 18 + m];
      const enc = flipSliceToSym[nfs];
      clsMoveFS[cls * 18 + m] = ((enc >> 4) << 4) | symInvIdx[enc & 15];
    }
  }

  const N_P1 = numClasses * 2187;
  pruneP1Exact = new Uint8Array(N_P1).fill(255);
  pruneP1Exact[0] = 0;
  let count = 1;
  let front = new Int32Array(1);
  front[0] = 0;
  let nextBuf = new Int32Array(8100000);

  for (let d = 0; d <= 8; d++) {
    const nd = d + 1;
    let nextLen = 0;
    const storeNext = nd <= 8;
    for (let fi = 0; fi < front.length; fi++) {
      const st = front[fi];
      const cls = (st / 2187) | 0;
      const tw = st - cls * 2187;
      const clsBase = cls * 18;
      for (let m = 0; m < 18; m++) {
        const enc = clsMoveFS[clsBase + m];
        const nCls = enc >> 4;
        const sInv = enc & 15;
        const ntw = twistSymMove[(sInv * 18 + m) * 2187 + tw];
        const nIdx = nCls * 2187 + ntw;
        if (pruneP1Exact[nIdx] === 255) {
          pruneP1Exact[nIdx] = nd;
          count++;
          if (storeNext) nextBuf[nextLen++] = nIdx;
          const mask = symClassSelfMask[nCls];
          if (mask !== 1) {
            const twBase = ntw * 16;
            const cOff = nCls * 2187;
            for (let sym = 1; sym < 16; sym++) {
              if ((mask >> sym) & 1) {
                const sIdx = cOff + twistConj[twBase + sym];
                if (pruneP1Exact[sIdx] === 255) {
                  pruneP1Exact[sIdx] = nd;
                  count++;
                  if (storeNext) nextBuf[nextLen++] = sIdx;
                }
              }
            }
          }
        }
      }
    }
    if (storeNext) front = nd === 8 ? nextBuf.subarray(0, nextLen) : nextBuf.slice(0, nextLen);
  }
  nextBuf = new Int32Array(0);
  front = new Int32Array(0);

  const nBaseArr = new Int32Array(18);
  const sOffArr = new Int32Array(18);
  for (let d = 9; count < N_P1 && d <= 13; d++) {
    const nd = d + 1;
    let added = 0;
    for (let cls = 0; cls < numClasses; cls++) {
      const clsBase = cls * 18;
      for (let m = 0; m < 18; m++) {
        const enc = clsMoveFS[clsBase + m];
        nBaseArr[m] = (enc >> 4) * 2187;
        sOffArr[m] = ((enc & 15) * 18 + m) * 2187;
      }
      const baseIdx = cls * 2187;
      for (let tw = 0; tw < 2187; tw++) {
        const idx = baseIdx + tw;
        if (pruneP1Exact[idx] !== 255) continue;
        for (let m = 0; m < 18; m++) {
          const ntw = twistSymMove[sOffArr[m] + tw];
          if (pruneP1Exact[nBaseArr[m] + ntw] === d) {
            pruneP1Exact[idx] = nd;
            added++;
            break;
          }
        }
      }
    }
    count += added;
    if (added === 0) break;
  }

  // 3. Build Exact 8-Corner Symmetry PDB (reusing SYM16 and twistSymMove)
  const cpToSym = new Int32Array(40320).fill(-1);
  const cpClassToRep = new Int32Array(3500);
  const cpSelfMask = new Uint16Array(3500);
  let numCpCls = 0;
  const cpIn = new Int8Array(8);
  const cpOut = new Int8Array(8);
  for (let cp = 0; cp < 40320; cp++) {
    if (cpToSym[cp] !== -1) continue;
    const cls = numCpCls++;
    cpClassToRep[cls] = cp;
    idxToPerm(cp, 8, cpIn);
    let mask = 0;
    for (let s = 0; s < 16; s++) {
      const pS = SYM16[s].cpPerm;
      const pSI = SYM16[symInvIdx[s]].cpPerm;
      for (let i = 0; i < 8; i++) cpOut[i] = pSI[cpIn[pS[i]]];
      const d = permToIdx(cpOut, 8);
      if (d === cp) mask |= 1 << s;
      if (cpToSym[d] === -1) cpToSym[d] = (cls << 4) | s;
    }
    cpSelfMask[cls] = mask;
  }
  cpToSymInv = new Int32Array(40320);
  for (let i = 0; i < 40320; i++) {
    const e = cpToSym[i];
    cpToSymInv[i] = (e & ~15) | symInvIdx[e & 15];
  }

  const clsMoveCP = new Int32Array(numCpCls * 18);
  for (let cls = 0; cls < numCpCls; cls++) {
    const rep = cpClassToRep[cls];
    for (let m = 0; m < 18; m++) {
      const enc = cpToSym[cpMove[rep * 18 + m]];
      clsMoveCP[cls * 18 + m] = ((enc >> 4) << 4) | symInvIdx[enc & 15];
    }
  }

  const N_CP = numCpCls * 2187;
  pruneCornerExact = new Uint8Array(N_CP).fill(255);
  const q = new Int32Array(N_CP);
  let qh = 0;
  let qt = 0;
  pruneCornerExact[0] = 0;
  q[qt++] = 0;
  while (qh < qt) {
    const cur = q[qh++];
    const nd = pruneCornerExact[cur] + 1;
    const cls = (cur / 2187) | 0;
    const tw = cur - cls * 2187;
    const clsBase = cls * 18;
    for (let m = 0; m < 18; m++) {
      const enc = clsMoveCP[clsBase + m];
      const nCls = enc >> 4;
      const sInv = enc & 15;
      const ntw = twistSymMove[(sInv * 18 + m) * 2187 + tw];
      const nIdx = nCls * 2187 + ntw;
      if (pruneCornerExact[nIdx] === 255) {
        pruneCornerExact[nIdx] = nd;
        q[qt++] = nIdx;
        const mask = cpSelfMask[nCls];
        if (mask !== 1) {
          for (let sym = 1; sym < 16; sym++) {
            if ((mask >> sym) & 1) {
              const sIdx = nCls * 2187 + twistConj[ntw * 16 + sym];
              if (pruneCornerExact[sIdx] === 255) {
                pruneCornerExact[sIdx] = nd;
                q[qt++] = sIdx;
              }
            }
          }
        }
      }
    }
  }

  // 4. Deterministic Zobrist keys & Depth-5 Solved Ball (621,649 states)
  let rng = 0x9e3779b9;
  const rnd32 = (): number => {
    rng = (rng + 0x6d2b79f5) | 0;
    let t = Math.imul(rng ^ (rng >>> 15), 1 | rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const fillZ = (a: Uint32Array, b: Uint32Array) => {
    for (let i = 0; i < a.length; i++) {
      a[i] = rnd32();
      b[i] = rnd32();
    }
  };
  fillZ(ZLO_CP, ZHI_CP);
  fillZ(ZLO_TW, ZHI_TW);
  fillZ(ZLO_FL, ZHI_FL);
  fillZ(ZLO_EA, ZHI_EA);
  fillZ(ZLO_EB, ZHI_EB);
  fillZ(ZLO_EC, ZHI_EC);

  const solvedC = makeSolved();
  const [a0, a1, a2, a3] = getChunkPos(solvedC.ep, 0);
  const [b0, b1, b2, b3] = getChunkPos(solvedC.ep, 4);
  const [c0, c1, c2, c3] = getChunkPos(solvedC.ep, 8);
  SOLVED_EA = encodeEp4(a0, a1, a2, a3);
  SOLVED_EB = encodeEp4(b0, b1, b2, b3);
  SOLVED_EC = encodeEp4(c0, c1, c2, c3);

  const bMax = 650000;
  const bCp = new Uint16Array(bMax);
  const bTw = new Uint16Array(bMax);
  const bFl = new Uint16Array(bMax);
  const bEa = new Uint16Array(bMax);
  const bEb = new Uint16Array(bMax);
  const bEc = new Uint16Array(bMax);
  const bD = new Uint8Array(bMax);
  const bLf = new Int8Array(bMax);
  const bSq = new Uint32Array(bMax);

  let bh = 0;
  let bt = 0;
  const insertBall = (cp: number, tw: number, fl: number, ea: number, eb: number, ec: number, d: number, lf: number, sq: number) => {
    const hLo = ((ZLO_CP[cp] ^ ZLO_TW[tw] ^ ZLO_FL[fl] ^ ZLO_EA[ea] ^ ZLO_EB[eb] ^ ZLO_EC[ec]) | 1) >>> 0;
    const hHi = (ZHI_CP[cp] ^ ZHI_TW[tw] ^ ZHI_FL[fl] ^ ZHI_EA[ea] ^ ZHI_EB[eb] ^ ZHI_EC[ec]) >>> 0;
    let slot = hLo & BALL_MASK;
    while (ballLo[slot] !== 0) {
      if (ballLo[slot] === hLo && ballHi[slot] === hHi) return;
      slot = (slot + 1) & BALL_MASK;
    }
    ballLo[slot] = hLo;
    ballHi[slot] = hHi;
    ballSeq[slot] = sq;
    if (d < 5) {
      bCp[bt] = cp;
      bTw[bt] = tw;
      bFl[bt] = fl;
      bEa[bt] = ea;
      bEb[bt] = eb;
      bEc[bt] = ec;
      bD[bt] = d;
      bLf[bt] = lf;
      bSq[bt] = sq;
      bt++;
    }
  };
  insertBall(0, 0, 0, SOLVED_EA, SOLVED_EB, SOLVED_EC, 0, -1, 0);
  while (bh < bt) {
    const cp = bCp[bh], tw = bTw[bh], fl = bFl[bh], ea = bEa[bh], eb = bEb[bh], ec = bEc[bh];
    const d = bD[bh], lf = bLf[bh], sq = bSq[bh];
    bh++;
    const nd = d + 1;
    const seqBits = sq >>> 3;
    for (let m = 0; m < 18; m++) {
      const f = (m / 3) | 0;
      if (lf !== -1 && (f === lf || f === lf - 3)) continue;
      const invM = f * 3 + (2 - (m % 3));
      const newSq = nd | (((seqBits << 5) | invM) << 3);
      insertBall(
        cpMove[cp * 18 + m],
        twistMove[tw * 18 + m],
        flipMove[fl * 18 + m],
        ep4Move[ea * 18 + m],
        ep4Move[eb * 18 + m],
        ep4Move[ec * 18 + m],
        nd,
        f,
        newSq,
      );
    }
  }
}

function exactP1(sl: number, fl: number, tw: number): number {
  const enc = flipSliceToSymInv[(sl << 11) | fl];
  return pruneP1Exact[(enc >> 4) * 2187 + twistConj[tw * 16 + (enc & 15)]];
}

function exactCorners(cp: number, tw: number): number {
  const enc = cpToSymInv[cp];
  return pruneCornerExact[(enc >> 4) * 2187 + twistConj[tw * 16 + (enc & 15)]];
}

function initTables(): void {
  // 1. twistMove
  {
    const c = makeSolved();
    for (let t = 0; t < 2187; t++) {
      setTwist(t, c.co);
      for (let m = 0; m < 18; m++) {
        const mc = MOVE_CUBIES[m];
        let nt = 0;
        for (let i = 0; i < 7; i++) {
          nt = nt * 3 + ((c.co[mc.cp[i]] + mc.co[i]) % 3);
        }
        twistMove[t * 18 + m] = nt;
      }
    }
  }

  // 2. flipMove
  {
    const c = makeSolved();
    for (let f = 0; f < 2048; f++) {
      setFlip(f, c.eo);
      for (let m = 0; m < 18; m++) {
        const mc = MOVE_CUBIES[m];
        let nf = 0;
        for (let i = 0; i < 11; i++) {
          nf = (nf << 1) | (c.eo[mc.ep[i]] ^ mc.eo[i]);
        }
        flipMove[f * 18 + m] = nf;
      }
    }
  }

  // 3. ep4Move & sliceMove (via inverse mapping: if slot s moves to newSlot where mc.ep[newSlot] === s)
  const invMoveEp = new Int8Array(18 * 12);
  for (let m = 0; m < 18; m++) {
    const mc = MOVE_CUBIES[m];
    for (let s = 0; s < 12; s++) {
      for (let ns = 0; ns < 12; ns++) {
        if (mc.ep[ns] === s) invMoveEp[m * 12 + s] = ns;
      }
    }
  }
  for (let idx = 0; idx < 11880; idx++) {
    const base = idx * 4;
    const p0 = E4_SLOTS[base];
    const p1 = E4_SLOTS[base + 1];
    const p2 = E4_SLOTS[base + 2];
    const p3 = E4_SLOTS[base + 3];
    const sl = (idx / 24) | 0;
    const isSorted = idx % 24 === 0;
    for (let m = 0; m < 18; m++) {
      const mBase = m * 12;
      const ne = encodeEp4(
        invMoveEp[mBase + p0],
        invMoveEp[mBase + p1],
        invMoveEp[mBase + p2],
        invMoveEp[mBase + p3],
      );
      ep4Move[idx * 18 + m] = ne;
      if (isSorted) sliceMove[sl * 18 + m] = (ne / 24) | 0;
    }
  }

  // 4. cpMove & cpMove2 & cpToC4
  {
    const p = new Int8Array(8);
    const np = new Int8Array(8);
    for (let cp = 0; cp < 40320; cp++) {
      idxToPerm(cp, 8, p);
      // Encode positions of corners 0..3 into 0..1679 for c4
      let pos0 = 0, pos1 = 0, pos2 = 0, pos3 = 0;
      for (let s = 0; s < 8; s++) {
        const cval = p[s];
        if (cval === 0) pos0 = s;
        else if (cval === 1) pos1 = s;
        else if (cval === 2) pos2 = s;
        else if (cval === 3) pos3 = s;
      }
      const c4mask = (1 << pos0) | (1 << pos1) | (1 << pos2) | (1 << pos3);
      const comb4 = P8_4_COMB[c4mask];
      const arr = [pos0, pos1, pos2, pos3];
      let pr = 0;
      for (let i = 0; i < 4; i++) {
        let cnt = 0;
        for (let j = i + 1; j < 4; j++) if (arr[j] < arr[i]) cnt++;
        pr += cnt * FACT[3 - i];
      }
      cpToC4[cp] = comb4 * 24 + pr;

      for (let m = 0; m < 18; m++) {
        const mcp = MOVE_CUBIES[m].cp;
        for (let i = 0; i < 8; i++) np[i] = p[mcp[i]];
        cpMove[cp * 18 + m] = permToIdx(np, 8);
      }
      for (let m2 = 0; m2 < 10; m2++) {
        cpMove2[cp * 10 + m2] = cpMove[cp * 18 + P2_MOVES[m2]];
      }
    }
  }

  // 5. udepMove2 & sp2Move2 & c4Move2
  {
    const p = new Int8Array(8);
    const np = new Int8Array(8);
    for (let ep = 0; ep < 40320; ep++) {
      idxToPerm(ep, 8, p);
      for (let m2 = 0; m2 < 10; m2++) {
        const mep = MOVE_CUBIES[P2_MOVES[m2]].ep;
        for (let i = 0; i < 8; i++) np[i] = p[mep[i]];
        udepMove2[ep * 10 + m2] = permToIdx(np, 8);
      }
    }
    for (let sp = 0; sp < 24; sp++) {
      for (let m2 = 0; m2 < 10; m2++) {
        sp2Move2[sp * 10 + m2] = ep4Move[sp * 18 + P2_MOVES[m2]];
      }
    }
    // c4Move2 & e4Move2: track 4 items in slots 0..7 under P2 moves for corners vs edges
    const invP2Corner = new Int8Array(10 * 8);
    const invP2Edge = new Int8Array(10 * 8);
    for (let m2 = 0; m2 < 10; m2++) {
      const mcp = MOVE_CUBIES[P2_MOVES[m2]].cp;
      const mep = MOVE_CUBIES[P2_MOVES[m2]].ep;
      for (let s = 0; s < 8; s++) {
        for (let ns = 0; ns < 8; ns++) {
          if (mcp[ns] === s) invP2Corner[m2 * 8 + s] = ns;
          if (mep[ns] === s) invP2Edge[m2 * 8 + s] = ns;
        }
      }
    }
    const perm4 = new Int8Array(4);
    for (let c4 = 0; c4 < 1680; c4++) {
      const comb = (c4 / 24) | 0;
      const pr = c4 % 24;
      idxToPerm(pr, 4, perm4);
      const q0 = P8_4_SLOTS[comb * 4 + perm4[0]];
      const q1 = P8_4_SLOTS[comb * 4 + perm4[1]];
      const q2 = P8_4_SLOTS[comb * 4 + perm4[2]];
      const q3 = P8_4_SLOTS[comb * 4 + perm4[3]];
      for (let m2 = 0; m2 < 10; m2++) {
        const base = m2 * 8;
        const a0 = invP2Corner[base + q0];
        const a1 = invP2Corner[base + q1];
        const a2 = invP2Corner[base + q2];
        const a3 = invP2Corner[base + q3];
        const mask = (1 << a0) | (1 << a1) | (1 << a2) | (1 << a3);
        const nc = P8_4_COMB[mask];
        const arr = [a0, a1, a2, a3];
        let npr = 0;
        for (let i = 0; i < 4; i++) {
          let cnt = 0;
          for (let j = i + 1; j < 4; j++) if (arr[j] < arr[i]) cnt++;
          npr += cnt * FACT[3 - i];
        }
        c4Move2[c4 * 10 + m2] = nc * 24 + npr;

        const b0 = invP2Edge[base + q0];
        const b1 = invP2Edge[base + q1];
        const b2 = invP2Edge[base + q2];
        const b3 = invP2Edge[base + q3];
        const emask = (1 << b0) | (1 << b1) | (1 << b2) | (1 << b3);
        const enc = P8_4_COMB[emask];
        const earr = [b0, b1, b2, b3];
        let enpr = 0;
        for (let i = 0; i < 4; i++) {
          let cnt = 0;
          for (let j = i + 1; j < 4; j++) if (earr[j] < earr[i]) cnt++;
          enpr += cnt * FACT[3 - i];
        }
        e4Move2[c4 * 10 + m2] = enc * 24 + enpr;
      }
    }
  }

  // 6. BFS for Phase 1 pruning tables
  // 6a. pruneSliceFlip (495 * 2048 = 1,013,760)
  {
    const queue = new Int32Array(495 * 2048);
    let head = 0, tail = 0;
    pruneSliceFlip[0] = 0;
    queue[tail++] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = pruneSliceFlip[cur] + 1;
      const sl = (cur >> 11);
      const fl = cur & 2047;
      const slBase = sl * 18;
      const flBase = fl * 18;
      for (let m = 0; m < 18; m++) {
        const nxt = (sliceMove[slBase + m] << 11) | flipMove[flBase + m];
        if (pruneSliceFlip[nxt] === 255) {
          pruneSliceFlip[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }

  // 6b. pruneSliceTwist (495 * 2187 = 1,082,565)
  {
    const queue = new Int32Array(495 * 2187);
    let head = 0, tail = 0;
    pruneSliceTwist[0] = 0;
    queue[tail++] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = pruneSliceTwist[cur] + 1;
      const sl = (cur / 2187) | 0;
      const tw = cur % 2187;
      const slBase = sl * 18;
      const twBase = tw * 18;
      for (let m = 0; m < 18; m++) {
        const nxt = sliceMove[slBase + m] * 2187 + twistMove[twBase + m];
        if (pruneSliceTwist[nxt] === 255) {
          pruneSliceTwist[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }

  // 6c. Exact Phase-1 Symmetry PDB (D4h 16x -> 64,430 * 2,187 = 140,908,410 states),
  // Exact 8-Corner Symmetry PDB (2,768 * 2,187 = 6,053,616 states), and Depth-5 Solved Ball (621,649 states)
  initExactAndOptTables();

  // 7. BFS for Phase 2 pruning tables
  {
    const queue = new Int32Array(40320 * 24);
    let head = 0, tail = 0;
    pruneCpSp2[0] = 0;
    queue[tail++] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = pruneCpSp2[cur] + 1;
      const cp = (cur / 24) | 0;
      const sp = cur % 24;
      const cBase = cp * 10;
      const sBase = sp * 10;
      for (let m2 = 0; m2 < 10; m2++) {
        const nxt = cpMove2[cBase + m2] * 24 + sp2Move2[sBase + m2];
        if (pruneCpSp2[nxt] === 255) {
          pruneCpSp2[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }
  {
    const queue = new Int32Array(40320 * 24);
    let head = 0, tail = 0;
    pruneUdepSp2[0] = 0;
    queue[tail++] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = pruneUdepSp2[cur] + 1;
      const ep = (cur / 24) | 0;
      const sp = cur % 24;
      const eBase = ep * 10;
      const sBase = sp * 10;
      for (let m2 = 0; m2 < 10; m2++) {
        const nxt = udepMove2[eBase + m2] * 24 + sp2Move2[sBase + m2];
        if (pruneUdepSp2[nxt] === 255) {
          pruneUdepSp2[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }
  // 7c. prune4c4e (1680 * 1680 = 2,822,400)
  {
    const N44 = 1680 * 1680;
    const queue = new Int32Array(1200000);
    let head = 0, tail = 0;
    // Notice identity for 4 items [0,1,2,3] in slots 0..7: comb is P8_4_COMB[0x0F], perm is 0
    const id4 = P8_4_COMB[0x0F] * 24;
    const root44 = id4 * 1680 + id4;
    prune4c4e[root44] = 0;
    queue[tail++] = root44;
    let filled = 1;
    while (head < tail) {
      const cur = queue[head++];
      const d = prune4c4e[cur];
      if (d >= 6) continue;
      const c4 = (cur / 1680) | 0;
      const e4 = cur % 1680;
      const cBase = c4 * 10;
      const eBase = e4 * 10;
      for (let m2 = 0; m2 < 10; m2++) {
        const nxt = c4Move2[cBase + m2] * 1680 + e4Move2[eBase + m2];
        if (prune4c4e[nxt] === 255) {
          prune4c4e[nxt] = d + 1;
          filled++;
          queue[tail++] = nxt;
        }
      }
    }
    let depth = 6;
    while (filled < N44) {
      const nextDepth = depth + 1;
      let added = 0;
      for (let idx = 0; idx < N44; idx++) {
        if (prune4c4e[idx] !== 255) continue;
        const cBase = ((idx / 1680) | 0) * 10;
        const eBase = (idx % 1680) * 10;
        for (let m2 = 0; m2 < 10; m2++) {
          const nb = c4Move2[cBase + m2] * 1680 + e4Move2[eBase + m2];
          if (prune4c4e[nb] === depth) {
            prune4c4e[idx] = nextDepth;
            filled++;
            added++;
            break;
          }
        }
      }
      if (added === 0) break;
      depth = nextDepth;
    }
  }
}

// Given eA (0..11879, in slots 0..7 -> valid G1) and eB (0..11879, in slots 0..7 -> valid G1), compute udep (0..40319) and e4 (0..1679)
const UDEP_BUF = new Int8Array(8);
function computeG1EdgeCoords(eA: number, eB: number): { udep: number; e4: number } {
  const aBase = eA * 4;
  const bBase = eB * 4;
  const p0 = E4_SLOTS[aBase];
  const p1 = E4_SLOTS[aBase + 1];
  const p2 = E4_SLOTS[aBase + 2];
  const p3 = E4_SLOTS[aBase + 3];
  UDEP_BUF[p0] = 0;
  UDEP_BUF[p1] = 1;
  UDEP_BUF[p2] = 2;
  UDEP_BUF[p3] = 3;
  UDEP_BUF[E4_SLOTS[bBase]] = 4;
  UDEP_BUF[E4_SLOTS[bBase + 1]] = 5;
  UDEP_BUF[E4_SLOTS[bBase + 2]] = 6;
  UDEP_BUF[E4_SLOTS[bBase + 3]] = 7;

  const udep = permToIdx(UDEP_BUF, 8);
  const mask = (1 << p0) | (1 << p1) | (1 << p2) | (1 << p3);
  const comb = P8_4_COMB[mask];
  const arr = [p0, p1, p2, p3];
  let pr = 0;
  for (let i = 0; i < 4; i++) {
    let cnt = 0;
    for (let j = i + 1; j < 4; j++) if (arr[j] < arr[i]) cnt++;
    pr += cnt * FACT[3 - i];
  }
  return { udep, e4: comb * 24 + pr };
}

interface Perspective {
  twist: number;
  flip: number;
  eA: number;
  eB: number;
  eC: number;
  cp: number;
  rotCount: number; // 0, 1, 2
  isInv: boolean;
}

function buildPerspectives(facelets: string): Perspective[] {
  const res: Perspective[] = [];
  let curF = facelets;
  for (let rot = 0; rot < 3; rot++) {
    const cubie = parseFacelets(curF);
    for (const isInv of [false, true]) {
      const c = isInv ? invCubie(cubie) : cubie;
      const [a0, a1, a2, a3] = getChunkPos(c.ep, 0);
      const [b0, b1, b2, b3] = getChunkPos(c.ep, 4);
      const [c0, c1, c2, c3] = getChunkPos(c.ep, 8);
      res.push({
        twist: getTwist(c.co),
        flip: getFlip(c.eo),
        eA: encodeEp4(a0, a1, a2, a3),
        eB: encodeEp4(b0, b1, b2, b3),
        eC: encodeEp4(c0, c1, c2, c3),
        cp: permToIdx(c.cp, 8),
        rotCount: rot,
        isInv,
      });
    }
    if (rot < 2) curF = rotateFaceletsOnce(curF);
  }
  return res;
}

// Convert perspective moves back to original cube moves
function transformMoves(moves: number[], rotCount: number, isInv: boolean): number[] {
  const arr = isInv ? [...moves].reverse() : [...moves];
  for (let i = 0; i < arr.length; i++) {
    let m = arr[i];
    let f = (m / 3) | 0;
    let p = m % 3;
    if (isInv) p = 2 - p;
    for (let r = 0; r < rotCount; r++) f = ROT.invFaceCycle[f];
    arr[i] = f * 3 + p;
  }
  return arr;
}

function simplifyMoves(moves: number[]): number[] {
  let cur = [...moves];
  let changed = true;
  while (changed) {
    changed = false;
    const st: number[] = [];
    for (const m of cur) {
      let f = (m / 3) | 0;
      let p = (m % 3) + 1;
      if (st.length > 0) {
        const last = st[st.length - 1];
        const lf = (last / 3) | 0;
        if (lf === f) {
          const lp = (last % 3) + 1;
          const np = (lp + p) % 4;
          st.pop();
          if (np !== 0) st.push(f * 3 + (np - 1));
          changed = true;
          continue;
        }
        if (lf - 3 === f) {
          st[st.length - 1] = f * 3 + (p - 1);
          st.push(last);
          changed = true;
          continue;
        }
      }
      st.push(f * 3 + (p - 1));
    }
    cur = st;
  }
  return cur;
}

function solveCube(facelets: string): string {
  const orig = parseFacelets(facelets);
  // Check solved
  let solved = true;
  for (let i = 0; i < 8; i++) if (orig.cp[i] !== i || orig.co[i] !== 0) solved = false;
  for (let i = 0; i < 12; i++) if (orig.ep[i] !== i || orig.eo[i] !== 0) solved = false;
  if (solved) return '';

  const perspectives = buildPerspectives(facelets);
  let bestMoves: number[] = [];
  let bestLen = 99;

  const p1Stack = new Int32Array(20);
  const p2Stack = new Int32Array(25);

  let nodesLeft = 0;
  let p2NodesLeft = 0;

  // Phase-1 exact heuristic helper unused directly (searchPhase1 queries exactP1 + L2 filters)

  function searchPhase2(
    cp: number,
    udep: number,
    sp2: number,
    c4: number,
    e4: number,
    depth: number,
    maxDepth: number,
    lastFace: number,
    d1: number,
    persp: Perspective,
  ): boolean {
    if (p2NodesLeft <= 0) return false;
    p2NodesLeft--;
    const hA = pruneCpSp2[cp * 24 + sp2];
    const hB = pruneUdepSp2[udep * 24 + sp2];
    const hC = prune4c4e[c4 * 1680 + e4];
    const h = hA >= hB ? (hA >= hC ? hA : hC) : (hB >= hC ? hB : hC);
    if (h > maxDepth - depth) return false;
    if (depth === maxDepth) {
      if (cp === 0 && udep === 0 && sp2 === 0) {
        const seq: number[] = [];
        for (let i = 0; i < d1; i++) seq.push(p1Stack[i]);
        for (let i = 0; i < depth; i++) seq.push(P2_MOVES[p2Stack[i]]);
        const finalM = simplifyMoves(transformMoves(seq, persp.rotCount, persp.isInv));
        if (finalM.length < bestLen) {
          bestLen = finalM.length;
          bestMoves = finalM;
        }
        return true;
      }
      return false;
    }

    const cpBase = cp * 10;
    const epBase = udep * 10;
    const spBase = sp2 * 10;
    const c4Base = c4 * 10;
    const e4Base = e4 * 10;
    for (let m2 = 0; m2 < 10; m2++) {
      const f = P2_FACE[m2];
      if (lastFace !== -1 && (f === lastFace || (depth > 0 && f === lastFace - 3))) continue;
      p2Stack[depth] = m2;
      if (
        searchPhase2(
          cpMove2[cpBase + m2],
          udepMove2[epBase + m2],
          sp2Move2[spBase + m2],
          c4Move2[c4Base + m2],
          e4Move2[e4Base + m2],
          depth + 1,
          maxDepth,
          f,
          d1,
          persp,
        )
      ) {
        return true;
      }
      if (p2NodesLeft <= 0) return false;
    }
    return false;
  }

  function tryOptIDA(maxTarget: number, nodeCap: number): number[] | null {
    const fwdSum =
      exactP1((perspectives[0].eC / 24) | 0, perspectives[0].flip, perspectives[0].twist) +
      exactP1((perspectives[2].eC / 24) | 0, perspectives[2].flip, perspectives[2].twist) +
      exactP1((perspectives[4].eC / 24) | 0, perspectives[4].flip, perspectives[4].twist);
    const invSum =
      exactP1((perspectives[1].eC / 24) | 0, perspectives[1].flip, perspectives[1].twist) +
      exactP1((perspectives[3].eC / 24) | 0, perspectives[3].flip, perspectives[3].twist) +
      exactP1((perspectives[5].eC / 24) | 0, perspectives[5].flip, perspectives[5].twist);
    const useInv = invSum > fwdSum;
    const p0 = useInv ? perspectives[1] : perspectives[0];
    const p1 = useInv ? perspectives[3] : perspectives[2];
    const p2 = useInv ? perspectives[5] : perspectives[4];
    const sl0 = (p0.eC / 24) | 0;
    const sl1 = (p1.eC / 24) | 0;
    const sl2 = (p2.eC / 24) | 0;

    let h0 = exactCorners(p0.cp, p0.twist);
    for (let pi = 0; pi < perspectives.length; pi++) {
      const p = perspectives[pi];
      const hv = exactP1((p.eC / 24) | 0, p.flip, p.twist);
      if (hv > h0) h0 = hv;
    }
    if (h0 > maxTarget) return null;

    const stk = new Int32Array(25);
    let left = nodeCap;
    let foundSeq: number[] | null = null;

    function checkBall(cp: number, tw0: number, fl0: number, depth: number): boolean {
      let ea = p0.eA;
      let eb = p0.eB;
      let ec = p0.eC;
      for (let i = 0; i < depth; i++) {
        const m = stk[i];
        ea = ep4Move[ea * 18 + m];
        eb = ep4Move[eb * 18 + m];
        ec = ep4Move[ec * 18 + m];
      }
      const hLo = ((ZLO_CP[cp] ^ ZLO_TW[tw0] ^ ZLO_FL[fl0] ^ ZLO_EA[ea] ^ ZLO_EB[eb] ^ ZLO_EC[ec]) | 1) >>> 0;
      const hHi = (ZHI_CP[cp] ^ ZHI_TW[tw0] ^ ZHI_FL[fl0] ^ ZHI_EA[ea] ^ ZHI_EB[eb] ^ ZHI_EC[ec]) >>> 0;
      let slot = hLo & BALL_MASK;
      while (ballLo[slot] !== 0) {
        if (ballLo[slot] === hLo && ballHi[slot] === hHi) {
          const sq = ballSeq[slot];
          const bLen = sq & 7;
          let bits = sq >>> 3;
          const tail: number[] = [];
          let cCp = cp, cTw = tw0, cFl = fl0, cEa = ea, cEb = eb, cEc = ec;
          for (let k = 0; k < bLen; k++) {
            const mv = bits & 31;
            bits >>>= 5;
            tail.push(mv);
            cCp = cpMove[cCp * 18 + mv];
            cTw = twistMove[cTw * 18 + mv];
            cFl = flipMove[cFl * 18 + mv];
            cEa = ep4Move[cEa * 18 + mv];
            cEb = ep4Move[cEb * 18 + mv];
            cEc = ep4Move[cEc * 18 + mv];
          }
          if (cCp === 0 && cTw === 0 && cFl === 0 && cEa === SOLVED_EA && cEb === SOLVED_EB && cEc === SOLVED_EC) {
            const full: number[] = [];
            for (let i = 0; i < depth; i++) full.push(stk[i]);
            for (const mv of tail) full.push(mv);
            foundSeq = simplifyMoves(transformMoves(full, 0, useInv));
            return true;
          }
        }
        slot = (slot + 1) & BALL_MASK;
      }
      return false;
    }

    function optDfs(
      cp: number,
      tw0: number, fl0: number, s0: number,
      tw1: number, fl1: number, s1: number,
      tw2: number, fl2: number, s2: number,
      depth: number, maxD: number, target: number, lastFace: number,
    ): boolean {
      if (left <= 0) return false;
      left--;
      const rem = target - depth;
      const ecEnc = cpToSymInv[cp];
      if (pruneCornerExact[(ecEnc >> 4) * 2187 + twistConj[tw0 * 16 + (ecEnc & 15)]] > rem) return false;
      const e0 = flipSliceToSymInv[(s0 << 11) | fl0];
      if (pruneP1Exact[(e0 >> 4) * 2187 + twistConj[tw0 * 16 + (e0 & 15)]] > rem) return false;
      const e1 = flipSliceToSymInv[(s1 << 11) | fl1];
      if (pruneP1Exact[(e1 >> 4) * 2187 + twistConj[tw1 * 16 + (e1 & 15)]] > rem) return false;
      const e2 = flipSliceToSymInv[(s2 << 11) | fl2];
      if (pruneP1Exact[(e2 >> 4) * 2187 + twistConj[tw2 * 16 + (e2 & 15)]] > rem) return false;

      if (depth === maxD) {
        return checkBall(cp, tw0, fl0, depth);
      }

      const cpB = cp * 18;
      const t0B = tw0 * 18, f0B = fl0 * 18, s0B = s0 * 18;
      const t1B = tw1 * 18, f1B = fl1 * 18, s1B = s1 * 18;
      const t2B = tw2 * 18, f2B = fl2 * 18, s2B = s2 * 18;
      for (let m = 0; m < 18; m++) {
        const f = (m / 3) | 0;
        if (lastFace !== -1 && (f === lastFace || f === lastFace - 3)) continue;
        const m1 = ROT1_MOVE[m];
        const m2 = ROT2_MOVE[m];
        stk[depth] = m;
        if (
          optDfs(
            cpMove[cpB + m],
            twistMove[t0B + m], flipMove[f0B + m], sliceMove[s0B + m],
            twistMove[t1B + m1], flipMove[f1B + m1], sliceMove[s1B + m1],
            twistMove[t2B + m2], flipMove[f2B + m2], sliceMove[s2B + m2],
            depth + 1, maxD, target, f,
          )
        ) {
          return true;
        }
        if (left <= 0) return false;
      }
      return false;
    }

    for (let target = h0; target <= maxTarget && left > 0; target++) {
      const maxD = Math.max(0, target - 5);
      if (optDfs(p0.cp, p0.twist, p0.flip, sl0, p1.twist, p1.flip, sl1, p2.twist, p2.flip, sl2, 0, maxD, target, -1)) {
        return foundSeq;
      }
    }
    return null;
  }

  function searchPhase1(
    tw: number,
    fl: number,
    sl: number,
    depth: number,
    maxD1: number,
    lastFace: number,
    persp: Perspective,
  ): void {
    if (nodesLeft <= 0 || depth >= bestLen) return;
    nodesLeft--;
    if (pruneSliceFlip[(sl << 11) | fl] > maxD1 - depth) return;
    if (pruneSliceTwist[sl * 2187 + tw] > maxD1 - depth) return;
    const h1 = exactP1(sl, fl, tw);
    if (h1 > maxD1 - depth) return;

    if (depth === maxD1) {
      if (h1 === 0) {
        const maxD2Allowed = Math.min(18, bestLen - 1 - depth);
        if (maxD2Allowed < 0) return;

        let sp2 = persp.eC;
        for (let i = 0; i < depth; i++) {
          sp2 = ep4Move[sp2 * 18 + p1Stack[i]];
        }
        let cp = persp.cp;
        for (let i = 0; i < depth; i++) {
          cp = cpMove[cp * 18 + p1Stack[i]];
        }
        const hA = pruneCpSp2[cp * 24 + sp2];
        if (hA > maxD2Allowed) return;

        let eA = persp.eA;
        let eB = persp.eB;
        for (let i = 0; i < depth; i++) {
          const m = p1Stack[i];
          eA = ep4Move[eA * 18 + m];
          eB = ep4Move[eB * 18 + m];
        }
        const { udep, e4 } = computeG1EdgeCoords(eA, eB);
        const hB = pruneUdepSp2[udep * 24 + sp2];
        if (hB > maxD2Allowed) return;
        const c4 = cpToC4[cp];
        const hC = prune4c4e[c4 * 1680 + e4];
        const minD2 = hA >= hB ? (hA >= hC ? hA : hC) : (hB >= hC ? hB : hC);
        if (minD2 > maxD2Allowed) return;

        const p2LastFace = lastFace;
        for (let d2 = minD2; d2 <= Math.min(maxD2Allowed, bestLen - 1 - depth); d2++) {
          p2NodesLeft = d2 <= 6 ? 3500 : 2200;
          if (searchPhase2(cp, udep, sp2, c4, e4, 0, d2, p2LastFace, depth, persp)) {
            break;
          }
        }
      }
      return;
    }

    const twBase = tw * 18;
    const flBase = fl * 18;
    const slBase = sl * 18;
    for (let m = 0; m < 18; m++) {
      const f = (m / 3) | 0;
      if (lastFace !== -1 && (f === lastFace || f === lastFace - 3)) continue;
      if (depth + 1 === maxD1 && (f === 0 || f === 3 || (m % 3) === 1)) continue;
      p1Stack[depth] = m;
      searchPhase1(
        twistMove[twBase + m],
        flipMove[flBase + m],
        sliceMove[slBase + m],
        depth + 1,
        maxD1,
        f,
        persp,
      );
      if (nodesLeft <= 0) return;
    }
  }

  // Stage 1: Exact Phase-1 iterative deepening across all 6 perspectives
  const TOTAL_P1_BUDGET = 10_000_000;
  let totalBudget = TOTAL_P1_BUDGET;
  const pH1 = perspectives.map((p) => exactP1((p.eC / 24) | 0, p.flip, p.twist));

  for (let d1 = 0; d1 <= 14 && d1 < bestLen && totalBudget > 0; d1++) {
    const sliceCap =
      d1 <= 8
        ? 60_000
        : d1 === 9
          ? 160_000
          : d1 === 10
            ? 360_000
            : d1 === 11
              ? 650_000
              : d1 === 12
                ? 800_000
                : d1 === 13
                  ? 500_000
                  : 250_000;
    for (let pi = 0; pi < perspectives.length && totalBudget > 0 && d1 < bestLen; pi++) {
      const p = perspectives[pi];
      if (pH1[pi] > d1) continue;
      const pSl = (p.eC / 24) | 0;
      if (d1 <= 9) {
        const alloc = Math.min(totalBudget, sliceCap);
        nodesLeft = alloc;
        searchPhase1(p.twist, p.flip, pSl, 0, d1, -1, p);
        totalBudget -= alloc - Math.max(0, nodesLeft);
      } else {
        const rMoves: number[] = [];
        for (let m = 0; m < 18; m++) {
          if (exactP1(sliceMove[pSl * 18 + m], flipMove[p.flip * 18 + m], twistMove[p.twist * 18 + m]) <= d1 - 1) {
            rMoves.push(m);
          }
        }
        if (rMoves.length === 0) continue;
        const perRoot = Math.max(1, Math.floor(Math.min(totalBudget, sliceCap) / rMoves.length));
        for (let ri = 0; ri < rMoves.length && totalBudget > 0 && d1 < bestLen; ri++) {
          const m = rMoves[ri];
          const alloc = Math.min(totalBudget, perRoot);
          nodesLeft = alloc;
          p1Stack[0] = m;
          searchPhase1(
            twistMove[p.twist * 18 + m],
            flipMove[p.flip * 18 + m],
            sliceMove[pSl * 18 + m],
            1,
            d1,
            (m / 3) | 0,
            p,
          );
          totalBudget -= alloc - Math.max(0, nodesLeft);
        }
      }
    }
  }

  // Stage 2: Exact optimal search up to 15 moves using 8-corner + 3-axis ExactP1 + Depth-5 Ball
  if (bestLen >= 18) {
    const opt = tryOptIDA(Math.min(15, bestLen - 1), 5_250_000);
    if (opt && opt.length < bestLen) {
      bestLen = opt.length;
      bestMoves = opt;
    }
  } else if (bestLen > 0) {
    const opt = tryOptIDA(Math.min(14, bestLen - 1), 1_500_000);
    if (opt && opt.length < bestLen) {
      bestLen = opt.length;
      bestMoves = opt;
    }
  }

  return bestMoves.map((m) => MOVE_NAMES[m]).join(' ');
}

initTables();

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const sol = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), sol + '\n');
}
