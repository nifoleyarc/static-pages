const CHANNELS = [
  { id: "ch_84f2a1", name: "Nordic Arena Main Feed", source: "OBS Studio 31 · NVENC", res: "3840x2160p60", br: 18.4, lat: 1.42, viewers: 4812, egress: "19.6 TB" },
  { id: "ch_29c4e7", name: "Stage B — Keynote Camera", source: "LiveU Solo Pro", res: "1920x1080p60", br: 9.8, lat: 1.18, viewers: 1940, egress: "7.2 TB" },
  { id: "ch_71a9d3", name: "Studio 4K HDR Clean", source: "Teradek Cube 755", res: "3840x2160p50", br: 24.2, lat: 1.65, viewers: 865, egress: "11.4 TB" },
  { id: "ch_55b0f8", name: "Esports Multiview Relay", source: "vMix 28 SRT", res: "1920x1080p60", br: 12.1, lat: 0.94, viewers: 6320, egress: "28.9 TB" }
];

const RUNGS = [
  { id: "2160p", label: "2160p60 HEVC HDR", spec: "16.5 Mbps · CMAF", on: true },
  { id: "1080p", label: "1080p60 H.264 High", spec: "7.8 Mbps · CMAF", on: true },
  { id: "720p", label: "720p60 H.264 Main", spec: "3.9 Mbps · CMAF", on: true },
  { id: "480p", label: "480p30 Mobile Fallback", spec: "1.4 Mbps · CMAF", on: false }
];

document.addEventListener("DOMContentLoaded", () => {
  let activeCh = CHANNELS[0];
  let activeProto = "SRT";
  const points = Array.from({ length: 44 }, (_, i) => activeCh.br + Math.sin(i * 0.35) * 0.9 + (Math.random() - 0.5) * 0.5);

  const canvas = document.getElementById("sf-chart");
  const ctx = canvas.getContext("2d");
  const toast = document.getElementById("sf-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function updateEndpoint() {
    const reg = document.getElementById("sf-region").value;
    const tag = document.getElementById("sf-ep-tag");
    const url = document.getElementById("sf-ep-url");
    tag.textContent = activeProto;
    if (activeProto === "SRT") {
      url.textContent = `srt://ingest-${reg}.edge.local:9000?streamid=live/${activeCh.id}&latency=250`;
    } else if (activeProto === "RTMPS") {
      url.textContent = `rtmps://ingest-${reg}.edge.local:443/live/${activeCh.id}`;
    } else {
      url.textContent = `https://whip-${reg}.edge.local/v1/ingest/${activeCh.id}`;
    }
  }

  function renderKpis() {
    document.getElementById("sf-kpi-br").textContent = `${activeCh.br.toFixed(1)} Mbps`;
    document.getElementById("sf-kpi-lat").textContent = `${activeCh.lat.toFixed(2)} s`;
    document.getElementById("sf-kpi-view").textContent = activeCh.viewers.toLocaleString("en-US");
    document.getElementById("sf-kpi-egress").textContent = activeCh.egress;
    updateEndpoint();
  }

  function renderChannels() {
    const body = document.getElementById("sf-ch-body");
    body.innerHTML = "";
    CHANNELS.forEach((ch) => {
      const tr = document.createElement("tr");
      if (ch.id === activeCh.id) tr.classList.add("selected");
      tr.innerHTML = `
        <td><strong>${ch.name}</strong><div style="font-size:11.5px;color:var(--muted);font-family:var(--mono)">${ch.id}</div></td>
        <td>${ch.source}</td>
        <td style="font-family:var(--mono)">${ch.res}</td>
        <td style="font-family:var(--mono)">${ch.br.toFixed(1)} Mbps</td>
        <td style="font-variant-numeric:tabular-nums">${ch.viewers.toLocaleString("en-US")}</td>
        <td><span class="sf-status-live">● Live</span></td>`;
      tr.addEventListener("click", () => {
        activeCh = ch;
        for (let i = 0; i < points.length; i++) {
          points[i] = activeCh.br + (Math.random() - 0.5) * 1.4;
        }
        renderKpis();
        renderChannels();
        drawChart();
        showToast(`Switched telemetry to ${ch.name}`);
      });
      body.appendChild(tr);
    });
  }

  function renderLadder() {
    const box = document.getElementById("sf-ladder");
    box.innerHTML = "";
    RUNGS.forEach((r) => {
      const el = document.createElement("div");
      el.className = "sf-rung" + (r.on ? " on" : "");
      el.innerHTML = `<div class="sf-rung-info"><strong>${r.label}</strong><span>${r.spec}</span></div><button class="sf-switch" type="button" aria-label="Toggle ${r.label}"></button>`;
      el.querySelector(".sf-switch").addEventListener("click", () => {
        r.on = !r.on;
        renderLadder();
        showToast(`${r.label} ${r.on ? "enabled" : "paused"}`);
      });
      box.appendChild(el);
    });
  }

  function drawChart() {
    const w = canvas.width;
    const h = canvas.height;
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#06B6D4";
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(139,151,173,0.14)";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const maxVal = Math.max(...points, activeCh.br + 4);
    const minVal = Math.max(0, Math.min(...points) - 3);
    const stepX = w / (points.length - 1);

    ctx.beginPath();
    points.forEach((v, idx) => {
      const x = idx * stepX;
      const y = h - 18 - ((v - minVal) / (maxVal - minVal || 1)) * (h - 36);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(6,182,212,0.28)");
    grad.addColorStop(1, "rgba(6,182,212,0.01)");
    ctx.fillStyle = grad;
    ctx.fill();
  }

  document.querySelectorAll(".sf-ptab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".sf-ptab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeProto = btn.dataset.proto;
      updateEndpoint();
    });
  });

  document.getElementById("sf-region").addEventListener("change", () => {
    updateEndpoint();
    showToast("Ingest PoP updated");
  });

  document.getElementById("sf-copy-ep").addEventListener("click", () => {
    const txt = document.getElementById("sf-ep-url").textContent;
    navigator.clipboard?.writeText(txt).catch(() => {});
    showToast("Ingest endpoint copied");
  });

  document.getElementById("sf-key-btn").addEventListener("click", () => {
    showToast(`Stream key masked (${activeCh.id}) — sign in to reveal`);
  });

  const modal = document.getElementById("sf-modal");
  document.getElementById("sf-auth-btn").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("sf-close-modal").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("sf-auth-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("SSO verification link sent to operator email");
  });

  renderKpis();
  renderChannels();
  renderLadder();
  drawChart();

  setInterval(() => {
    const next = Math.max(2, activeCh.br + (Math.random() - 0.5) * 1.1);
    points.shift();
    points.push(next);
    document.getElementById("sf-kpi-br").textContent = `${next.toFixed(1)} Mbps`;
    drawChart();
  }, 1400);
});
