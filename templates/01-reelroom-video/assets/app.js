const ASSETS = [
  {
    id: "shot1",
    title: "01_Main_Campaign_Cut_v3.mov",
    dur: 88,
    codec: "ProRes 422 HQ",
    res: "3840x2160 / 24fps",
    size: "18.4 GB",
    bitrate: "742 Mbps",
    grad: "radial-gradient(circle at 28% 35%, #342566 0%, #121420 55%, #07080C 100%)",
    notes: [
      { author: "M. Lindqvist", tc: 12, color: "#F59E0B", text: "Hold the aerial reveal 12 frames longer before title fade." },
      { author: "A. Kowalski", tc: 34, color: "#7C5CFF", text: "Color grade looks balanced on OLED reference monitor." },
      { author: "E. Rossi", tc: 61, color: "#F43F5E", text: "Check stereo mix peak on the transition hit at 01:01." }
    ]
  },
  {
    id: "shot2",
    title: "02_Studio_B_Roll_4K_RAW.mov",
    dur: 124,
    codec: "ARRIRAW LogC4",
    res: "4608x3164 / 25fps",
    size: "42.1 GB",
    bitrate: "1.24 Gbps",
    grad: "radial-gradient(circle at 70% 30%, #1F3E59 0%, #101722 56%, #07090D 100%)",
    notes: [
      { author: "A. Kowalski", tc: 28, color: "#22C55E", text: "Approved for master conform — clean focus pull." },
      { author: "M. Lindqvist", tc: 84, color: "#F59E0B", text: "Stabilize slight micro-jitter on dolly stop." }
    ]
  },
  {
    id: "shot3",
    title: "03_Product_Macro_Grade.mp4",
    dur: 46,
    codec: "H.265 10-bit",
    res: "3840x2160 / 60fps",
    size: "4.6 GB",
    bitrate: "110 Mbps",
    grad: "radial-gradient(circle at 50% 40%, #4C1D3D 0%, #17121E 56%, #08080C 100%)",
    notes: [
      { author: "E. Rossi", tc: 19, color: "#7C5CFF", text: "Highlight roll-off on brushed aluminum looks sharp." }
    ]
  },
  {
    id: "shot4",
    title: "04_Broadcast_Master_Mix.wav",
    dur: 88,
    codec: "PCM 48kHz / 24-bit",
    res: "5.1 Surround",
    size: "1.9 GB",
    bitrate: "6.9 Mbps",
    grad: "radial-gradient(circle at 35% 65%, #164E46 0%, #0E1719 56%, #07090B 100%)",
    notes: [
      { author: "E. Rossi", tc: 44, color: "#22C55E", text: "EBU R128 loudness verified at -23.0 LUFS." }
    ]
  }
];

