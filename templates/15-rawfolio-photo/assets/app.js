const PHOTOS = [
  { id: "p1", name: "A7R5_0842.ARW", cat: "exterior", size: "124 MB", exif: "Sony A7R V · 35mm f/1.4 · 1/1250s · ISO 100", picked: true, pal: ["#D6CFC2", "#8FA4A8", "#2B3A42", "#E8DFD1"] },
  { id: "p2", name: "A7R5_0859.ARW", cat: "interior", size: "118 MB", exif: "Sony A7R V · 50mm f/1.2 · 1/320s · ISO 200", picked: true, pal: ["#E5DCCB", "#C5AE8E", "#3B342C", "#F3EDE2"] },
  { id: "p3", name: "A7R5_0874.ARW", cat: "detail", size: "131 MB", exif: "Sony A7R V · 90mm Macro · 1/200s · ISO 160", picked: false, pal: ["#C9D1C8", "#748A73", "#263327", "#EAEFE9"] },
  { id: "p4", name: "A7R5_0901.ARW", cat: "exterior", size: "126 MB", exif: "Sony A7R V · 24mm f/2.8 · 1/2000s · ISO 100", picked: false, pal: ["#CED8E0", "#6B8299", "#1E2B38", "#EDF2F7"] },
  { id: "p5", name: "A7R5_0918.ARW", cat: "interior", size: "115 MB", exif: "Sony A7R V · 35mm f/2.0 · 1/160s · ISO 400", picked: false, pal: ["#DFCFC4", "#A4816C", "#2F231C", "#F5ECE6"] },
  { id: "p6", name: "A7R5_0944.ARW", cat: "detail", size: "122 MB", exif: "Sony A7R V · 50mm f/2.8 · 1/500s · ISO 100", picked: false, pal: ["#D4D4D8", "#71717A", "#27272A", "#F4F4F5"] }
];

function buildSceneSvg(p, idx) {
  const [sky, mid, dark, light] = p.pal;
  const sunX = 110 + (idx * 65) % 240;
  return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="g_${p.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${light}"/><stop offset="100%" stop-color="${sky}"/></linearGradient></defs>
    <rect width="400" height="300" fill="url(#g_${p.id})"/>
    <circle cx="${sunX}" cy="78" r="28" fill="#FFFFFF" opacity="0.65"/>
    <path d="M0 195 Q110 ${145 + idx * 7} 220 185 T400 175 L400 300 L0 300 Z" fill="${mid}" opacity="0.85"/>
    <rect x="${56 + idx * 14}" y="118" width="142" height="114" fill="${dark}" opacity="0.9"/>
    <rect x="${74 + idx * 14}" y="136" width="52" height="72" fill="${light}" opacity="0.72"/>
    <rect x="${136 + idx * 14}" y="136" width="44" height="72" fill="${sky}" opacity="0.5"/>
    <line x1="0" y1="232" x2="400" y2="232" stroke="${dark}" stroke-width="2" opacity="0.45"/>
  </svg>`;
}

document.addEventListener("DOMContentLoaded", () => {
  let cat = "all";
  let onlyPicks = false;
  let activePhoto = PHOTOS[0];
  const toast = document.getElementById("rf-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2100);
  }

  function updatePickCount() {
    document.getElementById("rf-pick-cnt").textContent = String(PHOTOS.filter((p) => p.picked).length);
  }

  function openLightbox(p, idx) {
    activePhoto = p;
    document.getElementById("rf-lb-name").textContent = `${p.name} · ${p.size}`;
    document.getElementById("rf-lb-stage").innerHTML = buildSceneSvg(p, idx);
    document.getElementById("rf-lb-exif").textContent = p.exif;
    document.getElementById("rf-lb-pick").textContent = p.picked ? "★ Selected" : "☆ Mark Select";
    document.getElementById("rf-lb").classList.add("open");
  }

  function renderGrid() {
    const grid = document.getElementById("rf-grid");
    grid.innerHTML = "";
    const list = PHOTOS.filter((p) => (cat === "all" || p.cat === cat) && (!onlyPicks || p.picked));
    list.forEach((p, idx) => {
      const card = document.createElement("article");
      card.className = "rf-card";
      card.innerHTML = `
        <div class="rf-art">${buildSceneSvg(p, idx)}</div>
        <div class="rf-card-foot">
          <div><div class="rf-fname">${p.name}</div><div class="rf-fmeta">${p.size} · 16-bit RAW</div></div>
          <button class="rf-pick ${p.picked ? "picked" : ""}" type="button">${p.picked ? "★ Select" : "Select"}</button>
        </div>`;
      card.querySelector(".rf-art").addEventListener("click", () => openLightbox(p, idx));
      card.querySelector(".rf-pick").addEventListener("click", () => {
        p.picked = !p.picked;
        updatePickCount();
        renderGrid();
      });
      grid.appendChild(card);
    });
  }

  document.querySelectorAll(".rf-cat").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".rf-cat").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      cat = b.dataset.cat;
      renderGrid();
    });
  });

  document.getElementById("rf-filter-picks").addEventListener("click", (e) => {
    onlyPicks = !onlyPicks;
    e.currentTarget.classList.toggle("active", onlyPicks);
    renderGrid();
  });

  document.getElementById("rf-lb-pick").addEventListener("click", () => {
    activePhoto.picked = !activePhoto.picked;
    document.getElementById("rf-lb-pick").textContent = activePhoto.picked ? "★ Selected" : "☆ Mark Select";
    updatePickCount();
    renderGrid();
  });

  const lb = document.getElementById("rf-lb");
  document.getElementById("rf-lb-close").addEventListener("click", () => lb.classList.remove("open"));
  lb.addEventListener("click", (e) => { if (e.target === lb) lb.classList.remove("open"); });

  const modal = document.getElementById("rf-modal");
  document.getElementById("rf-dl-btn").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("rf-mclose").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("rf-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("Invalid delivery PIN — please verify with studio producer");
  });

  updatePickCount();
  renderGrid();
});
