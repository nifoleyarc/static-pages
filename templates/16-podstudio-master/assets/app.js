document.addEventListener("DOMContentLoaded", () => {
  let playing = false;
  let pct = 12;
  const totalSec = 3494;
  const playBtn = document.getElementById("ps-play");
  const head = document.getElementById("ps-head");
  const tc = document.getElementById("ps-tc");
  const vu0 = document.getElementById("vu-0");
  const vu1 = document.getElementById("vu-1");
  const toast = document.getElementById("ps-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2100);
  }

  function fmt(sec) {
    const h = String(Math.floor(sec / 3600)).padStart(2, "0");
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const s = String(Math.floor(sec % 60)).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }

  function syncPlayhead() {
    head.style.left = `${Math.min(98, Math.max(2, pct))}%`;
    tc.textContent = `${fmt((pct / 100) * totalSec)} / 00:58:14`;
  }

  playBtn.addEventListener("click", () => {
    playing = !playing;
    playBtn.textContent = playing ? "❚❚ Pause" : "▶ Play";
  });

  document.getElementById("ps-tracks").addEventListener("click", (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    pct = ((e.clientX - r.left) / r.width) * 100;
    syncPlayhead();
  });

  document.querySelectorAll(".ps-ch").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".ps-ch").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      pct = Number(b.dataset.pct);
      syncPlayhead();
      showToast(`Jumped to chapter: ${b.textContent.trim()}`);
    });
  });

  document.querySelectorAll(".ps-cam").forEach((c) => {
    c.addEventListener("click", () => {
      document.querySelectorAll(".ps-cam").forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
    });
  });

  document.querySelectorAll(".ps-tog input").forEach((inp) => {
    inp.addEventListener("change", () => showToast("Audio mastering chain updated"));
  });

  const modal = document.getElementById("ps-modal");
  document.getElementById("ps-export").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("ps-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("ps-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("Producer login required to trigger 4K cloud export");
  });

  setInterval(() => {
    const base0 = playing ? 30 + Math.random() * 62 : 12 + Math.random() * 14;
    const base1 = playing ? 25 + Math.random() * 58 : 8 + Math.random() * 12;
    vu0.style.width = `${Math.round(base0)}%`;
    vu1.style.width = `${Math.round(base1)}%`;
    if (playing) {
      pct = (pct + 0.15) % 99;
      syncPlayhead();
    }
  }, 220);

  syncPlayhead();
});
