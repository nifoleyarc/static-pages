const PARTS = [
  { id: "housing", name: "Outer_Casing_Al7075", size: "640 MB", on: true, box: [-1.2, -0.7, -0.7, 1.2, 0.7, 0.7], color: "#CBD5E1" },
  { id: "rotor", name: "Impeller_Rotor_Ti64", size: "512 MB", on: true, box: [-0.65, -0.95, -0.65, 0.65, 0.95, 0.65], color: "#DC2626" },
  { id: "flange", name: "Intake_Flange_M12", size: "388 MB", on: true, box: [-1.45, -0.35, -0.35, 1.45, 0.35, 0.35], color: "#64748B" },
  { id: "mount", name: "Base_Bracket_CNC", size: "300 MB", on: true, box: [-0.95, -1.05, -0.95, 0.95, -0.65, 0.95], color: "#334155" }
];

document.addEventListener("DOMContentLoaded", () => {
  let rotY = 0.65;
  let rotX = 0.42;
  let mode = "shaded";
  let autoSpin = true;
  let cutPct = 100;
  let drag = false;
  let lx = 0;
  let ly = 0;

  const cvs = document.getElementById("cb-cvs");
  const ctx = cvs.getContext("2d");
  const toast = document.getElementById("cb-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2100);
  }

  function project(x, y, z, w, h) {
    const cy = Math.cos(rotY), sy = Math.sin(rotY);
    const cx = Math.cos(rotX), sx = Math.sin(rotX);
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    const y2 = y * cx - z1 * sx;
    const z2 = y * sx + z1 * cx;
    const dist = 5.2 / (5.2 - z2);
    const sc = Math.min(w, h) * 0.22 * dist;
    return [w / 2 + x1 * sc, h / 2 - y2 * sc, z2];
  }

  function drawBox(b, color, w, h) {
    const [x0, y0, z0, x1, y1Raw, z1] = b;
    const maxY = -1.1 + (cutPct / 100) * 2.3;
    const y1 = Math.min(y1Raw, maxY);
    if (y1 <= y0) return;

    const verts = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ].map(([x, y, z]) => project(x, y, z, w, h));

    const faces = [
      [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
      [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]
    ];

    faces.sort((a, bF) => {
      const za = a.reduce((s, i) => s + verts[i][2], 0);
      const zb = bF.reduce((s, i) => s + verts[i][2], 0);
      return za - zb;
    });

    faces.forEach((f, fi) => {
      ctx.beginPath();
      f.forEach((vi, idx) => {
        if (idx === 0) ctx.moveTo(verts[vi][0], verts[vi][1]);
        else ctx.lineTo(verts[vi][0], verts[vi][1]);
      });
      ctx.closePath();

      if (mode === "shaded") {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.72 + (fi % 3) * 0.09;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#1E293B";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (mode === "xray") {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.2;
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = "#14171F";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    });
  }

  function render() {
    const w = cvs.width;
    const h = cvs.height;
    ctx.clearRect(0, 0, w, h);

    // CAD engineering floor grid
    ctx.strokeStyle = "rgba(92, 100, 117, 0.16)";
    ctx.lineWidth = 1;
    for (let g = -2; g <= 2; g += 0.5) {
      const a = project(g, -1.1, -2, w, h);
      const b = project(g, -1.1, 2, w, h);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      const c = project(-2, -1.1, g, w, h);
      const d = project(2, -1.1, g, w, h);
      ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
    }

    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#DC2626";
    PARTS.forEach((p, idx) => {
      if (!p.on) return;
      drawBox(p.box, idx === 1 ? accent : p.color, w, h);
    });
  }

  function renderParts() {
    const list = document.getElementById("cb-parts");
    list.innerHTML = "";
    PARTS.forEach((p) => {
      const el = document.createElement("div");
      el.className = "cb-part" + (p.on ? "" : " off");
      el.innerHTML = `<div><strong>${p.name}</strong><span>${p.size}</span></div><span class="cb-eye">${p.on ? "SHOW" : "HIDE"}</span>`;
      el.addEventListener("click", () => {
        p.on = !p.on;
        renderParts();
        render();
      });
      list.appendChild(el);
    });
  }

  cvs.addEventListener("mousedown", (e) => { drag = true; autoSpin = false; document.getElementById("cb-spin").classList.remove("active"); lx = e.clientX; ly = e.clientY; });
  window.addEventListener("mouseup", () => { drag = false; });
  window.addEventListener("mousemove", (e) => {
    if (!drag) return;
    rotY += (e.clientX - lx) * 0.01;
    rotX = Math.max(-1.2, Math.min(1.2, rotX + (e.clientY - ly) * 0.01));
    lx = e.clientX;
    ly = e.clientY;
    render();
  });

  document.querySelectorAll(".cb-mbtn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".cb-mbtn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      mode = b.dataset.mode;
      render();
    });
  });

  document.querySelectorAll(".cb-vbtn[data-view]").forEach((b) => {
    b.addEventListener("click", () => {
      autoSpin = false;
      document.getElementById("cb-spin").classList.remove("active");
      if (b.dataset.view === "iso") { rotY = 0.72; rotX = 0.45; }
      if (b.dataset.view === "front") { rotY = 0; rotX = 0.05; }
      if (b.dataset.view === "top") { rotY = 0; rotX = 1.2; }
      render();
    });
  });

  document.getElementById("cb-spin").addEventListener("click", (e) => {
    autoSpin = !autoSpin;
    e.target.classList.toggle("active", autoSpin);
  });

  document.getElementById("cb-cut").addEventListener("input", (e) => {
    cutPct = Number(e.target.value);
    document.getElementById("cb-cut-val").textContent = `${cutPct}%`;
    render();
  });

  const modal = document.getElementById("cb-modal");
  document.getElementById("cb-dl").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("cb-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("cb-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("CAD export request submitted for workspace approval");
  });

  renderParts();
  render();
  setInterval(() => {
    if (!autoSpin) return;
    rotY += 0.015;
    render();
  }, 45);
});
