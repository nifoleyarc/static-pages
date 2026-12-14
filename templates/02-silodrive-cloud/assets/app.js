const FILES = [
  { name: "Q4_Production_Masters.zip", size: "14.2 GB", updated: "Today, 14:18", tag: "ZIP", bg: "#FEF3C7", fg: "#B45309", folder: "all" },
  { name: "Brand_Design_System_2026.fig", size: "842 MB", updated: "Today, 11:04", tag: "FIG", bg: "#EDE9FE", fg: "#6D28D9", folder: "shared" },
  { name: "RAW_Helsinki_Shoot_Selects.tar", size: "38.6 GB", updated: "Yesterday", tag: "RAW", bg: "#DBEAFE", fg: "#1D4ED8", folder: "all" },
  { name: "Client_Deliverables_Dec.7z", size: "6.4 GB", updated: "Dec 12", tag: "7Z", bg: "#DCFCE7", fg: "#15803D", folder: "transfers" },
  { name: "Unreal_Environment_Build_v4.pak", size: "22.8 GB", updated: "Dec 11", tag: "PAK", bg: "#FCE7F3", fg: "#BE185D", folder: "shared" },
  { name: "Podcast_Multitrack_WAV.zip", size: "9.1 GB", updated: "Dec 09", tag: "WAV", bg: "#E0F2FE", fg: "#0369A1", folder: "transfers" },
  { name: "Database_Dump_Staging.sql.zst", size: "4.7 GB", updated: "Dec 07", tag: "ZST", bg: "#F1F5F9", fg: "#334155", folder: "all" },
  { name: "CAD_Assembly_Rev14.step", size: "1.9 GB", updated: "Dec 04", tag: "CAD", bg: "#FFEDD5", fg: "#C2410C", folder: "shared" }
];

document.addEventListener("DOMContentLoaded", () => {
  let folder = "all";
  let view = "grid";
  let query = "";

  const gridEl = document.getElementById("grid-view");
  const listEl = document.getElementById("list-view");
  const listBody = document.getElementById("list-body");
  const titleEl = document.getElementById("folder-title");
  const countEl = document.getElementById("file-count");
  const toast = document.getElementById("toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function filtered() {
    return FILES.filter((f) => {
      const okFolder = folder === "all" || f.folder === folder;
      const okQ = !query || f.name.toLowerCase().includes(query);
      return okFolder && okQ;
    });
  }

  const shareModal = document.getElementById("share-modal");
  const shareName = document.getElementById("share-name");
  const shareUrl = document.getElementById("share-url");

  function openShare(file) {
    shareName.textContent = `${file.name} (${file.size})`;
    const slug = Math.random().toString(36).slice(2, 10);
    shareUrl.value = `${location.origin}/s/${slug}`;
    shareModal.classList.add("open");
  }

  function render() {
    const items = filtered();
    countEl.textContent = `${items.length} items`;
    gridEl.innerHTML = "";
    listBody.innerHTML = "";

    items.forEach((f) => {
      const card = document.createElement("div");
      card.className = "file-card";
      card.innerHTML =
        `<div class="f-icon" style="background:${f.bg};color:${f.fg};">${f.tag}</div>` +
        `<div class="f-name">${f.name}</div>` +
        `<div class="f-meta"><span>${f.size}</span><span>${f.updated}</span></div>` +
        `<div class="f-actions"><button type="button" class="act-dl">Download</button><button type="button" class="act-sh">Share</button></div>`;
      card.querySelector(".act-dl").addEventListener("click", () => showToast(`Sign in required to download ${f.name}`));
      card.querySelector(".act-sh").addEventListener("click", () => openShare(f));
      gridEl.appendChild(card);

      const tr = document.createElement("tr");
      tr.innerHTML = `<td><strong>${f.name}</strong></td><td>${f.size}</td><td>${f.updated}</td><td><button type="button" class="btn act-sh" style="padding:4px 10px;font-size:12px;">Share</button></td>`;
      tr.querySelector(".act-sh").addEventListener("click", () => openShare(f));
      listBody.appendChild(tr);
    });

    gridEl.classList.toggle("hidden", view !== "grid");
    listEl.classList.toggle("hidden", view !== "list");
  }

  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      folder = b.dataset.folder;
      titleEl.textContent = b.dataset.label;
      render();
    });
  });

  document.querySelectorAll(".vbtn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".vbtn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      view = b.dataset.view;
      render();
    });
  });

  document.getElementById("search").addEventListener("input", (e) => {
    query = e.target.value.trim().toLowerCase();
    render();
  });

  const prog = document.getElementById("upload-prog");
  const progFill = document.getElementById("prog-fill");
  const progText = document.getElementById("prog-text");

  function simulateUpload() {
    prog.classList.add("show");
    progFill.style.width = "10%";
    progText.textContent = "Checking workspace write permissions...";
    setTimeout(() => (progFill.style.width = "65%"), 220);
    setTimeout(() => {
      progFill.style.width = "100%";
      progText.textContent = "Authentication required to upload files to this shared vault.";
      showToast("Sign in to upload files up to 50 GB");
    }, 700);
  }

  document.getElementById("upload-cta").addEventListener("click", simulateUpload);
  document.getElementById("drop-btn").addEventListener("click", simulateUpload);
  const dz = document.getElementById("dropzone");
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("drag"));
  dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("drag"); simulateUpload(); });

  document.getElementById("copy-link").addEventListener("click", () => {
    if (navigator.clipboard) navigator.clipboard.writeText(shareUrl.value).catch(() => {});
    showToast("Encrypted transfer link copied");
  });
  document.getElementById("share-close").addEventListener("click", () => shareModal.classList.remove("open"));
  shareModal.addEventListener("click", (e) => { if (e.target === shareModal) shareModal.classList.remove("open"); });

  render();
});
