const SERIES = {
  "24h": [28, 34, 42, 65, 58, 72, 69, 88, 76, 62, 54, 79],
  "7d": [46, 52, 61, 49, 73, 81, 67, 74, 86, 79, 91, 84],
  "30d": [32, 41, 48, 55, 62, 59, 68, 74, 77, 83, 89, 93]
};

document.addEventListener("DOMContentLoaded", () => {
  const toast = document.getElementById("toast");
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function drawChart(period) {
    const data = SERIES[period] || SERIES["24h"];
    const w = 720, h = 170, pad = 16;
    const step = (w - pad * 2) / (data.length - 1);
    const pts = data.map((v, i) => [pad + i * step, h - pad - (v / 100) * (h - pad * 2)]);
    const line = pts.map((p) => p.join(",")).join(" ");
    const area = `${pad},${h - pad} ${line} ${w - pad},${h - pad}`;
    const circles = pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#0D9488"/>`).join("");
    document.getElementById("chart-box").innerHTML =
      `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">` +
      `<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#14B8A6" stop-opacity="0.32"/><stop offset="100%" stop-color="#14B8A6" stop-opacity="0"/></linearGradient></defs>` +
      `<line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="#E2E8F0"/>` +
      `<line x1="${pad}" y1="${h / 2}" x2="${w - pad}" y2="${h / 2}" stroke="#F1F5F9" stroke-dasharray="4 4"/>` +
      `<polygon points="${area}" fill="url(#cg)"/>` +
      `<polyline points="${line}" fill="none" stroke="#0D9488" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      circles + `</svg>`;
  }

  document.querySelectorAll(".rail-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".rail-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.dataset.tab;
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("hidden", p.id !== "tab-" + target));
    });
  });

  document.querySelectorAll(".seg button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".seg button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      drawChart(btn.dataset.range);
    });
  });

  document.querySelectorAll(".copy-ep").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.val;
      if (navigator.clipboard) navigator.clipboard.writeText(val).catch(() => {});
      showToast(`Copied endpoint: ${val}`);
    });
  });

  const tbIn = document.getElementById("sl-tb");
  const egIn = document.getElementById("sl-eg");
  function updateCalc() {
    const tb = parseFloat(tbIn.value);
    const eg = parseFloat(egIn.value);
    document.getElementById("val-tb").textContent = `${tb} TB`;
    document.getElementById("val-eg").textContent = `${eg} TB`;
    const storCost = tb * 5.5;
    const freeEg = tb * 3;
    const billEg = Math.max(0, eg - freeEg);
    const egCost = billEg * 9.0;
    document.getElementById("p-stor").textContent = `$${storCost.toFixed(2)}`;
    document.getElementById("p-eg").textContent = billEg === 0 ? "$0.00 (within 3x free tier)" : `$${egCost.toFixed(2)}`;
    document.getElementById("p-total").textContent = `$${(storCost + egCost).toFixed(2)}/mo`;
  }
  tbIn.addEventListener("input", updateCalc);
  egIn.addEventListener("input", updateCalc);
  updateCalc();

  const modal = document.getElementById("key-modal");
  const errEl = document.getElementById("key-err");
  document.querySelectorAll(".open-modal").forEach((b) => {
    b.addEventListener("click", () => {
      errEl.textContent = "";
      modal.classList.add("open");
    });
  });
  document.getElementById("key-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("key-form").addEventListener("submit", (e) => {
    e.preventDefault();
    errEl.textContent = "Verifying MFA token...";
    setTimeout(() => {
      errEl.textContent = "Read-only demo session: sign in with organization owner credentials to issue S3 keys.";
    }, 450);
  });

  drawChart("24h");
});
