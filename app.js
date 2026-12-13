(() => {
  const STORAGE_SYNC_KEY = "purple24_filament_sync_v1";
  const STORAGE_DRAFT_KEY = "purple24_filament_draft_v1";
  const LOW_THRESHOLD_G = 200;

  const PRESET_COLORS = [
    "#1c1f24", "#f1eee6", "#7a828c", "#c82829", "#e65c19",
    "#eab308", "#1f7a4c", "#2563eb", "#7c3aed", "#d4b483"
  ];

  const state = {
    spools: [],
    presets: [],
    presetBrand: "All",
    presetSearch: "",
    updatedAt: null,
    manageMode: false,
    search: "",
    materialFilter: "All",
    statusFilter: "All",
    expandedGroups: new Set(),
    sync: loadSyncConfig(),
    fileSha: null,
    isSaving: false
  };

  const els = {
    subtitleText: document.getElementById("subtitleText"),
    shareBtn: document.getElementById("shareBtn"),
    manageBtn: document.getElementById("manageBtn"),
    modeBanner: document.getElementById("modeBanner"),
    syncDot: document.getElementById("syncDot"),
    syncStatusText: document.getElementById("syncStatusText"),
    syncSettingsBtn: document.getElementById("syncSettingsBtn"),
    exportBtn: document.getElementById("exportBtn"),
    statSpools: document.getElementById("statSpools"),
    statWeight: document.getElementById("statWeight"),
    statLow: document.getElementById("statLow"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    materialChips: document.getElementById("materialChips"),
    statusChips: document.getElementById("statusChips"),
    spoolList: document.getElementById("spoolList"),
    addSpoolBtn: document.getElementById("addSpoolBtn"),
    spoolModal: document.getElementById("spoolModal"),
    spoolModalTitle: document.getElementById("spoolModalTitle"),
    closeSpoolModal: document.getElementById("closeSpoolModal"),
    cancelSpoolBtn: document.getElementById("cancelSpoolBtn"),
    spoolForm: document.getElementById("spoolForm"),
    spoolId: document.getElementById("spoolId"),
    presetBox: document.getElementById("presetBox"),
    presetBrandPills: document.getElementById("presetBrandPills"),
    presetSearch: document.getElementById("presetSearch"),
    presetResults: document.getElementById("presetResults"),
    spoolBrand: document.getElementById("spoolBrand"),
    spoolMaterial: document.getElementById("spoolMaterial"),
    spoolColorName: document.getElementById("spoolColorName"),
    spoolFinish: document.getElementById("spoolFinish"),
    spoolColorPicker: document.getElementById("spoolColorPicker"),
    spoolColorHex: document.getElementById("spoolColorHex"),
    presetSwatches: document.getElementById("presetSwatches"),
    spoolRemaining: document.getElementById("spoolRemaining"),
    partialChips: document.getElementById("partialChips"),
    spoolTotal: document.getElementById("spoolTotal"),
    spoolType: document.getElementById("spoolType"),
    spoolEmptyWeight: document.getElementById("spoolEmptyWeight"),
    spoolGrossWeight: document.getElementById("spoolGrossWeight"),
    spoolNozzle: document.getElementById("spoolNozzle"),
    spoolBed: document.getElementById("spoolBed"),
    spoolLocation: document.getElementById("spoolLocation"),
    spoolNotes: document.getElementById("spoolNotes"),
    weighModal: document.getElementById("weighModal"),
    closeWeighModal: document.getElementById("closeWeighModal"),
    cancelWeighBtn: document.getElementById("cancelWeighBtn"),
    weighForm: document.getElementById("weighForm"),
    weighSpoolId: document.getElementById("weighSpoolId"),
    weighSpoolLabel: document.getElementById("weighSpoolLabel"),
    weighSpoolType: document.getElementById("weighSpoolType"),
    weighGrossInput: document.getElementById("weighGrossInput"),
    weighEmptyInput: document.getElementById("weighEmptyInput"),
    weighPreview: document.getElementById("weighPreview"),
    syncModal: document.getElementById("syncModal"),
    closeSyncModal: document.getElementById("closeSyncModal"),
    syncForm: document.getElementById("syncForm"),
    ghRepo: document.getElementById("ghRepo"),
    ghBranch: document.getElementById("ghBranch"),
    ghPath: document.getElementById("ghPath"),
    ghToken: document.getElementById("ghToken"),
    clearSyncBtn: document.getElementById("clearSyncBtn"),
    toast: document.getElementById("toast")
  };

  function loadSyncConfig() {
    const defaults = inferRepoDefaults();
    try {
      const raw = localStorage.getItem(STORAGE_SYNC_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  function inferRepoDefaults() {
    const host = window.location.hostname || "";
    const parts = window.location.pathname.split("/").filter(Boolean);
    let repo = "PowahSerg/purple24";
    if (host.endsWith(".github.io") && parts.length > 0) {
      const owner = host.replace(".github.io", "");
      repo = `${owner}/${parts[0]}`;
    }
    return { repo, branch: "main", path: "spools.json", token: "" };
  }

  function hasGitHubSync() {
    return Boolean(state.sync.repo && state.sync.branch && state.sync.path && state.sync.token);
  }

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    return btoa(binary);
  }

  function decodeBase64Utf8(b64) {
    const binary = atob(b64.replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2600);
  }

  async function loadInventory() {
    if (hasGitHubSync()) {
      try {
        const data = await fetchFromGitHub();
        state.spools = Array.isArray(data.spools) ? data.spools : [];
        state.updatedAt = data.updatedAt || null;
        render();
        return;
      } catch (err) {
        console.warn("GitHub fetch failed, falling back to local spools.json", err);
      }
    }

    try {
      const res = await fetch(`./spools.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const draftRaw = localStorage.getItem(STORAGE_DRAFT_KEY);
      if (draftRaw && !hasGitHubSync()) {
        const draft = JSON.parse(draftRaw);
        state.spools = Array.isArray(draft.spools) ? draft.spools : [];
        state.updatedAt = draft.updatedAt || data.updatedAt || null;
      } else {
        state.spools = Array.isArray(data.spools) ? data.spools : [];
        state.updatedAt = data.updatedAt || null;
      }
    } catch (err) {
      console.error("Failed to load spools.json", err);
      showToast("Could not load spools.json");
    }
    render();
  }

  async function fetchFromGitHub() {
    const { repo, branch, path, token } = state.sync;
    const url = `https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json"
      }
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const payload = await res.json();
    state.fileSha = payload.sha;
    return JSON.parse(decodeBase64Utf8(payload.content));
  }

  async function persistInventory(commitMessage) {
    state.updatedAt = new Date().toISOString();
    const doc = {
      version: 1,
      updatedAt: state.updatedAt,
      spools: state.spools
    };

    if (!hasGitHubSync()) {
      localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(doc));
      render();
      showToast("Saved locally on this device");
      return;
    }

    if (state.isSaving) return;
    state.isSaving = true;
    els.syncStatusText.textContent = "Syncing to GitHub...";

    try {
      const { repo, branch, path, token } = state.sync;
      if (!state.fileSha) {
        await fetchFromGitHub();
      }
      const url = `https://api.github.com/repos/${repo}/contents/${path}`;
      const res = await fetch(url, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: commitMessage || "Update filament inventory",
          content: encodeBase64Utf8(JSON.stringify(doc, null, 2) + "\n"),
          sha: state.fileSha,
          branch
        })
      });
      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`GitHub save failed (${res.status}): ${errBody}`);
      }
      const saved = await res.json();
      state.fileSha = saved.content?.sha || state.fileSha;
      localStorage.removeItem(STORAGE_DRAFT_KEY);
      showToast("Saved & synced to GitHub");
    } catch (err) {
      console.error(err);
      showToast("Sync failed — check token/repo");
    } finally {
      state.isSaving = false;
      render();
    }
  }

  function getStatus(spool) {
    const rem = Number(spool.remainingGrams) || 0;
    if (rem <= 0) return "Empty";
    if (rem < LOW_THRESHOLD_G) return "Low";
    return "In Stock";
  }

  function getFilteredSpools() {
    const q = state.search.trim().toLowerCase();
    return state.spools.filter((s) => {
      if (state.materialFilter !== "All" && s.material !== state.materialFilter) return false;
      const st = getStatus(s);
      if (state.statusFilter !== "All" && st !== state.statusFilter) return false;
      if (!q) return true;
      const hay = [
        s.brand, s.material, s.colorName, s.finish, s.location, s.notes
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  function render() {
    // Mode UI
    els.manageBtn.classList.toggle("btn-active", state.manageMode);
    els.manageBtn.textContent = state.manageMode ? "Done" : "Manage";
    els.modeBanner.classList.toggle("hidden", !state.manageMode);
    els.modeBanner.classList.toggle("is-manage", state.manageMode);
    els.addSpoolBtn.classList.toggle("hidden", !state.manageMode);

    if (hasGitHubSync()) {
      els.syncDot.classList.remove("local");
      els.syncStatusText.textContent = `GitHub Sync: ${state.sync.repo}`;
    } else {
      els.syncDot.classList.add("local");
      els.syncStatusText.textContent = "Local draft mode (tap Sync Setup for remote)";
    }

    const updatedLabel = state.updatedAt
      ? `Updated ${new Date(state.updatedAt).toLocaleDateString()}`
      : "Read-only view";
    els.subtitleText.textContent = state.manageMode
      ? "Purple24 • Manage mode"
      : `Purple24 • ${updatedLabel}`;

    // Summary stats
    const totalSpools = state.spools.length;
    const totalGrams = state.spools.reduce((sum, s) => sum + Math.max(0, Number(s.remainingGrams) || 0), 0);
    const lowCount = state.spools.filter((s) => getStatus(s) !== "In Stock").length;

    els.statSpools.textContent = String(totalSpools);
    els.statWeight.textContent = `${(totalGrams / 1000).toFixed(2)} kg`;
    els.statLow.textContent = String(lowCount);

    // Filter chips
    const materials = ["All", ...new Set(state.spools.map((s) => s.material).filter(Boolean))];
    if (!materials.includes(state.materialFilter)) state.materialFilter = "All";
    els.materialChips.innerHTML = materials.map((mat) => `
      <button type="button" class="chip ${state.materialFilter === mat ? "active" : ""}" data-mat="${escapeHtml(mat)}">
        ${escapeHtml(mat)}
      </button>
    `).join("");

    const statuses = ["All", "In Stock", "Low", "Empty"];
    els.statusChips.innerHTML = statuses.map((st) => `
      <button type="button" class="chip ${state.statusFilter === st ? "active" : ""}" data-status="${escapeHtml(st)}">
        ${escapeHtml(st === "Low" ? `Low (<${LOW_THRESHOLD_G}g)` : st)}
      </button>
    `).join("");

    // Spools list
    const filtered = getFilteredSpools();
    if (filtered.length === 0) {
      els.spoolList.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <strong>No matching spools</strong>
          <p style="margin:6px 0 0;">Try clearing your search or filters${state.manageMode ? ", or tap + Add Spool." : "."}</p>
        </div>
      `;
      return;
    }

    const groups = [];
    const groupMap = new Map();
    filtered.forEach((s) => {
      const key = [
        (s.brand || "").trim().toLowerCase(),
        (s.material || "").trim().toLowerCase(),
        (s.colorName || "").trim().toLowerCase(),
        (s.finish || "Standard").trim().toLowerCase()
      ].join("|");
      if (!groupMap.has(key)) {
        const g = { key, items: [] };
        groupMap.set(key, g);
        groups.push(g);
      }
      groupMap.get(key).items.push(s);
    });

    const renderSingleCard = (s, groupKey = null, groupCount = 1) => {
      const total = Math.max(1, Number(s.totalGrams) || 1000);
      const rem = Math.max(0, Number(s.remainingGrams) || 0);
      const pct = Math.min(100, Math.round((rem / total) * 100));
      const status = getStatus(s);
      const statusClass = status === "Empty" ? "badge-empty" : status === "Low" ? "badge-warn" : "badge-ok";
      const fillClass = status === "Empty" ? "empty" : status === "Low" ? "low" : "";
      const tempText = [s.nozzleTemp, s.bedTemp].filter(Boolean).join(" / ");

      return `
        <article class="spool-card ${status === "Empty" ? "is-empty" : ""}" data-id="${escapeHtml(s.id)}">
          <div class="spool-head">
            <div class="swatch" style="background:${escapeHtml(s.colorHex || "#888888")}">
              <span class="swatch-core"></span>
            </div>
            <div class="spool-title-wrap">
              <h2 class="spool-color">${escapeHtml(s.colorName)}</h2>
              <p class="spool-meta">${escapeHtml(s.brand)} • ${escapeHtml(s.material)}${s.finish && s.finish !== "Standard" ? ` (${escapeHtml(s.finish)})` : ""}</p>
            </div>
            <span class="badge ${statusClass}">${escapeHtml(status)}</span>
          </div>

          <div class="badge-row">
            ${s.location ? `<span class="badge">${escapeHtml(s.location)}</span>` : ""}
            ${tempText ? `<span class="badge">${escapeHtml(tempText)}</span>` : ""}
            ${s.emptySpoolGrams ? `<span class="badge">Spool ${Number(s.emptySpoolGrams)}g</span>` : ""}
          </div>

          <div>
            <div class="weight-row">
              <span class="weight-mono">${rem}g / ${total}g</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${fillClass}" style="width:${pct}%"></div>
            </div>
          </div>

          ${s.notes ? `<p class="spool-notes">${escapeHtml(s.notes)}</p>` : ""}

          ${state.manageMode ? `
            <div class="manage-actions">
              <button type="button" class="btn btn-sm" data-action="sub" data-grams="10" data-id="${escapeHtml(s.id)}">-10g</button>
              <button type="button" class="btn btn-sm" data-action="sub" data-grams="50" data-id="${escapeHtml(s.id)}">-50g</button>
              <button type="button" class="btn btn-sm" data-action="weigh" data-id="${escapeHtml(s.id)}">Weigh</button>
              <button type="button" class="btn btn-sm" data-action="dup" data-id="${escapeHtml(s.id)}">+1</button>
              <button type="button" class="btn btn-sm" data-action="edit" data-id="${escapeHtml(s.id)}">Edit</button>
              <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${escapeHtml(s.id)}">Delete</button>
              ${groupCount > 1 && groupKey ? `<button type="button" class="btn btn-sm" data-action="collapse" data-group="${escapeHtml(groupKey)}">Group (×${groupCount})</button>` : ""}
            </div>
          ` : ""}
        </article>
      `;
    };

    els.spoolList.innerHTML = groups.map((g) => {
      if (g.items.length === 1 || state.expandedGroups.has(g.key)) {
        return g.items.map((s) => renderSingleCard(s, g.key, g.items.length)).join("");
      }

      const lead = g.items[0];
      const count = g.items.length;
      const totalSum = g.items.reduce((sum, s) => sum + Math.max(1, Number(s.totalGrams) || 1000), 0);
      const remSum = g.items.reduce((sum, s) => sum + Math.max(0, Number(s.remainingGrams) || 0), 0);
      const pct = Math.min(100, Math.round((remSum / totalSum) * 100));
      const allEmpty = remSum <= 0;
      const anyInStock = g.items.some((s) => getStatus(s) === "In Stock");
      const status = allEmpty ? "Empty" : anyInStock ? "In Stock" : "Low";
      const statusClass = status === "Empty" ? "badge-empty" : status === "Low" ? "badge-warn" : "badge-ok";
      const fillClass = status === "Empty" ? "empty" : status === "Low" ? "low" : "";
      const tempText = [lead.nozzleTemp, lead.bedTemp].filter(Boolean).join(" / ");
      const locations = [...new Set(g.items.map((s) => s.location).filter(Boolean))];
      const weightsList = g.items.map((s) => `${Math.max(0, Number(s.remainingGrams) || 0)}g`).join(", ");

      return `
        <article class="spool-card ${allEmpty ? "is-empty" : ""}" data-group="${escapeHtml(g.key)}">
          <div class="spool-head">
            <div class="swatch" style="background:${escapeHtml(lead.colorHex || "#888888")}">
              <span class="swatch-core"></span>
            </div>
            <div class="spool-title-wrap">
              <h2 class="spool-color">${escapeHtml(lead.colorName)} <span class="badge-count">×${count}</span></h2>
              <p class="spool-meta">${escapeHtml(lead.brand)} • ${escapeHtml(lead.material)}${lead.finish && lead.finish !== "Standard" ? ` (${escapeHtml(lead.finish)})` : ""}</p>
            </div>
            <span class="badge ${statusClass}">${escapeHtml(status)}</span>
          </div>

          <div class="badge-row">
            ${locations.map((loc) => `<span class="badge">${escapeHtml(loc)}</span>`).join("")}
            ${tempText ? `<span class="badge">${escapeHtml(tempText)}</span>` : ""}
            ${lead.emptySpoolGrams ? `<span class="badge">Spool ${Number(lead.emptySpoolGrams)}g</span>` : ""}
          </div>

          <div>
            <div class="weight-row">
              <span class="weight-mono">${remSum}g / ${totalSum}g</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${fillClass}" style="width:${pct}%"></div>
            </div>
          </div>

          <div class="group-breakdown">Spools: ${escapeHtml(weightsList)}</div>

          ${state.manageMode ? `
            <div class="manage-actions">
              <button type="button" class="btn btn-sm" data-action="expand" data-group="${escapeHtml(g.key)}">Manage ×${count}</button>
              <button type="button" class="btn btn-sm" data-action="dup" data-id="${escapeHtml(lead.id)}">+1 Spool</button>
            </div>
          ` : ""}
        </article>
      `;
    }).join("");
  }

  function defaultEmptySpoolForBrand(brand) {
    const b = (brand || "").toLowerCase();
    if (b.includes("bambu")) return 250;
    if (b.includes("siddament")) return 160;
    return 200;
  }

  function spoolWeightForType(type, brand) {
    switch (type) {
      case "siddament_plastic_160": return 160;
      case "siddament_plastic_200": return 200;
      case "siddament_cardboard": return 125;
      case "siddament_plastic_240": return 240;
      case "siddament_400": return 400;
      case "bambu": return 250;
      case "plastic": return defaultEmptySpoolForBrand(brand);
      case "cardboard": return 150;
      case "refill_core": return 35;
      case "refill": return 0;
      default: return null;
    }
  }

  function inferSpoolType(spoolOrPreset) {
    if (spoolOrPreset?.spoolType) return spoolOrPreset.spoolType;
    const w = spoolOrPreset?.emptySpoolGrams;
    const b = (spoolOrPreset?.brand || "").toLowerCase();
    if (w === 0) return "refill";
    if (w === 35) return "refill_core";
    if (w === 125) return "siddament_cardboard";
    if (w === 150) return "cardboard";
    if (w === 160) return "siddament_plastic_160";
    if (w === 200 && b.includes("siddament")) return "siddament_plastic_200";
    if (w === 240 && b.includes("siddament")) return "siddament_plastic_240";
    if (w === 400 && b.includes("siddament")) return "siddament_400";
    if (w === 250 && b.includes("bambu")) return "bambu";
    if (w != null && w === defaultEmptySpoolForBrand(spoolOrPreset?.brand)) return "plastic";
    if (w != null && w !== "") return "custom";
    if (b.includes("bambu")) return "bambu";
    if (b.includes("siddament")) return "siddament_plastic_160";
    return "plastic";
  }

  function openSpoolModal(spool = null) {
    els.spoolModalTitle.textContent = spool ? "Edit Spool" : "Add Spool";
    els.spoolId.value = spool?.id || "";
    els.spoolBrand.value = spool?.brand || "";
    els.spoolMaterial.value = spool?.material || "PLA";
    els.spoolColorName.value = spool?.colorName || "";
    els.spoolFinish.value = spool?.finish || "Standard";
    const hex = spool?.colorHex || "#1c1f24";
    els.spoolColorPicker.value = hex;
    els.spoolColorHex.value = hex;
    els.spoolRemaining.value = spool ? spool.remainingGrams : 1000;
    els.spoolTotal.value = spool ? spool.totalGrams : 1000;
    const type = spool ? inferSpoolType(spool) : "siddament_plastic_160";
    els.spoolType.value = type;
    els.spoolEmptyWeight.value = spool?.emptySpoolGrams ?? spoolWeightForType(type, spool?.brand) ?? "";
    els.spoolGrossWeight.value = "";
    els.spoolNozzle.value = spool?.nozzleTemp || "";
    els.spoolBed.value = spool?.bedTemp || "";
    els.spoolLocation.value = spool?.location || "";
    els.spoolNotes.value = spool?.notes || "";
    state.activeSpoolmanId = spool?.spoolmanId || null;
    state.presetSearch = "";
    els.presetSearch.value = "";
    renderPresets();
    els.spoolModal.classList.remove("hidden");
    syncModalBodyState();
  }

  function openWeighModal(spool) {
    els.weighSpoolId.value = spool.id;
    els.weighSpoolLabel.textContent = `${spool.brand} ${spool.colorName} (${spool.material})`;
    const type = inferSpoolType(spool);
    els.weighSpoolType.value = type;
    const empty = spool.emptySpoolGrams ?? spoolWeightForType(type, spool.brand) ?? 200;
    els.weighEmptyInput.value = empty;
    const rem = Number(spool.remainingGrams) || 0;
    els.weighGrossInput.value = rem > 0 ? rem + empty : "";
    updateWeighPreview();
    els.weighModal.classList.remove("hidden");
    syncModalBodyState();
  }

  function closeWeighModal() {
    els.weighModal.classList.add("hidden");
    syncModalBodyState();
  }

  function updateWeighPreview() {
    const gross = Number(els.weighGrossInput.value) || 0;
    const empty = Number(els.weighEmptyInput.value) || 0;
    const rem = Math.max(0, gross - empty);
    els.weighPreview.textContent = `${rem}g`;
  }

  async function loadPresets() {
    try {
      const res = await fetch("./presets.json?v=13");
      if (!res.ok) return;
      const data = await res.json();
      state.presets = Array.isArray(data.presets) ? data.presets : [];
      renderPresets();
    } catch (err) {
      console.warn("Could not load presets.json", err);
    }
  }

  function renderPresets() {
    if (!els.presetResults) return;
    const pills = els.presetBrandPills.querySelectorAll("[data-preset-brand]");
    pills.forEach((p) => p.classList.toggle("active", p.dataset.presetBrand === state.presetBrand));

    const q = state.presetSearch.trim().toLowerCase();
    const matches = state.presets.filter((p) => {
      if (state.presetBrand !== "All" && p.brand !== state.presetBrand) return false;
      if (!q) return true;
      return `${p.brand} ${p.material} ${p.colorName} ${p.finish}`.toLowerCase().includes(q);
    }).slice(0, 30);

    if (matches.length === 0) {
      els.presetResults.innerHTML = `<div class="preset-empty">No matching presets</div>`;
      return;
    }

    els.presetResults.innerHTML = matches.map((p, idx) => `
      <button type="button" class="preset-item" data-preset-idx="${idx}" data-preset-key="${escapeHtml(`${p.brand}|${p.material}|${p.colorName}|${p.totalGrams}`)}">
        <span class="preset-swatch" style="background:${escapeHtml(p.colorHex)}"></span>
        <span class="preset-item-text">
          <span class="preset-item-name">${escapeHtml(p.colorName)}</span>
          <span class="preset-item-meta">${escapeHtml(p.brand)} • ${escapeHtml(p.material)} • ${p.totalGrams}g${p.emptySpoolGrams ? ` (spool ${p.emptySpoolGrams}g)` : ""}</span>
        </span>
      </button>
    `).join("");
  }

  function applyPreset(preset) {
    els.spoolBrand.value = preset.brand;
    els.spoolMaterial.value = preset.material;
    els.spoolColorName.value = preset.colorName;
    els.spoolFinish.value = preset.finish || "Standard";
    els.spoolColorPicker.value = preset.colorHex;
    els.spoolColorHex.value = preset.colorHex;
    els.spoolTotal.value = preset.totalGrams || 1000;
    els.spoolType.value = inferSpoolType(preset);
    els.spoolEmptyWeight.value = preset.emptySpoolGrams ?? "";
    if (els.spoolGrossWeight.value !== "") {
      const gross = Number(els.spoolGrossWeight.value) || 0;
      const empty = Number(els.spoolEmptyWeight.value) || 0;
      els.spoolRemaining.value = Math.max(0, gross - empty);
    } else {
      els.spoolRemaining.value = preset.totalGrams || 1000;
    }
    els.spoolNozzle.value = preset.nozzleTemp || "";
    els.spoolBed.value = preset.bedTemp || "";
    state.activeSpoolmanId = preset.spoolmanId || null;
    showToast(`Applied ${preset.brand} ${preset.colorName}`);
  }

  function syncModalBodyState() {
    const anyOpen =
      !els.spoolModal.classList.contains("hidden") ||
      !els.weighModal.classList.contains("hidden") ||
      !els.syncModal.classList.contains("hidden");
    document.body.classList.toggle("modal-open", anyOpen);
  }

  function closeSpoolModal() {
    els.spoolModal.classList.add("hidden");
    syncModalBodyState();
  }

  function openSyncModal() {
    els.ghRepo.value = state.sync.repo || "";
    els.ghBranch.value = state.sync.branch || "main";
    els.ghPath.value = state.sync.path || "spools.json";
    els.ghToken.value = state.sync.token || "";
    els.syncModal.classList.remove("hidden");
    syncModalBodyState();
  }

  function closeSyncModal() {
    els.syncModal.classList.add("hidden");
    syncModalBodyState();
  }

  function initPresetSwatches() {
    els.presetSwatches.innerHTML = PRESET_COLORS.map((hex) => `
      <button type="button" class="preset-dot" style="background:${hex}" data-hex="${hex}" aria-label="Color ${hex}"></button>
    `).join("");
    els.presetSwatches.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-hex]");
      if (!btn) return;
      const hex = btn.dataset.hex;
      els.spoolColorPicker.value = hex;
      els.spoolColorHex.value = hex;
    });
  }

  // Event listeners
  els.manageBtn.addEventListener("click", () => {
    state.manageMode = !state.manageMode;
    render();
  });

  els.shareBtn.addEventListener("click", async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Purple24 Filament Inventory",
          text: "View my current 3D printing filament spools:",
          url: shareUrl
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Read-only share link copied");
    } catch {
      showToast(shareUrl);
    }
  });

  els.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    els.clearSearchBtn.classList.toggle("hidden", !state.search);
    render();
  });

  els.clearSearchBtn.addEventListener("click", () => {
    state.search = "";
    els.searchInput.value = "";
    els.clearSearchBtn.classList.add("hidden");
    render();
  });

  els.materialChips.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mat]");
    if (!btn) return;
    state.materialFilter = btn.dataset.mat;
    render();
  });

  els.statusChips.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-status]");
    if (!btn) return;
    state.statusFilter = btn.dataset.status;
    render();
  });

  els.spoolList.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const { action, id, grams, group } = btn.dataset;

    if (action === "expand" && group) {
      state.expandedGroups.add(group);
      render();
      return;
    }
    if (action === "collapse" && group) {
      state.expandedGroups.delete(group);
      render();
      return;
    }

    const idx = state.spools.findIndex((s) => s.id === id);
    if (idx === -1) return;

    if (action === "sub") {
      const delta = Number(grams) || 0;
      state.spools[idx].remainingGrams = Math.max(0, (Number(state.spools[idx].remainingGrams) || 0) - delta);
      await persistInventory(`Deduct ${delta}g from ${state.spools[idx].colorName}`);
    } else if (action === "weigh") {
      openWeighModal(state.spools[idx]);
    } else if (action === "dup") {
      const copy = { ...state.spools[idx], id: `sp-${Date.now().toString(36)}` };
      state.spools.splice(idx + 1, 0, copy);
      await persistInventory(`Duplicate ${copy.brand} ${copy.colorName}`);
    } else if (action === "edit") {
      openSpoolModal(state.spools[idx]);
    } else if (action === "delete") {
      const name = state.spools[idx].colorName;
      if (!confirm(`Delete "${name}" from inventory?`)) return;
      state.spools.splice(idx, 1);
      await persistInventory(`Remove ${name} spool`);
    }
  });

  function syncGrossToRemaining() {
    if (els.spoolGrossWeight.value === "") return;
    const gross = Number(els.spoolGrossWeight.value) || 0;
    const empty = Number(els.spoolEmptyWeight.value) || 0;
    els.spoolRemaining.value = Math.max(0, gross - empty);
  }
  els.spoolGrossWeight.addEventListener("input", syncGrossToRemaining);
  els.spoolEmptyWeight.addEventListener("input", () => {
    const val = els.spoolEmptyWeight.value.trim();
    const expected = spoolWeightForType(els.spoolType.value, els.spoolBrand.value);
    if (val !== "" && expected !== null && Number(val) !== expected) {
      els.spoolType.value = "custom";
    }
    syncGrossToRemaining();
  });

  els.spoolType.addEventListener("change", () => {
    const w = spoolWeightForType(els.spoolType.value, els.spoolBrand.value);
    if (w !== null) {
      els.spoolEmptyWeight.value = w;
      syncGrossToRemaining();
    }
  });

  els.partialChips.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pct]");
    if (!btn) return;
    const pct = Number(btn.dataset.pct) || 0;
    const total = Math.max(1, Number(els.spoolTotal.value) || 1000);
    els.spoolGrossWeight.value = "";
    els.spoolRemaining.value = Math.round((total * pct) / 100);
  });

  els.closeWeighModal.addEventListener("click", closeWeighModal);
  els.cancelWeighBtn.addEventListener("click", closeWeighModal);
  els.weighGrossInput.addEventListener("input", updateWeighPreview);
  els.weighEmptyInput.addEventListener("input", () => {
    const val = els.weighEmptyInput.value.trim();
    const id = els.weighSpoolId.value;
    const sp = state.spools.find((s) => s.id === id);
    const expected = spoolWeightForType(els.weighSpoolType.value, sp?.brand);
    if (val !== "" && expected !== null && Number(val) !== expected) {
      els.weighSpoolType.value = "custom";
    }
    updateWeighPreview();
  });
  els.weighSpoolType.addEventListener("change", () => {
    const id = els.weighSpoolId.value;
    const sp = state.spools.find((s) => s.id === id);
    const w = spoolWeightForType(els.weighSpoolType.value, sp?.brand);
    if (w !== null) {
      els.weighEmptyInput.value = w;
      updateWeighPreview();
    }
  });
  els.weighForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = els.weighSpoolId.value;
    const idx = state.spools.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const gross = Number(els.weighGrossInput.value) || 0;
    const empty = Math.max(0, Number(els.weighEmptyInput.value) || 0);
    const rem = Math.max(0, gross - empty);
    state.spools[idx].spoolType = els.weighSpoolType.value;
    state.spools[idx].emptySpoolGrams = empty;
    state.spools[idx].remainingGrams = rem;
    closeWeighModal();
    await persistInventory(`Weigh ${state.spools[idx].colorName}: ${rem}g left`);
  });

  els.addSpoolBtn.addEventListener("click", () => openSpoolModal());
  els.closeSpoolModal.addEventListener("click", closeSpoolModal);
  els.cancelSpoolBtn.addEventListener("click", closeSpoolModal);

  els.spoolColorPicker.addEventListener("input", (e) => {
    els.spoolColorHex.value = e.target.value;
  });
  els.spoolColorHex.addEventListener("input", (e) => {
    if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
      els.spoolColorPicker.value = e.target.value;
    }
  });

  els.spoolForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = els.spoolId.value || `sp-${Date.now().toString(36)}`;
    const emptyRaw = els.spoolEmptyWeight.value.trim();
    const spool = {
      id,
      brand: els.spoolBrand.value.trim(),
      material: els.spoolMaterial.value,
      colorName: els.spoolColorName.value.trim(),
      colorHex: els.spoolColorHex.value.trim(),
      finish: els.spoolFinish.value,
      totalGrams: Math.max(1, Number(els.spoolTotal.value) || 1000),
      remainingGrams: Math.max(0, Number(els.spoolRemaining.value) || 0),
      spoolType: els.spoolType.value,
      emptySpoolGrams: emptyRaw === "" ? null : Math.max(0, Number(emptyRaw) || 0),
      spoolmanId: state.activeSpoolmanId || undefined,
      nozzleTemp: els.spoolNozzle.value.trim(),
      bedTemp: els.spoolBed.value.trim(),
      location: els.spoolLocation.value.trim(),
      notes: els.spoolNotes.value.trim()
    };

    const existingIdx = state.spools.findIndex((s) => s.id === id);
    if (existingIdx >= 0) {
      state.spools[existingIdx] = spool;
    } else {
      state.spools.unshift(spool);
    }
    closeSpoolModal();
    await persistInventory(`${existingIdx >= 0 ? "Update" : "Add"} ${spool.brand} ${spool.colorName}`);
  });

  els.syncSettingsBtn.addEventListener("click", openSyncModal);
  els.closeSyncModal.addEventListener("click", closeSyncModal);

  els.syncForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    state.sync = {
      repo: els.ghRepo.value.trim(),
      branch: els.ghBranch.value.trim(),
      path: els.ghPath.value.trim(),
      token: els.ghToken.value.trim()
    };
    state.fileSha = null;
    localStorage.setItem(STORAGE_SYNC_KEY, JSON.stringify(state.sync));
    closeSyncModal();
    await loadInventory();
    showToast(hasGitHubSync() ? "GitHub Sync configured" : "Saved without token (local mode)");
  });

  els.clearSyncBtn.addEventListener("click", () => {
    state.sync = { ...inferRepoDefaults(), token: "" };
    state.fileSha = null;
    localStorage.setItem(STORAGE_SYNC_KEY, JSON.stringify(state.sync));
    closeSyncModal();
    render();
    showToast("Switched to local draft mode");
  });

  els.exportBtn.addEventListener("click", () => {
    const doc = { version: 1, updatedAt: new Date().toISOString(), spools: state.spools };
    const blob = new Blob([JSON.stringify(doc, null, 2) + "\n"], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "spools.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  els.presetBrandPills.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset-brand]");
    if (!btn) return;
    state.presetBrand = btn.dataset.presetBrand;
    renderPresets();
  });

  els.presetSearch.addEventListener("input", (e) => {
    state.presetSearch = e.target.value;
    renderPresets();
  });

  els.presetResults.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset-key]");
    if (!btn) return;
    const key = btn.dataset.presetKey;
    const preset = state.presets.find((p) => `${p.brand}|${p.material}|${p.colorName}|${p.totalGrams}` === key);
    if (preset) applyPreset(preset);
  });

  initPresetSwatches();
  loadPresets();
  loadInventory();
})();
