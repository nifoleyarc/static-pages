const REPOS = [
  {
    name: "platform/cuda-pytorch",
    tag: "2.6.0-cu126",
    cat: "gpu",
    type: "OCI IMAGE",
    size: "6.84 GB",
    pulls: "42.1k pulls",
    arch: "amd64, arm64",
    sha: "sha256:9f2a4c18…7e1c",
    desc: "Multi-arch PyTorch 2.6 + CUDA 12.6 runtime image with cuDNN 9 and NCCL.",
    layers: [["sha256:41bc8a…", "3.42 GB"], ["sha256:88d10e…", "2.18 GB"], ["sha256:c04f19…", "1.24 GB"]]
  },
  {
    name: "ml-ops/vllm-inference",
    tag: "0.7.3-tensorrt",
    cat: "gpu",
    type: "OCI IMAGE",
    size: "9.12 GB",
    pulls: "28.6k pulls",
    arch: "amd64",
    sha: "sha256:3d7e91b2…4a09",
    desc: "Production OpenAI-compatible inference engine compiled with FlashAttention-3.",
    layers: [["sha256:77e90a…", "4.85 GB"], ["sha256:14ab6f…", "3.11 GB"], ["sha256:e92b4c…", "1.16 GB"]]
  },
  {
    name: "core/buildkit-debian",
    tag: "12.9-slim",
    cat: "runtime",
    type: "OCI IMAGE",
    size: "482 MB",
    pulls: "114k pulls",
    arch: "amd64, arm64",
    sha: "sha256:a14c08fe…81b2",
    desc: "Hardened Debian Bookworm build container with Rust, Go 1.24, and Clang 19.",
    layers: [["sha256:09f12c…", "248 MB"], ["sha256:6b21e4…", "164 MB"], ["sha256:f2c890…", "70 MB"]]
  },
  {
    name: "media/ffmpeg-nvenc",
    tag: "7.1-hdr",
    cat: "runtime",
    type: "OCI IMAGE",
    size: "1.94 GB",
    pulls: "19.3k pulls",
    arch: "amd64",
    sha: "sha256:5c8e33d1…09a4",
    desc: "Hardware-accelerated FFmpeg 7.1 build with SVT-AV1, NVENC, and SRT libs.",
    layers: [["sha256:b31c90…", "1.12 GB"], ["sha256:20f48a…", "590 MB"], ["sha256:9c12ab…", "230 MB"]]
  },
  {
    name: "charts/kube-observability",
    tag: "4.18.2",
    cat: "helm",
    type: "HELM CHART",
    size: "24.8 MB",
    pulls: "15.7k pulls",
    arch: "noarch",
    sha: "sha256:7e0b55a9…3f11",
    desc: "Signed Helm umbrella chart for VictoriaMetrics, Grafana, and OpenTelemetry Collector.",
    layers: [["sha256:31aa7c…", "16.4 MB"], ["sha256:88f10d…", "8.4 MB"]]
  },
  {
    name: "charts/postgres-ha-operator",
    tag: "1.24.0",
    cat: "helm",
    type: "HELM CHART",
    size: "18.2 MB",
    pulls: "9.4k pulls",
    arch: "noarch",
    sha: "sha256:2a91cd04…c512",
    desc: "CloudNativePG cluster chart with WAL S3 streaming and automatic failover.",
    layers: [["sha256:54cd09…", "12.8 MB"], ["sha256:d41b77…", "5.4 MB"]]
  }
];

document.addEventListener("DOMContentLoaded", () => {
  let filter = "all";
  let query = "";
  let selected = REPOS[0];
  const toast = document.getElementById("dy-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function renderInspector(repo) {
    selected = repo;
    document.getElementById("dy-ins-type").textContent = repo.type;
    document.getElementById("dy-ins-name").textContent = `${repo.name}:${repo.tag}`;
    document.getElementById("dy-ins-desc").textContent = repo.desc;
    document.getElementById("dy-ins-size").textContent = repo.size;
    document.getElementById("dy-ins-arch").textContent = repo.arch;
    document.getElementById("dy-ins-sha").textContent = repo.sha;
    const cmd = repo.cat === "helm"
      ? `helm pull oci://${location.host || "registry.local"}/${repo.name} --version ${repo.tag}`
      : `docker pull ${location.host || "registry.local"}/${repo.name}:${repo.tag}`;
    document.getElementById("dy-cmd").textContent = cmd;

    const layersEl = document.getElementById("dy-layer-rows");
    layersEl.innerHTML = "";
    repo.layers.forEach(([digest, sz]) => {
      const div = document.createElement("div");
      div.className = "dy-layer";
      div.innerHTML = `<span>${digest}</span><strong>${sz}</strong>`;
      layersEl.appendChild(div);
    });
  }

  function renderList() {
    const list = document.getElementById("dy-repo-list");
    const items = REPOS.filter((r) => {
      const matchCat = filter === "all" || r.cat === filter;
      const matchQ = !query || (r.name + " " + r.tag + " " + r.desc).toLowerCase().includes(query);
      return matchCat && matchQ;
    });
    document.getElementById("dy-count").textContent = `${items.length} repositories`;
    list.innerHTML = "";
    items.forEach((r) => {
      const div = document.createElement("div");
      div.className = "dy-repo" + (r.name === selected.name ? " selected" : "");
      div.innerHTML = `
        <div><h3>${r.name}:${r.tag}</h3><p>${r.desc}</p></div>
        <div class="dy-repo-right"><span class="dy-size-pill">${r.size}</span><span class="dy-pulls">${r.pulls}</span></div>`;
      div.addEventListener("click", () => {
        renderInspector(r);
        renderList();
      });
      list.appendChild(div);
    });
  }

  document.getElementById("dy-search").addEventListener("input", (e) => {
    query = e.target.value.trim().toLowerCase();
    renderList();
  });

  document.querySelectorAll(".dy-chip").forEach((c) => {
    c.addEventListener("click", () => {
      document.querySelectorAll(".dy-chip").forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
      filter = c.dataset.filter;
      renderList();
    });
  });

  document.getElementById("dy-copy-cmd").addEventListener("click", () => {
    navigator.clipboard?.writeText(document.getElementById("dy-cmd").textContent).catch(() => {});
    showToast("Pull command copied to clipboard");
  });

  const modal = document.getElementById("dy-modal");
  document.getElementById("dy-login").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("dy-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("dy-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("Registry token request queued for OIDC approval");
  });

  renderInspector(REPOS[0]);
  renderList();
});
