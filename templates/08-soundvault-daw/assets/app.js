const STEMS = [
  { id: "drums", name: "01_Drums_Bus_Analog.wav", size: "642 MB", vol: 88, solo: false, mute: false, color: "#F59E0B" },
  { id: "bass", name: "02_Sub_Moog_Mono.wav", size: "418 MB", vol: 82, solo: false, mute: false, color: "#EA580C" },
  { id: "synths", name: "03_Prophet_Pads_Wide.wav", size: "894 MB", vol: 76, solo: false, mute: false, color: "#10B981" },
  { id: "vox", name: "04_Lead_Vox_Dry_96k.wav", size: "528 MB", vol: 91, solo: false, mute: false, color: "#38BDF8" },
  { id: "fx", name: "05_Tape_FX_Ambience.wav", size: "1.36 GB", vol: 68, solo: false, mute: false, color: "#A78BFA" }
];

document.addEventListener("DOMContentLoaded", () => {
  let playing = false;
  let progress = 0.29;
  const bars = Array.from({ length: 120 }, (_, i) => 0.22 + Math.abs(Math.sin(i * 0.21) * Math.cos(i * 0.07)) * 0.72);

  const canvas = document.getElementById("sv-wave");
  const ctx = canvas.getContext("2d");
  const playBtn = document.getElementById("sv-play");
  const toast = document.getElementById("sv-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function drawWave() {
    const w = canvas.width;
    const h = canvas.height;
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent-hi").trim() || "#F59E0B";
    ctx.clearRect(0, 0, w, h);
    const barW = w / bars.length;
    const activeFactor = STEMS.some((s) => s.solo) ? 0.85 : 1.0;

    bars.forEach((amp, i) => {
      const pct = i / bars.length;
      const bh = Math.max(8, amp * activeFactor * (h - 24));
      const x = i * barW + 1.5;
      const y = (h - bh) / 2;
      ctx.fillStyle = pct <= progress ? accent : "rgba(163, 152, 140, 0.28)";
      ctx.fillRect(x, y, Math.max(2, barW - 3), bh);
    });

    const totalSec = 248;
    const sec = progress * totalSec;
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(Math.floor(sec % 60)).padStart(2, "0");
    const d = Math.floor((sec % 1) * 10);
    document.getElementById("sv-time").textContent = `${m}:${s}.${d}`;
  }

  function renderStems() {
    const host = document.getElementById("sv-stems");
    host.innerHTML = "";
    const anySolo = STEMS.some((s) => s.solo);
    STEMS.forEach((st) => {
      const silenced = st.mute || (anySolo && !st.solo);
      const row = document.createElement("div");
      row.className = "sv-stem" + (silenced ? " muted" : "");
      const db = ((st.vol - 85) * 0.35).toFixed(1);
      row.innerHTML = `
        <div class="sv-stem-meta"><strong>${st.name}</strong><span>96kHz/24-bit · ${st.size}</span></div>
        <div class="sv-sm-group">
          <button class="sv-pill-btn ${st.solo ? "solo-on" : ""}" data-act="solo" type="button">S</button>
          <button class="sv-pill-btn ${st.mute ? "mute-on" : ""}" data-act="mute" type="button">M</button>
        </div>
        <input class="sv-slider" type="range" min="0" max="100" value="${st.vol}" aria-label="${st.name} volume">
        <span class="sv-db">${db > 0 ? "+" + db : db} dB</span>
        <button class="sv-dl-one" type="button">WAV ↓</button>`;

      row.querySelector('[data-act="solo"]').addEventListener("click", () => {
        st.solo = !st.solo;
        if (st.solo) st.mute = false;
        renderStems();
        drawWave();
      });
      row.querySelector('[data-act="mute"]').addEventListener("click", () => {
        st.mute = !st.mute;
        if (st.mute) st.solo = false;
        renderStems();
        drawWave();
      });
      row.querySelector(".sv-slider").addEventListener("input", (e) => {
        st.vol = Number(e.target.value);
        const ndb = ((st.vol - 85) * 0.35).toFixed(1);
        row.querySelector(".sv-db").textContent = `${ndb > 0 ? "+" + ndb : ndb} dB`;
      });
      row.querySelector(".sv-dl-one").addEventListener("click", () => {
        document.getElementById("sv-modal").classList.add("open");
      });
      host.appendChild(row);
    });
  }

  playBtn.addEventListener("click", () => {
    playing = !playing;
    playBtn.textContent = playing ? "❚❚" : "▶";
  });

  canvas.addEventListener("click", (e) => {
    const r = canvas.getBoundingClientRect();
    progress = Math.min(0.99, Math.max(0, (e.clientX - r.left) / r.width));
    drawWave();
  });

  document.querySelectorAll(".sv-ab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".sv-ab-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      const mode = b.dataset.mode;
      document.getElementById("sv-lufs").textContent = mode === "master" ? "-13.8 LUFS" : mode === "pre" ? "-18.4 LUFS" : "-18.0 LUFS";
      showToast(`Monitoring: ${b.textContent}`);
    });
  });

  document.getElementById("sv-reset").addEventListener("click", () => {
    STEMS.forEach((s) => { s.solo = false; s.mute = false; s.vol = 82; });
    renderStems();
    drawWave();
    showToast("Stem mix reset to unity");
  });

  const modal = document.getElementById("sv-modal");
  document.getElementById("sv-dl-all").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("sv-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("sv-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("Passcode verification failed — contact mastering engineer");
  });

  setInterval(() => {
    if (!playing) return;
    progress = (progress + 0.004) % 1;
    drawWave();
  }, 120);

  renderStems();
  drawWave();
});
