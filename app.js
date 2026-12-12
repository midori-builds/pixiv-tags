const KEY = "pixivTagBoard.v1";
const BASE = "https://www.pixiv.net/tags/";

let state = load();
let editing = false;
// Selected tags in order. op = operator *before* this tag ("and" | "or"); unused for the first one.
let selected = [];

function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!s || !Array.isArray(s.groups)) {
    s = { groups: [{ id: uid(), name: "Uncategorized", collapsed: false, tags: [] }] };
  }
  return normalize(s);
}
function normalize(s) {
  s.groups.forEach(g => { g.id = g.id || uid(); g.tags = (g.tags || []).map(String); });
  s.searches = Array.isArray(s.searches) ? s.searches : [];
  s.searches.forEach(x => {
    x.id = x.id || uid();
    if (!Array.isArray(x.items)) {            // convert older {tags, mode} saves
      const op = x.mode === "any" ? "or" : "and";
      x.items = (x.tags || []).map(t => ({ tag: String(t), op }));
    }
    x.group = x.group === "and" ? "and" : "or";
    delete x.tags; delete x.mode;
  });
  s.prefs = Object.assign({ multi: false, mode: "all", savedCollapsed: false,
                            type: "all", rating: "all", newTab: false, group: "or", lang: "en" }, s.prefs || {});
  return s;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { alert(t("error.save", { msg: e.message })); }
}
function uid() { return Math.random().toString(36).slice(2, 10); }

