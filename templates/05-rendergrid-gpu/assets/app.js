const GPUS = {
  rtx4090: { name: "RTX 4090", vram: 24, rate: 0.44, bw: "10 Gbps" },
  l40s:    { name: "NVIDIA L40S", vram: 48, rate: 0.89, bw: "25 Gbps" },
  h100:    { name: "H100 SXM", vram: 80, rate: 2.39, bw: "40 Gbps" }
};

document.addEventListener("DOMContentLoaded", () => {
  let gpuKey = "rtx4090";
  let region = "Stockholm (se-sto1)";
  const slCount = document.getElementById("sl-count");
  const slNvme = document.getElementById("sl-nvme");

  function updateSummary() {
    const g = GPUS[gpuKey];
    const n = parseInt(slCount.value, 10);
    const nvme = parseInt(slNvme.value, 10);
    document.getElementById("v-count").textContent = `${n}x ${g.name}`;
    document.getElementById("v-nvme").textContent = `${nvme} GB NVMe`;
    const total = n * g.rate + (nvme / 1000) * 0.02;
    document.getElementById("s-price").textContent = `$${total.toFixed(2)} / hr`;
    document.getElementById("s-vram").textContent = `${n * g.vram} GB VRAM`;
    document.getElementById("s-region").textContent = region;
    document.getElementById("s-bw").textContent = g.bw;
    document.getElementById("s-disk").textContent = `${nvme} GB PCIe Gen5`;
  }

  document.querySelectorAll(".gpu-card").forEach((c) => {
    c.addEventListener("click", () => {
      document.querySelectorAll(".gpu-card").forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
      gpuKey = c.dataset.gpu;
      updateSummary();
    });
  });

  document.querySelectorAll(".dc-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".dc-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      region = b.dataset.dc;
      updateSummary();
    });
  });

  slCount.addEventListener("input", updateSummary);
  slNvme.addEventListener("input", updateSummary);
  updateSummary();

  // Gentle live animation on render farm jobs
  const jobs = [
    { bar: document.getElementById("j1-bar"), pct: document.getElementById("j1-pct"), val: 72 },
    { bar: document.getElementById("j2-bar"), pct: document.getElementById("j2-pct"), val: 41 },
    { bar: document.getElementById("j3-bar"), pct: document.getElementById("j3-pct"), val: 88 }
  ];
  setInterval(() => {
    jobs.forEach((j) => {
      j.val = j.val >= 99 ? 14 : j.val + 1;
      j.bar.style.width = j.val + "%";
      j.pct.textContent = j.val + "%";
    });
  }, 1800);

  const modal = document.getElementById("deploy-modal");
  const errEl = document.getElementById("d-err");
  document.getElementById("launch-btn").addEventListener("click", () => {
    errEl.textContent = "";
    modal.classList.add("open");
  });
  document.getElementById("d-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("d-form").addEventListener("submit", (e) => {
    e.preventDefault();
    errEl.textContent = "Checking GPU quota...";
    setTimeout(() => {
      errEl.textContent = "Billing account required before provisioning dedicated GPU pods.";
    }, 450);
  });
});