document.addEventListener("DOMContentLoaded", () => {
  let current = ASSETS[0];
  let curTime = 21;
  let playing = false;
  let timer = null;

  const viewport = document.getElementById("viewport");
  const titleEl = document.getElementById("hud-title");
  const fillEl = document.getElementById("tl-fill");
  const trackEl = document.getElementById("tl-track");
  const tcNow = document.getElementById("tc-now");
  const tcTotal = document.getElementById("tc-total");
  const playBtn = document.getElementById("play-btn");
  const centerPlay = document.getElementById("center-play");
  const notesBody = document.getElementById("notes-body");
  const noteCount = document.getElementById("note-count");
  const waveBars = document.getElementById("wave-bars");
  const toast = document.getElementById("toast");

  for (let i = 0; i < 48; i++) {
    const s = document.createElement("span");
    s.style.height = (18 + Math.round(Math.abs(Math.sin(i * 0.45)) * 75)) + "%";
    waveBars.appendChild(s);
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function fmt(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(Math.floor(sec % 60)).padStart(2, "0");
    const f = String(Math.floor((sec % 1) * 24)).padStart(2, "0");
    return `00:${m}:${s}:${f}`;
  }

  function updateProgress() {
    const pct = Math.min(100, Math.max(0, (curTime / current.dur) * 100));
    fillEl.style.width = pct + "%";
    tcNow.textContent = fmt(curTime);
    tcTotal.textContent = fmt(current.dur);
  }

  function renderAsset(asset) {
    current = asset;
    curTime = Math.min(curTime, asset.dur - 1);
    viewport.style.background = asset.grad;
    titleEl.textContent = asset.title;
    document.getElementById("sp-codec").textContent = asset.codec;
    document.getElementById("sp-res").textContent = asset.res;
    document.getElementById("sp-size").textContent = asset.size;
    document.getElementById("sp-bit").textContent = asset.bitrate;
    document.getElementById("dl-btn").textContent = `Download Master (${asset.size})`;

    trackEl.querySelectorAll(".marker").forEach((m) => m.remove());
    notesBody.innerHTML = "";
    noteCount.textContent = `Notes (${asset.notes.length})`;

    asset.notes.forEach((n) => {
      const m = document.createElement("div");
      m.className = "marker";
      m.style.left = (n.tc / asset.dur) * 100 + "%";
      m.style.background = n.color;
      m.title = `${n.author}: ${n.text}`;
      m.addEventListener("click", (e) => {
        e.stopPropagation();
        curTime = n.tc;
        updateProgress();
        showToast(`Jumped to ${fmt(n.tc)}`);
      });
      trackEl.appendChild(m);

      const card = document.createElement("div");
      card.className = "note";
      card.innerHTML = `<div class="note-top"><strong>${n.author}</strong><span class="note-tc">${fmt(n.tc)}</span></div><p>${n.text}</p>`;
      card.addEventListener("click", () => {
        curTime = n.tc;
        updateProgress();
      });
      notesBody.appendChild(card);
    });

    updateProgress();
  }

  function togglePlay() {
    playing = !playing;
    playBtn.textContent = playing ? "Pause" : "Play";
    centerPlay.classList.toggle("playing", playing);
    if (playing) {
      timer = setInterval(() => {
        curTime += 0.25;
        if (curTime >= current.dur) curTime = 0;
        updateProgress();
        waveBars.querySelectorAll("span").forEach((b, idx) => {
          b.style.height = (15 + Math.round(Math.abs(Math.sin(curTime * 3 + idx * 0.5)) * 80)) + "%";
        });
      }, 250);
    } else {
      clearInterval(timer);
    }
  }

  playBtn.addEventListener("click", togglePlay);
  centerPlay.addEventListener("click", togglePlay);

  document.getElementById("tl-wrap").addEventListener("click", (e) => {
    const r = trackEl.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    curTime = ratio * current.dur;
    updateProgress();
  });

  document.querySelectorAll(".asset-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".asset-card").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const found = ASSETS.find((a) => a.id === btn.dataset.id);
      if (found) renderAsset(found);
    });
  });

  document.querySelectorAll(".vpill").forEach((vp) => {
    vp.addEventListener("click", () => {
      document.querySelectorAll(".vpill").forEach((x) => x.classList.remove("active"));
      vp.classList.add("active");
      showToast(`Switched preview to ${vp.textContent}`);
    });
  });

  document.getElementById("quality").addEventListener("change", (e) => {
    showToast(`Stream proxy set to ${e.target.value}`);
  });

  const cForm = document.getElementById("comment-form");
  const cInput = document.getElementById("comment-input");
  cForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = cInput.value.trim();
    if (!val) return;
    current.notes.unshift({ author: "Guest Reviewer", tc: Math.floor(curTime), color: "#7C5CFF", text: val });
    cInput.value = "";
    renderAsset(current);
    showToast("Timestamp note added to local draft");
  });

  const modal = document.getElementById("auth-modal");
  const modalTitle = document.getElementById("modal-title");
  const modalErr = document.getElementById("modal-err");
  function openModal(title) {
    modalTitle.textContent = title;
    modalErr.textContent = "";
    modal.classList.add("open");
  }
  document.getElementById("dl-btn").addEventListener("click", () => openModal("Sign in to download master file"));
  document.getElementById("share-btn").addEventListener("click", () => {
    if (navigator.clipboard) navigator.clipboard.writeText(location.href).catch(() => {});
    showToast("Review link copied to clipboard");
  });
  document.getElementById("signin-btn").addEventListener("click", () => openModal("Team Sign In"));
  document.getElementById("modal-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });

  document.getElementById("auth-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modalErr.textContent = "Verifying workspace session...";
    setTimeout(() => {
      modalErr.textContent = "Access denied: account not assigned to project NRD-2026.";
    }, 450);
  });

  renderAsset(ASSETS[0]);
});
