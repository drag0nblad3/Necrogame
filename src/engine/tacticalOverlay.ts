import * as THREE from 'three';
import type { ArenaBlueprint, CardinalDir } from '../types/game';
import type { CoverGuide } from '../game/tacticalGuides';
import { TILE_SIZE, tileToWorld } from './terrain';

const SIDE: Record<CardinalDir, { dx: number; dz: number }> = {
  n: { dx: 0, dz: -1 },
  s: { dx: 0, dz: 1 },
  e: { dx: 1, dz: 0 },
  w: { dx: -1, dz: 0 },
};

function paintShield(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(64, 10);
    ctx.lineTo(110, 26);
    ctx.lineTo(106, 72);
    ctx.quadraticCurveTo(96, 102, 64, 120);
    ctx.quadraticCurveTo(32, 102, 22, 72);
    ctx.lineTo(18, 26);
    ctx.closePath();
  };
  outline();
  ctx.fillStyle = 'rgba(8,8,8,0.88)';
  ctx.fill();
  // Only the left half is filled in, so the icon itself says "half"
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(0, 0, 64, 128);
  ctx.restore();
  outline();
  ctx.strokeStyle = '#ffd27a';
  ctx.lineWidth = 9;
  ctx.stroke();
  return canvas;
}

/** Marks cover on the board: a half shield for Half Cover, a bright bar along walls that give Full Cover. */
export class CoverOverlay {
  readonly group = new THREE.Group();
  private readonly arena: ArenaBlueprint;
  private readonly shieldTexture = new THREE.CanvasTexture(paintShield());
  /** Upright above the prop, so the barricade giving the cover never hides its own marker */
  private readonly shields: THREE.Points;
  private readonly bars: THREE.InstancedMesh;
  private readonly barBacks: THREE.InstancedMesh;

  constructor(arena: ArenaBlueprint) {
    this.arena = arena;
    this.shieldTexture.colorSpace = THREE.SRGBColorSpace;
    const tileCount = arena.width * arena.depth;
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      this.group.add(mesh);
      return mesh;
    };
    const shieldGeo = new THREE.BufferGeometry();
    shieldGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tileCount * 3), 3));
    shieldGeo.setDrawRange(0, 0);
    this.shields = new THREE.Points(
      shieldGeo,
      new THREE.PointsMaterial({
        map: this.shieldTexture,
        size: 2.1,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.shields.frustumCulled = false;
    this.shields.raycast = () => {};
    this.group.add(this.shields);
    this.barBacks = make(
      new THREE.BoxGeometry(1.62, 0.1, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x080808 }),
      tileCount * 4
    );
    this.bars = make(
      new THREE.BoxGeometry(1.5, 0.13, 0.13),
      new THREE.MeshBasicMaterial({ color: 0xf4f7ff, toneMapped: false }),
      tileCount * 4
    );
  }

  set(guides: CoverGuide[]) {
    const at = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const shieldPos = this.shields.geometry.getAttribute('position') as THREE.BufferAttribute;
    let shieldCount = 0;
    let barCount = 0;
    for (const g of guides) {
      tileToWorld(g.x, g.z, g.elevation, this.arena, at);
      if (g.half) shieldPos.setXYZ(shieldCount++, at.x, at.y + 1.3, at.z);
      for (const side of g.walls) {
        const { dx, dz } = SIDE[side];
        m.makeRotationY(dx !== 0 ? Math.PI / 2 : 0);
        m.setPosition(at.x + dx * TILE_SIZE * 0.4, at.y + 0.09, at.z + dz * TILE_SIZE * 0.4);
        this.barBacks.setMatrixAt(barCount, m);
        this.bars.setMatrixAt(barCount++, m);
      }
    }
    this.shields.geometry.setDrawRange(0, shieldCount);
    shieldPos.needsUpdate = true;
    this.bars.count = this.barBacks.count = barCount;
    [this.bars, this.barBacks].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  dispose() {
    this.shieldTexture.dispose();
    this.shields.geometry.dispose();
    (this.shields.material as THREE.Material).dispose();
    [this.bars, this.barBacks].forEach((mesh) => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    });
  }
}
