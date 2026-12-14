const CHANS = {
  prod: { tag: "CHANNEL · PRODUCTION", title: "Depot #4418 — Patch v2.14.3-rc2", full: "52.4 GB", delta: "3.18 GB", saved: "93.9%", baseUsers: 23000 },
  beta: { tag: "CHANNEL · PUBLIC BETA", title: "Depot #4431 — Patch v2.15.0-beta4", full: "54.1 GB", delta: "6.42 GB", saved: "88.1%", baseUsers: 8400 },
  canary: { tag: "CHANNEL · CANARY QA", title: "Depot #4440 — Nightly Build #904", full: "54.8 GB", delta: "1.92 GB", saved: "96.5%", baseUsers: 1200 }
};

const POPS = [
  { name: "Frankfurt (DE-FRA)", hit: 99.4, gbps: "34.2 Gbps", rtt: "11 ms" },
  { name: "Stockholm (SE-STO)", hit: 98.9, gbps: "22.8 Gbps", rtt: "14 ms" },
  { name: "Amsterdam (NL-AMS)", hit: 99.1, gbps: "28.6 Gbps", rtt: "12 ms" },
  { name: "Warsaw (PL-WAW)", hit: 97.8, gbps: "15.4 Gbps", rtt: "19 ms" },
  { name: "Helsinki (FI-HEL)", hit: 98.6, gbps: "12.9 Gbps", rtt: "16 ms" },
  { name: "London (UK-LON)", hit: 99.2, gbps: "19.7 Gbps", rtt: "18 ms" }
];

document.addEventListener("DOMContentLoaded", () => {
  let chKey = "prod";
  const slider = document.getElementById("gp-roll-slider");
  const toast = document.getElementById("gp-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function renderPops() {
    const host = document.getElementById("gp-pops");
    host.innerHTML = "";
    POPS.forEach((p) => {
      const card = document.createElement("div");
      card.className = "gp-pop";
      card.innerHTML = `
        <div class="gp-pop-top"><strong>${p.name}</strong><span>${p.hit}% HIT</span></div>
        <div class="gp-bar-bg"><div class="gp-bar-fill" style="width:${p.hit}%"></div></div>
        <div class="gp-pop-sub"><span>Egress: ${p.gbps}</span><span>RTT: ${p.rtt}</span></div>`;
      host.appendChild(card);
    });
  }

  function updateRollout() {
    const pct = Number(slider.value);
    const ch = CHANS[chKey];
    document.getElementById("gp-roll-val").textContent = `${pct}%`;
    const users = Math.round((ch.baseUsers * pct) / 100);
    const gbps = Math.max(4, Math.round(users * 0.0079));
    document.getElementById("gp-conc").textContent = users.toLocaleString("en-US");
    document.getElementById("gp-egress").textContent = `${gbps} Gbps`;
  }

  function applyChannel(key) {
    chKey = key;
    const ch = CHANS[key];
    document.getElementById("gp-chan-tag").textContent = ch.tag;
    document.getElementById("gp-build-title").textContent = ch.title;
    document.getElementById("gp-full").textContent = ch.full;
    document.getElementById("gp-delta").textContent = ch.delta;
    document.getElementById("gp-saved").textContent = ch.saved;
    updateRollout();
  }

  document.querySelectorAll(".gp-ch").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".gp-ch").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      applyChannel(b.dataset.ch);
      showToast(`Switched to ${b.textContent}`);
    });
  });

  slider.addEventListener("input", updateRollout);

  const modal = document.getElementById("gp-modal");
  document.getElementById("gp-purge").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("gp-push").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("gp-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("gp-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("Release token invalid — hardware key required");
  });

  renderPops();
  applyChannel("prod");
});
