const MODS = [
  {
    id: "m1", title: "Nordic Foliage 8K PBR", cat: "textures", size: "3.42 GB", dls: 418200, updated: "2h ago",
    grad: "linear-gradient(135deg,#065F46,#0F172A)", tag: "8K Textures",
    desc: "Photoscanned boreal pine, moss, wet granite, and snow displacement packs for Unreal Engine 5.4+.",
    files: [
      { ver: "v3.2.0 (8K EXR Pack)", size: "3.42 GB", sha: "9f31c8a2" },
      { ver: "v3.2.0 (4K Optimized)", size: "1.18 GB", sha: "7b20e4d1" }
    ]
  },
  {
    id: "m2", title: "Volumetric Horizon Shaders", cat: "shaders", size: "248 MB", dls: 892100, updated: "6h ago",
    grad: "linear-gradient(135deg,#4F46E5,#1E1B4B)", tag: "Shaders",
    desc: "Physically based raymarched clouds, glacial fog scattering, and dynamic aurora presets.",
    files: [
      { ver: "v4.8.1 Stable", size: "248 MB", sha: "4a88f10c" },
      { ver: "v4.7.9 Legacy", size: "231 MB", sha: "1c04d29e" }
    ]
  },
  {
    id: "m3", title: "Archipelago Open World Map", cat: "maps", size: "4.85 GB", dls: 274500, updated: "1d ago",
    grad: "linear-gradient(135deg,#0369A1,#0F172A)", tag: "World Map",
    desc: "16x16 km coastal terrain with 14 handcrafted harbor towns, modular railways, and night lighting.",
    files: [
      { ver: "v2.1 Full Archive", size: "4.85 GB", sha: "c519a01b" },
      { ver: "v2.1 Patch Only", size: "612 MB", sha: "d803b22a" }
    ]
  },
  {
    id: "m4", title: "Tactical Audio Overhaul", cat: "overhauls", size: "1.64 GB", dls: 531900, updated: "2d ago",
    grad: "linear-gradient(135deg,#BE123C,#271022)", tag: "Audio Pack",
    desc: "1,400 lossless 96kHz environmental Foley, weather, and spatial reverb convolution impulses.",
    files: [
      { ver: "v1.9 Lossless WAV", size: "1.64 GB", sha: "e210f44a" }
    ]
  },
  {
    id: "m5", title: "Cyber Industrial Kitbash", cat: "maps", size: "2.91 GB", dls: 198400, updated: "3d ago",
    grad: "linear-gradient(135deg,#B45309,#1C1917)", tag: "3D Kitbash",
    desc: "320 modular factory pipes, cranes, walkways, and weathered decals ready for Unity & Godot.",
    files: [
      { ver: "v2.0 GLB + FBX", size: "2.91 GB", sha: "881b21f0" }
    ]
  },
  {
    id: "m6", title: "True Water Caustics Pack", cat: "shaders", size: "412 MB", dls: 615300, updated: "5d ago",
    grad: "linear-gradient(135deg,#0E7490,#082F49)", tag: "Shaders",
    desc: "Real-time FFT ocean simulation with foam masks, shoreline refraction, and underwater godrays.",
    files: [
      { ver: "v2.6.4", size: "412 MB", sha: "33f7a901" }
    ]
  }
];

document.addEventListener("DOMContentLoaded", () => {
  let cat = "all";
  let query = "";
  let sort = "dls";
  const saved = new Set();

  const grid = document.getElementById("mod-grid");
  const countEl = document.getElementById("mod-count");
  const modal = document.getElementById("mod-modal");
  const toast = document.getElementById("toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function openMod(mod) {
    document.getElementById("mm-title").textContent = mod.title;
    document.getElementById("mm-desc").textContent = mod.desc;
    const list = document.getElementById("mm-files");
    list.innerHTML = "";
    mod.files.forEach((f) => {
      const row = document.createElement("div");
      row.className = "rel-row";
      row.innerHTML =
        `<div><strong>${f.ver}</strong><div class="rel-meta">${f.size} &middot; SHA256:${f.sha}...</div></div>` +
        `<button class="btn btn-dl" style="flex:0 0 auto;padding:7px 14px;" type="button">Download</button>`;
      row.querySelector("button").addEventListener("click", () => {
        showToast("Mirror queue busy for guest sessions — sign in for full-speed CDN download.");
      });
      list.appendChild(row);
    });
    modal.classList.add("open");
  }

  function render() {
    let items = MODS.filter((m) => (cat === "all" || m.cat === cat) && (!query || (m.title + m.desc).toLowerCase().includes(query)));
    if (sort === "dls") items.sort((a, b) => b.dls - a.dls);
    if (sort === "name") items.sort((a, b) => a.title.localeCompare(b.title));

    countEl.textContent = `Showing ${items.length} packages`;
    grid.innerHTML = "";
    items.forEach((m) => {
      const card = document.createElement("article");
      card.className = "mod-card";
      const isSaved = saved.has(m.id);
      card.innerHTML =
        `<div class="banner" style="background:${m.grad};"><span class="b-pill">${m.tag}</span><span class="b-pill">${m.size}</span></div>` +
        `<div class="mod-body">` +
        `<div class="mod-title">${m.title}</div>` +
        `<p class="mod-desc">${m.desc}</p>` +
        `<div class="mod-stats"><span>${(m.dls / 1000).toFixed(1)}k downloads</span><span>Updated ${m.updated}</span></div>` +
        `<div class="mod-foot"><button class="btn btn-dl act-open" type="button">Files (${m.files.length})</button><button class="btn act-save ${isSaved ? "saved" : ""}" type="button">${isSaved ? "Saved" : "Save"}</button></div>` +
        `</div>`;
      card.querySelector(".act-open").addEventListener("click", () => openMod(m));
      card.querySelector(".act-save").addEventListener("click", () => {
        if (saved.has(m.id)) { saved.delete(m.id); showToast("Removed from collection"); }
        else { saved.add(m.id); showToast(`Saved ${m.title}`); }
        render();
      });
      grid.appendChild(card);
    });
  }

  document.querySelectorAll(".cat-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".cat-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      cat = b.dataset.cat;
      render();
    });
  });

  document.getElementById("mod-search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); render(); });
  document.getElementById("mod-sort").addEventListener("change", (e) => { sort = e.target.value; render(); });
  document.getElementById("mm-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("upload-mod").addEventListener("click", () => showToast("Creator sign-in required to publish packages"));

  render();
});
