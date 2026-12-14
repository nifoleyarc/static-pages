const LAYER_INFO = {
  rgb: { label: "TrueColor RGB · Cloud Cover 2.1%", bg: "#0B1D2C", c1: "#1D4D4F", c2: "#2E6F5E", line: "rgba(52, 211, 153, 0.24)" },
  ndvi: { label: "NIR Vegetation (NDVI) · Index 0.74", bg: "#121024", c1: "#059669", c2: "#84CC16", line: "rgba(163, 230, 53, 0.26)" },
  lidar: { label: "LiDAR Elevation DEM · 0.5m Hillshade", bg: "#0D131D", c1: "#334155", c2: "#64748B", line: "rgba(148, 163, 184, 0.30)" },
  sar: { label: "SAR Radar Backscatter · VV/VH Dual-Pol", bg: "#090E17", c1: "#1E3A5F", c2: "#0284C7", line: "rgba(56, 189, 248, 0.28)" }
};

document.addEventListener("DOMContentLoaded", () => {
  let layer = "rgb";
  let zoom = 11;
  let ox = 0;
  let oy = 0;
  let dragging = false;
  let lx = 0;
  let ly = 0;

  const canvas = document.getElementById("gt-map");
  const ctx = canvas.getContext("2d");
  const toast = document.getElementById("gt-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2100);
  }

  function updateHud() {
    const lat = (59.3293 - oy * 0.0004).toFixed(4);
    const lon = (18.0686 + ox * 0.0006).toFixed(4);
    document.getElementById("gt-coord").textContent = `${lat}° N, ${lon}° E · Z${zoom}`;
    document.getElementById("gt-layer-badge").textContent = LAYER_INFO[layer].label;
    document.getElementById("gt-xyz").textContent = `https://${location.host || "tiles.local"}/v3/${layer}/{z}/{x}/{y}.webp?cog=1`;
  }

  function drawMap() {
    const w = canvas.width;
    const h = canvas.height;
    const cfg = LAYER_INFO[layer];
    ctx.fillStyle = cfg.bg;
    ctx.fillRect(0, 0, w, h);

    const scale = 0.65 + (zoom - 8) * 0.14;
    ctx.save();
    ctx.translate(w / 2 + ox, h / 2 + oy);
    ctx.scale(scale, scale);

    // Topographic contour blobs
    for (let r = 0; r < 14; r++) {
      ctx.beginPath();
      const cx = Math.sin(r * 1.9) * 320;
      const cy = Math.cos(r * 1.3) * 210;
      const rad = 75 + (r % 5) * 42;
      for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.25) {
        const wobble = rad + Math.sin(a * 3 + r) * 18 + Math.cos(a * 5 - r) * 9;
        const px = cx + Math.cos(a) * wobble;
        const py = cy + Math.sin(a) * wobble * 0.72;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = r % 2 === 0 ? cfg.c1 : cfg.c2;
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = cfg.line;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Tile grid overlay
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(140, 162, 189, 0.14)";
    ctx.lineWidth = 1;
    for (let x = -700; x <= 700; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, -500);
      ctx.lineTo(x, 500);
      ctx.stroke();
    }
    for (let y = -500; y <= 500; y += 128) {
      ctx.beginPath();
      ctx.moveTo(-700, y);
      ctx.lineTo(700, y);
      ctx.stroke();
    }

    // Active AOI selection rectangle
    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(-180, -110, 360, 220);
    ctx.setLineDash([]);
    ctx.restore();
    updateHud();
  }

  canvas.addEventListener("mousedown", (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener("mouseup", () => { dragging = false; });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    ox += e.clientX - lx;
    oy += e.clientY - ly;
    lx = e.clientX;
    ly = e.clientY;
    drawMap();
  });

  document.getElementById("gt-zin").addEventListener("click", () => { zoom = Math.min(16, zoom + 1); drawMap(); });
  document.getElementById("gt-zout").addEventListener("click", () => { zoom = Math.max(8, zoom - 1); drawMap(); });
  document.getElementById("gt-zreset").addEventListener("click", () => { zoom = 11; ox = 0; oy = 0; drawMap(); });

  document.querySelectorAll(".gt-layer").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".gt-layer").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      layer = btn.dataset.layer;
      drawMap();
    });
  });

  document.querySelectorAll(".gt-res").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".gt-res").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("gt-export-btn").textContent = `Export GeoTIFF (${btn.dataset.gb} GB)`;
    });
  });

  document.getElementById("gt-copy-xyz").addEventListener("click", () => {
    navigator.clipboard?.writeText(document.getElementById("gt-xyz").textContent).catch(() => {});
    showToast("XYZ tile template copied");
  });

  const modal = document.getElementById("gt-modal");
  document.getElementById("gt-export-btn").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("gt-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("gt-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("AOI raster export queued — download link requires valid GIS key");
  });

  drawMap();
});
