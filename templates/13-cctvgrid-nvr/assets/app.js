const CAMS = [
  { id: "CAM-01", name: "CAM-01 · North Loading Gate", bit: "11.4 Mbps", hue: 215 },
  { id: "CAM-02", name: "CAM-02 · Dock Ramp 4", bit: "8.7 Mbps", hue: 198 },
  { id: "CAM-03", name: "CAM-03 · Server Hall Aisle", bit: "6.9 Mbps", hue: 230 },
  { id: "CAM-04", name: "CAM-04 · South Perimeter", bit: "9.2 Mbps", hue: 208 }
];

document.addEventListener("DOMContentLoaded", () => {
  let activeCam = CAMS[0];
  let tick = 0;
  let minutes = 868;
  const canvases = [];
  const toast = document.getElementById("nv-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2100);
  }

  function fmtClock(m) {
    const hh = String(Math.floor(m / 60) % 24).padStart(2, "0");
    const mm = String(Math.floor(m % 60)).padStart(2, "0");
    const ss = String(tick % 60).padStart(2, "0");
    return `${hh}:${mm}:${ss} UTC`;
  }

  function buildGrid() {
    const grid = document.getElementById("nv-grid");
    grid.innerHTML = "";
    canvases.length = 0;
    CAMS.forEach((cam, idx) => {
      const box = document.createElement("div");
      box.className = "nv-cam" + (cam.id === activeCam.id ? " active" : "");
      box.innerHTML = `
        <canvas width="560" height="280"></canvas>
        <div class="nv-cam-hud">
          <span class="nv-cam-tag">${cam.name} · ${cam.bit}</span>
          <span class="nv-rec-tag">● REC</span>
        </div>`;
      const cvs = box.querySelector("canvas");
      canvases.push({ cam, cvs, ctx: cvs.getContext("2d"), idx });
      box.addEventListener("click", () => {
        activeCam = cam;
        document.getElementById("nv-sel-cam").textContent = cam.name;
        document.querySelectorAll(".nv-cam").forEach((c) => c.classList.remove("active"));
        box.classList.add("active");
      });
      grid.appendChild(box);
    });
  }

  function drawFrames() {
    tick++;
    const clk = fmtClock(minutes);
    document.getElementById("nv-clock").textContent = clk;
    canvases.forEach(({ cam, cvs, ctx, idx }) => {
      const w = cvs.width;
      const h = cvs.height;
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, `hsl(${cam.hue}, 22%, 11%)`);
      g.addColorStop(1, `hsl(${cam.hue}, 18%, 6%)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Perspective architecture floor lines
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(0, h * 0.45 + i * 24);
        ctx.lineTo(w, h * 0.45 + i * 24);
        ctx.stroke();
      }
      for (let i = 0; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.35);
        ctx.lineTo((w / 6) * i, h);
        ctx.stroke();
      }

      // Simulated motion bounding box
      const bx = 90 + ((tick * (idx + 2) * 3 + idx * 110) % (w - 220));
      const by = 115 + Math.sin(tick * 0.08 + idx) * 18;
      ctx.strokeStyle = "#3B82F6";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(bx, by, 76, 52);
      ctx.fillStyle = "rgba(59,130,246,0.15)";
      ctx.fillRect(bx, by, 76, 52);
      ctx.fillStyle = "#93C5FD";
      ctx.font = "11px monospace";
      ctx.fillText(`OBJ ${(0.88 + (idx * 0.03)).toFixed(2)}`, bx + 4, by - 5);

      ctx.fillStyle = "rgba(241,245,249,0.65)";
      ctx.fillText(`2026-12-14 ${clk}`, 14, h - 12);
    });
  }

  document.querySelectorAll(".nv-lbtn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".nv-lbtn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      const g = document.getElementById("nv-grid");
      g.classList.toggle("grid-2", b.dataset.grid === "2");
      g.classList.toggle("grid-1", b.dataset.grid === "1");
    });
  });

  const scrub = document.getElementById("nv-scrub");
  scrub.addEventListener("input", (e) => {
    minutes = Number(e.target.value);
    document.getElementById("nv-clock").textContent = fmtClock(minutes);
  });

  document.querySelectorAll(".nv-ev").forEach((ev) => {
    ev.addEventListener("click", () => {
      document.querySelectorAll(".nv-ev").forEach((x) => x.classList.remove("active"));
      ev.classList.add("active");
      minutes = Number(ev.dataset.min);
      scrub.value = minutes;
      showToast(`Jumped timeline to ${ev.querySelector("strong").textContent}`);
    });
  });

  document.getElementById("nv-site").addEventListener("change", () => showToast("Switched facility NVR cluster"));

  const modal = document.getElementById("nv-modal");
  document.getElementById("nv-export").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("nv-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("nv-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("Supervisor verification required to download MP4");
  });

  buildGrid();
  drawFrames();
  setInterval(drawFrames, 900);
});