// Accepts a raw tag, or a pixiv URL like https://www.pixiv.net/tags/xxx/artworks
function cleanTag(raw) {
  let t = raw.trim();
  const m = t.match(/pixiv\.net\/(?:[a-z]{2}\/)?tags\/([^/?#]+)/i);
  if (m) { try { t = decodeURIComponent(m[1]); } catch (e) { t = m[1]; } }
  return t.replace(/^#/, "").trim();
}

// Search options (2nd toolbar). Each type = path segment + optional type= param.
const TYPES = {
  all:         { path: "/artworks" },
  illust_anim: { path: "/illustrations" },
  illust:      { path: "/illustrations", type: "illust" },
  anim:        { path: "/illustrations", type: "ugoira" },
  comic:       { path: "/manga" },
  novels:      { path: "/novels" },
  collection:  { path: "/collections" },
};
const RATINGS = { all: null, safe: "safe", r18: "r18" };

function suffix() {
  const p = state.prefs;
  const t = TYPES[p.type] || TYPES.all;
  const params = [];
  if (RATINGS[p.rating]) params.push("mode=" + RATINGS[p.rating]);
  if (t.type) params.push("type=" + t.type);
  return t.path + (params.length ? "?" + params.join("&") : "");
}

// Split items into runs joined by the grouped operator.
// groupBy "or":  A + B OR C  →  [A] [B C]  →  A (B OR C)
// groupBy "and": A + B OR C  →  [A B] [C]  →  (A B) OR C
function segments(items, groupBy) {
  const segs = [];
  items.forEach((it, i) => {
    if (i === 0 || it.op !== groupBy) segs.push([it]);
    else segs[segs.length - 1].push(it);
  });
  return segs;
}
function queryText(items, groupBy = "or") {
  const segs = segments(items, groupBy);
  const inner = groupBy === "or" ? " OR " : " ";
  const outer = groupBy === "or" ? " " : " OR ";
  return segs.map(s => {
    const t = s.map(x => x.tag).join(inner);
    return segs.length > 1 && s.length > 1 ? "(" + t + ")" : t;   // brackets only where needed
  }).join(outer);
}
// Full-text search (pixiv.net/search?q=…), used for mixed +/OR searches because
// /tags/ links don't handle brackets reliably.
const SEARCH_TYPES = {
  all: "artwork", illust_anim: "illust_ugoira", illust: "illust", anim: "ugoira",
  comic: "manga", novels: "novel", collection: "artwork",   // no known collection type: falls back to all artworks
};
function fullTextUrl(q) {
  const p = state.prefs;
  let url = "https://www.pixiv.net/search?q=" + encodeURIComponent(q) +
            "&s_mode=tag&type=" + (SEARCH_TYPES[p.type] || "artwork") + "&r=1";
  if (RATINGS[p.rating]) url += "&mode=" + RATINGS[p.rating];
  return url;
}
function searchUrl(items, groupBy) {
  const q = queryText(items, groupBy);
  if (modeOf(items) === "mixed") return fullTextUrl(q);
  return BASE + encodeURIComponent(q) + suffix();
}
function tagUrl(tag) { return searchUrl([{ tag, op: "and" }]); }

// "all" | "any" | "mixed" for a list of items
function modeOf(items, fallback = "all") {
  const ops = items.slice(1).map(s => s.op);
  if (!ops.length) return fallback;
  if (ops.every(o => o === "and")) return "all";
  if (ops.every(o => o === "or")) return "any";
  return "mixed";
}
function isSel(tag) { return selected.some(s => s.tag === tag); }

function go(url) {
  if (state.prefs.newTab) window.open(url, "_blank", "noopener");
  else window.location.href = url;
}

const $groups = document.getElementById("groups");
const $optType = document.getElementById("optType");
const $optRating = document.getElementById("optRating");
$optType.onchange = () => { state.prefs.type = $optType.value; save(); render(); };
$optRating.onchange = () => { state.prefs.rating = $optRating.value; save(); render(); };

function makeChip(label, href) {
  const a = document.createElement("a");
  a.className = "tag";
  a.href = href;
  if (state.prefs.newTab) { a.target = "_blank"; a.rel = "noopener"; }
  a.title = href;
  a.appendChild(document.createTextNode(label));
  const x = document.createElement("span");
  x.className = "x"; x.textContent = "✕"; x.title = t("tag.remove");
  a.appendChild(x);
  return a;
}

function renderSaved(q) {
  const list = q
    ? state.searches.filter(s => s.name.toLowerCase().includes(q) || s.items.some(t => t.tag.toLowerCase().includes(q)))
    : state.searches;
  if (!list.length) return;

  const el = document.createElement("section");
  el.className = "group saved" + (state.prefs.savedCollapsed && !q ? " collapsed" : "");
  el.innerHTML = `<div class="ghead"><span class="caret">▾</span><span class="name">${t("savedSearches")}</span>
    <span class="count">${state.searches.length}</span></div>
    <div class="gbody"><div class="tags"></div></div>`;
  el.querySelector(".ghead").onclick = () => {
    state.prefs.savedCollapsed = !state.prefs.savedCollapsed; save(); render();
  };
  const wrap = el.querySelector(".tags");

  list.forEach(s => {
    const a = makeChip(s.name, searchUrl(s.items, s.group));
    a.classList.add("search");
    a.title = queryText(s.items, s.group);
    const badge = document.createElement("span");
    badge.className = "mode";
    badge.textContent = t("badge." + modeOf(s.items));
    a.insertBefore(badge, a.querySelector(".x"));

    a.addEventListener("click", e => {
      if (!editing) return;
      e.preventDefault();
      if (e.target.classList.contains("x")) {
        state.searches = state.searches.filter(x => x !== s);
      } else {
        const n = prompt(t("prompt.renameSearch"), s.name);
        if (n && n.trim()) s.name = n.trim();
      }
      save(); render();
    });
    wrap.appendChild(a);
  });
  $groups.appendChild(el);
}

function render() {
  const multi = state.prefs.multi;
  document.body.classList.toggle("editing", editing);
  document.body.classList.toggle("multi", multi && !editing);
  const eb = document.getElementById("editBtn");
  eb.classList.toggle("on", editing);
  eb.textContent = editing ? t("edit.done") : t("edit");
  const mb = document.getElementById("multiBtn");
  mb.classList.toggle("selon", multi);
  mb.setAttribute("aria-pressed", String(multi));
  document.querySelectorAll("#langSeg button").forEach(b => b.classList.toggle("active", b.dataset.lang === LANG));
  document.querySelectorAll("#tabSeg button").forEach(b =>
    b.classList.toggle("active", (b.dataset.newtab === "1") === !!state.prefs.newTab));
  const q = document.getElementById("filter").value.trim().toLowerCase();

  $optType.value = state.prefs.type;
  $optRating.value = state.prefs.rating;
  document.getElementById("urlPreview").textContent = decodeURI(tagUrl("tag"));

  $groups.innerHTML = "";
  renderSaved(q);

  state.groups.forEach((g, gi) => {
    const visibleTags = q ? g.tags.filter(t => t.toLowerCase().includes(q)) : g.tags;
    if (q && !visibleTags.length && !g.name.toLowerCase().includes(q)) return;

    const el = document.createElement("section");
    el.className = "group" + (g.collapsed && !q ? " collapsed" : "");
    el.dataset.gid = g.id;

    const head = document.createElement("div");
    head.className = "ghead";
    head.innerHTML = `<span class="caret">▾</span><span class="name"></span>
      <span class="count">${g.tags.length}</span>
      <span class="gactions">
        <button data-a="up" title="${t("group.up")}">↑</button>
        <button data-a="down" title="${t("group.down")}">↓</button>
        <button data-a="rename">${t("group.rename")}</button>
        <button data-a="delete">${t("group.delete")}</button>
      </span>`;
    head.querySelector(".name").textContent = g.name;
    head.addEventListener("click", e => {
      const a = e.target.dataset.a;
      if (!a) { g.collapsed = !g.collapsed; save(); render(); return; }
      e.stopPropagation();
      if (a === "up" && gi > 0) [state.groups[gi - 1], state.groups[gi]] = [state.groups[gi], state.groups[gi - 1]];
      if (a === "down" && gi < state.groups.length - 1) [state.groups[gi + 1], state.groups[gi]] = [state.groups[gi], state.groups[gi + 1]];
      if (a === "rename") {
        const n = prompt(t("prompt.renameGroup"), g.name);
        if (n && n.trim()) g.name = n.trim();
      }
      if (a === "delete") {
        if (!confirm(t("confirm.deleteGroup", { name: g.name, n: g.tags.length }))) return;
        state.groups.splice(gi, 1);
      }
      save(); render();
    });
    el.appendChild(head);

    const body = document.createElement("div");
    body.className = "gbody";
    const tagsEl = document.createElement("div");
    tagsEl.className = "tags";

    visibleTags.forEach(tag => {
      const a = makeChip(tag, tagUrl(tag));
      const x = a.querySelector(".x");
      if (isSel(tag)) a.classList.add("selected");

      a.addEventListener("click", e => {
        if (editing) {
          e.preventDefault();
          if (e.target === x) {
            g.tags = g.tags.filter(t => t !== tag);
          } else {
            const n = prompt(t("prompt.editTag"), tag);
            if (n === null) return;
            const c = cleanTag(n);
            if (c && !g.tags.includes(c)) {
              g.tags[g.tags.indexOf(tag)] = c;
              selected.forEach(s => { if (s.tag === tag) s.tag = c; });
            }
          }
          save(); render();
          return;
        }
        if (state.prefs.multi) {
          e.preventDefault();
          toggleSelect(tag);
        }
        // otherwise: normal link, opens pixiv
      });

      // drag to reorder / move between groups (edit mode only)
      a.draggable = editing;
      a.addEventListener("dragstart", e => {
        a.classList.add("dragging");
        e.dataTransfer.setData("text/x-tag", JSON.stringify({ gid: g.id, tag }));
      });
      a.addEventListener("dragend", () => a.classList.remove("dragging"));
      a.addEventListener("dragover", e => { if (editing) e.preventDefault(); });
      a.addEventListener("drop", e => {
        e.preventDefault(); e.stopPropagation();
        moveTag(e, g, g.tags.indexOf(tag));
      });
      tagsEl.appendChild(a);
    });
    tagsEl.appendChild(openAdd === g.id ? makeAddInput(g) : makeAddButton(g));
    body.appendChild(tagsEl);

    el.appendChild(body);

    el.addEventListener("dragover", e => { if (editing) { e.preventDefault(); el.classList.add("dragover"); } });
    el.addEventListener("dragleave", () => el.classList.remove("dragover"));
    el.addEventListener("drop", e => { e.preventDefault(); moveTag(e, g, g.tags.length); });

    $groups.appendChild(el);
  });

  if (!state.groups.length) {
    $groups.insertAdjacentHTML("beforeend", `<p class="empty">${escapeAttr(t("noGroups"))}</p>`);
  }
  renderBar();
}

function toggleSelect(tag) {
  const i = selected.findIndex(s => s.tag === tag);
  if (i >= 0) selected.splice(i, 1);
  else selected.push({ tag, op: modeOf(selected, state.prefs.mode) === "any" ? "or" : "and" });
  refreshSelection();
}
function refreshSelection() {
  // update chips in place (no full re-render, keeps scroll position)
  document.querySelectorAll("#groups a.tag:not(.search)").forEach(a => {
    a.classList.toggle("selected", isSel(a.firstChild.textContent));
  });
  renderBar();
}

const $selList = document.getElementById("selList");
let dragFrom = null;

function makeOp(it) {
  const o = document.createElement("span");
  o.className = "op " + it.op;
  o.textContent = it.op === "or" ? "OR" : "+";
  o.title = t("bar.op.title");
  o.onclick = () => { it.op = it.op === "or" ? "and" : "or"; renderBar(); };
  return o;
}

function makeSelChip(it, i) {
  const c = document.createElement("span");
  c.className = "chip"; c.draggable = true; c.title = t("bar.chip.title");
  c.appendChild(document.createTextNode(it.tag));
  const x = document.createElement("span");
  x.className = "cx"; x.textContent = "✕"; x.title = t("bar.chip.remove");
  x.onclick = () => toggleSelect(it.tag);
  c.appendChild(x);

  c.addEventListener("dragstart", e => {
    dragFrom = i; c.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/x-sel", String(i));
  });
  c.addEventListener("dragend", () => { dragFrom = null; clearDropMarks(); renderBar(); });
  c.addEventListener("dragover", e => {
    if (dragFrom === null) return;
    e.preventDefault(); e.stopPropagation();
    const r = c.getBoundingClientRect();
    const before = e.clientX < r.left + r.width / 2;
    clearDropMarks();
    c.classList.add(before ? "drop-before" : "drop-after");
  });
  c.addEventListener("drop", e => {
    if (dragFrom === null) return;
    e.preventDefault(); e.stopPropagation();
    const r = c.getBoundingClientRect();
    moveSel(dragFrom, e.clientX < r.left + r.width / 2 ? i : i + 1);
  });
  return c;
}
function clearDropMarks() {
  $selList.querySelectorAll(".drop-before, .drop-after").forEach(el => el.classList.remove("drop-before", "drop-after"));
}
// Moves the tag together with its operator.
function moveSel(from, to) {
  if (to > from) to--;
  const [it] = selected.splice(from, 1);
  selected.splice(to, 0, it);
  dragFrom = null;
  renderBar();
}
$selList.addEventListener("dragover", e => { if (dragFrom !== null) e.preventDefault(); });
$selList.addEventListener("drop", e => {          // dropped on empty space → move to end
  if (dragFrom === null) return;
  e.preventDefault(); moveSel(dragFrom, selected.length);
});

function renderBar() {
  const groupBy = state.prefs.group;
  const mode = modeOf(selected, state.prefs.mode);
  $selList.innerHTML = "";
  if (!selected.length) {
    $selList.innerHTML = `<span class="empty">${t("bar.empty")}</span>`;
  }
  const segs = segments(selected, groupBy);
  const boxed = segs.length > 1;
  let idx = 0;
  segs.forEach(seg => {
    const box = boxed && seg.length > 1 ? document.createElement("span") : null;
    if (box) box.className = "grp";
    seg.forEach((it, j) => {
      const i = idx++;
      if (i > 0) (j === 0 ? $selList : (box || $selList)).appendChild(makeOp(it));
      if (j === 0 && box) $selList.appendChild(box);
      (box || $selList).appendChild(makeSelChip(it, i));
    });
  });

  const q = selected.length ? queryText(selected, groupBy) : "";
  const qp = document.getElementById("queryPreview");
  qp.textContent = q; qp.title = q;
  document.querySelectorAll("#modeSeg button").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
  document.querySelectorAll("#groupSeg button").forEach(b => b.classList.toggle("active", b.dataset.group === groupBy));
  document.getElementById("groupWrap").classList.toggle("dim", mode !== "mixed");
  ["searchBtn", "saveSearchBtn", "clearBtn"].forEach(id => document.getElementById(id).disabled = !selected.length);
  document.getElementById("searchBtn").title = selected.length ? searchUrl(selected, groupBy) : "";
}

function moveTag(e, toGroup, toIndex) {
  let data;
  try { data = JSON.parse(e.dataTransfer.getData("text/x-tag")); } catch (_) { return; }
  const from = state.groups.find(x => x.id === data.gid);
  if (!from) return;
  const fromIndex = from.tags.indexOf(data.tag);
  if (fromIndex < 0) return;
  if (from !== toGroup && toGroup.tags.includes(data.tag)) { render(); return; }
  from.tags.splice(fromIndex, 1);
  if (from === toGroup && fromIndex < toIndex) toIndex--;
  toGroup.tags.splice(Math.max(0, toIndex), 0, data.tag);
  save(); render();
}

// "+" at the end of a group's tags → turns into a text box
let openAdd = null;   // id of the group whose add box is open
function makeAddButton(g) {
  const b = document.createElement("button");
  b.className = "addbtn"; b.textContent = "+"; b.title = t("tag.add");
  b.onclick = () => { openAdd = g.id; render(); focusAdd(g.id); };
  return b;
}
function makeAddInput(g) {
  const inp = document.createElement("input");
  inp.type = "text"; inp.className = "addinline";
  inp.placeholder = t("tag.addPlaceholder");
  const close = () => { openAdd = null; render(); };
  inp.addEventListener("keydown", e => {
    if (e.key === "Escape") return close();
    if (e.key !== "Enter") return;
    const parts = inp.value.split(/[,\n、，]/).map(cleanTag).filter(Boolean);
    let added = 0;
    parts.forEach(p => { if (!g.tags.includes(p)) { g.tags.push(p); added++; } });
    if (added) { save(); render(); focusAdd(g.id); }   // stays open for the next one
    else if (!inp.value.trim()) close();
    else inp.select();
  });
  // clicking elsewhere closes it, unless something is typed
  inp.addEventListener("blur", () => setTimeout(() => {
    const cur = $groups.querySelector(`[data-gid="${g.id}"] .addinline`);
    if (openAdd === g.id && cur && document.activeElement !== cur && !cur.value.trim()) close();
  }, 0));
  return inp;
}
function focusAdd(gid) {
  const i = $groups.querySelector(`[data-gid="${gid}"] .addinline`);
  if (i) i.focus();
}
function escapeAttr(s) { return s.replace(/[&"<>]/g, c => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" }[c])); }

// header controls
function addGroup() {
  const n = prompt(t("prompt.newGroup"));
  if (!n || !n.trim()) return;
  const g = { id: uid(), name: n.trim(), collapsed: false, tags: [] };
  state.groups.push(g);
  openAdd = g.id;                     // ready to type its first tags
  save(); render(); focusAdd(g.id);
}
document.getElementById("addGroupBtn").onclick = addGroup;

document.getElementById("editBtn").onclick = () => { editing = !editing; render(); };
// language
function setLang(lang) {
  state.prefs.lang = lang;
  save(); applyI18n(lang); render();
}
document.querySelectorAll("#langSeg button").forEach(b => b.onclick = () => setLang(b.dataset.lang));

document.querySelectorAll("#tabSeg button").forEach(b => b.onclick = () => {
  state.prefs.newTab = b.dataset.newtab === "1"; save(); render();
});

// settings panel
function setSettings(open) {
  document.body.classList.toggle("settings-open", open);
  document.getElementById("settings").setAttribute("aria-hidden", String(!open));
}
document.getElementById("settingsBtn").onclick = () => setSettings(true);
document.getElementById("settingsClose").onclick = () => setSettings(false);
document.getElementById("settingsBackdrop").onclick = () => setSettings(false);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && document.body.classList.contains("settings-open")) setSettings(false);
});
document.getElementById("multiBtn").onclick = () => {
  state.prefs.multi = !state.prefs.multi;
  if (!state.prefs.multi) selected = [];
  if (state.prefs.multi && editing) editing = false;
  save(); render();
};
document.getElementById("filter").addEventListener("input", render);

