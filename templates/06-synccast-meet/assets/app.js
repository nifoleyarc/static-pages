const RECORDINGS = [
  { title: "Q4 Architecture & Platform Review", host: "K. Lindholm", dur: "54:12", size: "1.42 GB", date: "Dec 12", grad: "linear-gradient(135deg,#3730A3,#1E1B4B)" },
  { title: "Design Systems Weekly Sync #48", host: "M. Vester", dur: "38:40", size: "940 MB", date: "Dec 10", grad: "linear-gradient(135deg,#0F766E,#134E4A)" },
  { title: "Frontend Performance Deep Dive", host: "A. Nowak", dur: "1:12:05", size: "2.18 GB", date: "Dec 08", grad: "linear-gradient(135deg,#9D174D,#3B0764)" },
  { title: "Customer Onboarding Walkthrough", host: "S. Korhonen", dur: "27:19", size: "612 MB", date: "Dec 05", grad: "linear-gradient(135deg,#B45309,#451A03)" },
  { title: "Incident Postmortem & Capacity Plan", host: "E. Berg", dur: "44:50", size: "1.15 GB", date: "Dec 02", grad: "linear-gradient(135deg,#1D4ED8,#0F172A)" },
  { title: "Product Roadmap All-Hands", host: "L. Weber", dur: "1:04:33", size: "1.88 GB", date: "Nov 28", grad: "linear-gradient(135deg,#4338CA,#18181B)" }
];

document.addEventListener("DOMContentLoaded", () => {
  let micOn = true;
  let camOn = true;
  let blurOn = false;

  const camView = document.getElementById("cam-view");
  const camBadge = document.getElementById("cam-badge");
  const camLabel = document.getElementById("cam-label");
  const eq = document.getElementById("eq");
  const toast = document.getElementById("toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  for (let i = 0; i < 9; i++) {
    const s = document.createElement("span");
    s.style.height = "6px";
    eq.appendChild(s);
  }
  setInterval(() => {
    eq.querySelectorAll("span").forEach((b) => {
      b.style.height = micOn ? (4 + Math.round(Math.random() * 18)) + "px" : "3px";
    });
  }, 220);

  document.getElementById("btn-mic").addEventListener("click", (e) => {
    micOn = !micOn;
    e.currentTarget.classList.toggle("off", !micOn);
    e.currentTarget.textContent = micOn ? "Mic: On" : "Mic: Muted";
  });

  document.getElementById("btn-cam").addEventListener("click", (e) => {
    camOn = !camOn;
    e.currentTarget.classList.toggle("off", !camOn);
    e.currentTarget.textContent = camOn ? "Camera: On" : "Camera: Off";
    camView.classList.toggle("cam-off", !camOn);
    camLabel.textContent = camOn ? "1080p HD Preview Ready" : "Camera disabled";
  });

  document.getElementById("btn-blur").addEventListener("click", (e) => {
    blurOn = !blurOn;
    e.currentTarget.classList.toggle("on-hi", blurOn);
    camView.classList.toggle("blurred", blurOn);
    camBadge.textContent = blurOn ? "1080p60 · Studio Blur" : "1080p60 · WebRTC Ready";
  });

  document.getElementById("join-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const room = document.getElementById("room-code").value.trim();
    const msg = document.getElementById("join-msg");
    msg.textContent = `Connecting to SFU media relay for room "${room}"...`;
    setTimeout(() => {
      msg.textContent = "Room locked by host — sign in with your workspace account or wait for host approval.";
    }, 520);
  });

  document.querySelectorAll(".ntab").forEach((t) => {
    t.addEventListener("click", () => {
      document.querySelectorAll(".ntab").forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
      const target = t.dataset.panel;
      document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("hidden", p.id !== "panel-" + target));
    });
  });

  const recGrid = document.getElementById("rec-grid");
  function renderRecs(q) {
    recGrid.innerHTML = "";
    RECORDINGS.filter((r) => !q || (r.title + r.host).toLowerCase().includes(q)).forEach((r) => {
      const card = document.createElement("article");
      card.className = "rec-card";
      card.innerHTML =
        `<div class="rec-thumb" style="background:${r.grad};"><span class="rec-pill">${r.dur}</span><span class="rec-pill">${r.size}</span></div>` +
        `<div class="rec-body"><h3>${r.title}</h3><p>${r.host} &middot; ${r.date}</p><button class="rec-btn" type="button">Watch Recording (1080p)</button></div>`;
      card.querySelector("button").addEventListener("click", () => showToast(`Workspace login required to stream "${r.title}"`));
      recGrid.appendChild(card);
    });
  }

  document.getElementById("rec-search").addEventListener("input", (e) => renderRecs(e.target.value.trim().toLowerCase()));
  renderRecs("");
});
