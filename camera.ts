export const TILE = 32;
export const ZOOMS = [0.35, 0.5, 0.75, 1, 1.5, 2, 3];

/** Cámara libre. Trabaja en píxeles CSS; el factor de pantalla (dpr) se aplica al dibujar. */
export class Camera {
  x = 16; y = 16; z = 1.5; w = 1; h = 1; dpr = 1;
  private tz = 1.5; private ax = 0; private ay = 0;
  toWorld(sx: number, sy: number): [number, number] { return [this.x + (sx - this.w / 2) / this.z, this.y + (sy - this.h / 2) / this.z]; }
  toScreen(wx: number, wy: number): [number, number] { return [(wx - this.x) * this.z + this.w / 2, (wy - this.y) * this.z + this.h / 2]; }
  pan(dx: number, dy: number) { this.x -= dx / this.z; this.y -= dy / this.z; }
  zoomStep(dir: number, sx = this.w / 2, sy = this.h / 2) {
    const i = ZOOMS.reduce((b, z, n) => (Math.abs(z - this.tz) < Math.abs(ZOOMS[b] - this.tz) ? n : b), 0);
    this.tz = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]; this.ax = sx; this.ay = sy;
  }
  zoomTo(z: number, sx: number, sy: number) {
    z = Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], z));
    const [wx, wy] = this.toWorld(sx, sy);
    this.z = this.tz = z; this.x = wx - (sx - this.w / 2) / z; this.y = wy - (sy - this.h / 2) / z;
  }
  update(dt: number) {
    if (this.z === this.tz) return;
    let z = this.z + (this.tz - this.z) * Math.min(1, dt * 14);
    if (Math.abs(z - this.tz) < 0.01) z = this.tz;
    const [wx, wy] = this.toWorld(this.ax, this.ay);
    this.z = z; this.x = wx - (this.ax - this.w / 2) / z; this.y = wy - (this.ay - this.h / 2) / z;
  }
}