// bottom bar
document.querySelectorAll("#modeSeg button").forEach(b => b.onclick = () => {
  state.prefs.mode = b.dataset.mode;
  const op = b.dataset.mode === "any" ? "or" : "and";
  selected.forEach(s => s.op = op);            // reset every operator
  save(); renderBar();
});
document.querySelectorAll("#groupSeg button").forEach(b => b.onclick = () => {
  state.prefs.group = b.dataset.group; save(); renderBar();
});
document.getElementById("clearBtn").onclick = () => { selected = []; render(); };
document.getElementById("searchBtn").onclick = () => {
  if (selected.length) go(searchUrl(selected, state.prefs.group));
};
document.getElementById("saveSearchBtn").onclick = () => {
  if (!selected.length) return;
  const group = state.prefs.group;
  const def = queryText(selected, group);
  const name = prompt(t("prompt.nameSearch"), def);
  if (name === null) return;
  state.searches.push({ id: uid(), name: name.trim() || def, items: selected.map(s => ({ ...s })), group });
  state.prefs.savedCollapsed = false;
  save(); render();
};

document.addEventListener("keydown", e => {
  if (e.target.tagName === "INPUT") {
    if (e.key === "Escape" && e.target.id === "filter") { e.target.value = ""; render(); e.target.blur(); }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

  // a Type/Rating menu has focus: arrows work as normal, Esc leaves it,
  // and shortcut letters still work instead of jumping to an option
  if (e.target.tagName === "SELECT") {
    if (k === "Escape") { e.target.blur(); return; }
    if (!(k in SHORTCUTS)) return;
    e.target.blur();
  }

  const settingsOpen = document.body.classList.contains("settings-open");
  if (settingsOpen && k !== "s") return;          // only S (or Esc) while the panel is open

  if (k in SHORTCUTS) { e.preventDefault(); SHORTCUTS[k](); return; }
  if (k === "Enter" && state.prefs.multi && selected.length && e.target.tagName !== "BUTTON")
    go(searchUrl(selected, state.prefs.group));
});

function setAllCollapsed(c) {
  state.groups.forEach(g => g.collapsed = c);
  state.prefs.savedCollapsed = c;
  save(); render();
}
document.getElementById("collapseAllBtn").onclick = () => setAllCollapsed(true);
document.getElementById("expandAllBtn").onclick = () => setAllCollapsed(false);

function openMenu(sel) {
  sel.focus();
  try { sel.showPicker(); } catch (_) {}   // opens the list where supported; otherwise arrows still change it
}
const SHORTCUTS = {
  "/": () => document.getElementById("filter").focus(),
  m: () => document.getElementById("multiBtn").click(),
  g: () => document.getElementById("addGroupBtn").click(),
  e: () => document.getElementById("editBtn").click(),
  s: () => setSettings(!document.body.classList.contains("settings-open")),
  t: () => openMenu(document.getElementById("optType")),
  r: () => openMenu(document.getElementById("optRating")),
  c: () => setAllCollapsed(true),
  x: () => setAllCollapsed(false),
};

document.getElementById("exportBtn").onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pixiv-tags-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
document.getElementById("importBtn").onclick = () => document.getElementById("importFile").click();
document.getElementById("importFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.groups)) throw new Error(t("error.notBackup"));
    if (!confirm(t("confirm.import"))) return;
    state = normalize(data); selected = []; save(); render();
  } catch (err) { alert(t("error.import", { msg: err.message })); }
};

// keep multiple open tabs in sync
window.addEventListener("storage", e => { if (e.key === KEY) { state = load(); applyI18n(state.prefs.lang); render(); } });

applyI18n(state.prefs.lang);
render();
