/**
 * Clean 2D Minimap / Radar for Official F1 Broadcast HUD
 * Renders the complete Sky Circuit (Asphalt sectors in crisp white, Aerial corridors
 * in glowing cyan) and live positions + headings for both Player and AI Rival.
 */
export class Minimap {
  constructor(canvas, skyCircuit) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.circuit = skyCircuit;

    this.recomputeBounds();
  }

  recomputeBounds() {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const s of this.circuit.masterSamples) {
      if (s.pos.x < minX) minX = s.pos.x;
      if (s.pos.x > maxX) maxX = s.pos.x;
      if (s.pos.z < minZ) minZ = s.pos.z;
      if (s.pos.z > maxZ) maxZ = s.pos.z;
    }

    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const pad = 18;
    const w = this.canvas.width - pad * 2;
    const h = this.canvas.height - pad * 2;
    this.scale = Math.min(w / spanX, h / spanZ);
    this.cx = (minX + maxX) * 0.5;
    this.cz = (minZ + maxZ) * 0.5;
  }

  _project(x, z) {
    // Note: in top-down radar, +Z (main straight) goes UP on screen, +X (left) goes LEFT!
    const px = this.canvas.width * 0.5 - (x - this.cx) * this.scale;
    const py = this.canvas.height * 0.5 - (z - this.cz) * this.scale;
    return [px, py];
  }

  render(playerController, rivalController, playerTeam, rivalTeam) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle radar grid rings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.36, 0, Math.PI * 2);
    ctx.stroke();

    // Draw Circuit Loop (color-coded F1 Asphalt vs Aerial Flight sectors)
    const samples = this.circuit.masterSamples;
    const N = samples.length;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer dark outline
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const s = samples[i % N];
      const [px, py] = this._project(s.pos.x, s.pos.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 6.5;
    ctx.stroke();

    // Segment-colored inner stroke
    for (let i = 0; i < N; i += 3) {
      const s0 = samples[i];
      const s1 = samples[(i + 3) % N];
      const isAerial = this.circuit.isAerialU(s0.u);

      const [x0, y0] = this._project(s0.pos.x, s0.pos.z);
      const [x1, y1] = this._project(s1.pos.x, s1.pos.z);

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = isAerial ? 'rgba(0, 232, 255, 0.78)' : 'rgba(225, 235, 250, 0.88)';
      ctx.lineWidth = isAerial ? 2.4 : 3.4;
      ctx.stroke();
    }

    // Start / Finish Tick
    if (this.circuit.finishLineSample) {
      const sf = this.circuit.finishLineSample.pos;
      const [sx, sy] = this._project(sf.x, sf.z);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 6, sy - 2, 12, 4);
    }

    // Draw Rival Dot
    if (rivalController) {
      const [rx, ry] = this._project(rivalController.pos.x, rivalController.pos.z);
      const rCol = rivalTeam.id === 'mercedes' ? '#00d2be' : rivalTeam.primary;

      ctx.beginPath();
      ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = rCol;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    // Draw Player Dot + Heading Pulse Ring (on top)
    if (playerController) {
      const [px, py] = this._project(playerController.pos.x, playerController.pos.z);
      const pCol = playerTeam.id === 'mercedes' ? '#00d2be' : playerTeam.primary;

      ctx.beginPath();
      ctx.arc(px, py, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 240, 255, 0.22)';
      ctx.fill();

      // Heading pointer triangle
      const dirX = -Math.sin(playerController.yaw);
      const dirY = -Math.cos(playerController.yaw);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(dirY, dirX));
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -5);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(px, py, 5.4, 0, Math.PI * 2);
      ctx.fillStyle = pCol;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }
}
