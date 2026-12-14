const REPOS = [
  {
    id: "nordic-ai/mistral-24b-instruct-bf16",
    kind: "model",
    badge: "CHECKPOINT",
    size: "48.2 GB",
    format: "safetensors",
    license: "Apache-2.0",
    desc: "BF16 sharded transformer weights with GQA and 128k context window.",
    shards: [
      ["model-00001-of-00010.safetensors", "4.88 GB"],
      ["model-00002-of-00010.safetensors", "4.91 GB"],
      ["model-00003-of-00010.safetensors", "4.79 GB"],
      ["tokenizer.json + config.json", "14.2 MB"]
    ]
  },
  {
    id: "open-vision/flux-pro-fp8-weights",
    kind: "model",
    badge: "DIFFUSION",
    size: "23.6 GB",
    format: "safetensors",
    license: "MIT",
    desc: "Quantized FP8 latent diffusion transformer + T5-XXL text encoder bundle.",
    shards: [
      ["transformer-fp8-e4m3fn.safetensors", "11.9 GB"],
      ["t5xxl_fp16.safetensors", "9.78 GB"],
      ["ae-vae.safetensors", "335 MB"]
    ]
  },
  {
    id: "eu-corpus/multilingual-web-parquet-v4",
    kind: "dataset",
    badge: "DATASET",
    size: "184.5 GB",
    format: "parquet",
    license: "ODC-By",
    desc: "Deduplicated 42-language European web text corpus partitioned into 256 Zstd Parquet shards.",
    shards: [
      ["train-00000-of-00256.parquet", "728 MB"],
      ["train-00001-of-00256.parquet", "719 MB"],
      ["train-00002-of-00256.parquet", "734 MB"],
      ["metadata_index.parquet", "412 MB"]
    ]
  },
  {
    id: "audio-bench/speech-48k-en-de-fr",
    kind: "dataset",
    badge: "DATASET",
    size: "92.4 GB",
    format: "parquet + flac",
    license: "CC-BY-4.0",
    desc: "Studio-recorded multilingual ASR dataset with word-level forced alignments.",
    shards: [
      ["audio-shard-001.tar.zst", "4.62 GB"],
      ["audio-shard-002.tar.zst", "4.58 GB"],
      ["transcripts_aligned.parquet", "610 MB"]
    ]
  },
  {
    id: "code-forge/qwen-coder-32b-q4km",
    kind: "model",
    badge: "GGUF",
    size: "19.8 GB",
    format: "gguf",
    license: "Apache-2.0",
    desc: "Single-host llama.cpp quantization tuned for 24 GB VRAM workstations.",
    shards: [
      ["qwen-coder-32b-Q4_K_M-00001.gguf", "9.94 GB"],
      ["qwen-coder-32b-Q4_K_M-00002.gguf", "9.86 GB"]
    ]
  }
];

document.addEventListener("DOMContentLoaded", () => {
  let kind = "all";
  let q = "";
  let fmt = "cli";
  let current = REPOS[0];
  const toast = document.getElementById("dl-toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2100);
  }

  function renderCode() {
    const host = location.host || "hub.local";
    const el = document.getElementById("dl-code");
    if (fmt === "cli") {
      el.textContent = `dl-cli download ${current.id} \\\n  --mirror https://${host}/blobs \\\n  --workers 8 --resume`;
    } else if (fmt === "py") {
      el.textContent = `from mirror_hub import snapshot_download\n\npath = snapshot_download(\n    repo_id="${current.id}",\n    endpoint="https://${host}"\n)`;
    } else {
      el.textContent = `curl -L -C - -O \\\n  "https://${host}/blobs/${current.id}/${current.shards[0][0]}"`;
    }
  }

  function renderPanel(repo) {
    current = repo;
    document.getElementById("dl-kind-tag").textContent = repo.badge;
    document.getElementById("dl-sel-name").textContent = repo.id;
    document.getElementById("dl-sel-desc").textContent = repo.desc;
    document.getElementById("dl-total-sz").textContent = repo.size;
    const list = document.getElementById("dl-shard-list");
    list.innerHTML = "";
    repo.shards.forEach(([f, sz]) => {
      const row = document.createElement("div");
      row.className = "dl-shard";
      row.innerHTML = `<span>${f}</span><strong>${sz}</strong>`;
      list.appendChild(row);
    });
    renderCode();
  }

  function renderCards() {
    const host = document.getElementById("dl-cards");
    const items = REPOS.filter((r) => (kind === "all" || r.kind === kind) && (!q || (r.id + " " + r.desc + " " + r.format).toLowerCase().includes(q)));
    host.innerHTML = "";
    items.forEach((r) => {
      const card = document.createElement("article");
      card.className = "dl-card" + (r.id === current.id ? " selected" : "");
      card.innerHTML = `
        <div class="dl-card-head"><h3>${r.id}</h3><span class="dl-tag dl-tag-acc">${r.size}</span></div>
        <p>${r.desc}</p>
        <div class="dl-tags">
          <span class="dl-tag">${r.badge}</span>
          <span class="dl-tag">${r.format}</span>
          <span class="dl-tag">${r.license}</span>
        </div>`;
      card.addEventListener("click", () => { renderPanel(r); renderCards(); });
      host.appendChild(card);
    });
  }

  document.querySelectorAll(".dl-tab").forEach((t) => {
    t.addEventListener("click", () => {
      document.querySelectorAll(".dl-tab").forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
      kind = t.dataset.kind;
      renderCards();
    });
  });

  document.getElementById("dl-q").addEventListener("input", (e) => {
    q = e.target.value.trim().toLowerCase();
    renderCards();
  });

  document.querySelectorAll(".dl-stab").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".dl-stab").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      fmt = b.dataset.fmt;
      renderCode();
    });
  });

  document.getElementById("dl-copy").addEventListener("click", () => {
    navigator.clipboard?.writeText(document.getElementById("dl-code").textContent).catch(() => {});
    showToast("Download snippet copied");
  });

  const modal = document.getElementById("dl-modal");
  document.getElementById("dl-token-btn").addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("dl-close").addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
  document.getElementById("dl-form").addEventListener("submit", (e) => {
    e.preventDefault();
    modal.classList.remove("open");
    showToast("Token verification email dispatched");
  });

  renderPanel(REPOS[0]);
  renderCards();
});
