/* Create post: publishes writing posts and projects straight to GitHub via
   the Contents API. Token lives in this browser only. Includes a live preview
   that updates as you type so you can see exactly how it will look on the
   published site. */
(function () {
"use strict";
var OWNER = "lucky10-au", REPO = "Luca", BRANCH = "main";
var API = "https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/";
var RAW = "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/" + BRANCH + "/";
var CAROUSEL_END = "      <!-- ADMIN:CAROUSEL-END -->";
var GRID_END = "      <!-- ADMIN:GRID-END -->";
var WRITING_END = "    <!-- ADMIN:WRITING-END -->";

function $(id) { return document.getElementById(id); }
function log(m) {
  var el = $("log");
  el.textContent += m + "\n";
  el.scrollTop = el.scrollHeight;
}
var statusTimer = null;
function status(msg, kind) {
  var el = $("status");
  if (!el) return;
  clearTimeout(statusTimer);
  el.textContent = msg || "";
  el.className = kind || "";
  el.hidden = !msg;
  if (msg) statusTimer = setTimeout(function () { el.hidden = true; }, 9000);
}
function busy(btn, on, label) {
  if (!btn) return;
  if (on) {
    btn.setAttribute("data-label", btn.textContent);
    btn.textContent = label || "Working…";
    btn.disabled = true;
  } else {
    btn.textContent = btn.getAttribute("data-label") || btn.textContent;
    btn.disabled = false;
  }
}
function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;")
          .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function b64e(s) { return btoa(unescape(encodeURIComponent(s))); }
function b64d(b) {
  b = b.replace(/\s/g, "");
  return decodeURIComponent(Array.prototype.map.call(atob(b), function (c) {
    return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
  }).join(""));
}
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "untitled";
}
function token() { return localStorage.getItem("blog-admin-token") || ""; }
async function api(method, path, body) {
  var opt = { method: method,
    cache: "no-store",
    headers: { "Accept": "application/vnd.github+json",
               "Authorization": "Bearer " + token() } };
  if (body !== undefined) {
    opt.headers["Content-Type"] = "application/json";
    opt.body = JSON.stringify(body);
  }
  var r = await fetch(API + path, opt);
  if (!r.ok) {
    var t = await r.text();
    var e = new Error(method + " " + path + " -> " + r.status + " " + t.slice(0, 160));
    e.status = r.status;
    throw e;
  }
  return r.json();
}
async function getFile(path) {
  var j = await api("GET", path + "?ref=" + BRANCH);
  return { sha: j.sha, text: b64d(j.content || "") };
}
async function putFile(path, text, sha, message) {
  var body = { message: message, content: b64e(text), branch: BRANCH };
  if (sha) body.sha = sha;
  var res = await api("PUT", path, body);
  log("saved " + path + (res && res.commit ? " · " + res.commit.sha.slice(0, 7) : ""));
  return res;
}
// Read a file, transform it, write it back. If GitHub says the sha is stale
// (409), re-read and try again with the fresh content and sha.
async function updateFile(path, transform, message) {
  var lastErr;
  for (var attempt = 0; attempt < 4; attempt++) {
    var f = await getFile(path);
    try {
      return await putFile(path, transform(f.text), f.sha, message);
    } catch (e) {
      lastErr = e;
      if (e.status !== 409) throw e;
      log("retrying " + path + " after a stale sha");
    }
  }
  throw lastErr;
}
// Binary files (images) are already base64 — send them as-is, never re-encode.
async function putBinary(path, b64, message) {
  var body = { message: message, content: b64, branch: BRANCH };
  var res = await api("PUT", path, body);
  log("saved " + path + (res && res.commit ? " · " + res.commit.sha.slice(0, 7) : ""));
  return res;
}
function postPage(o) {
  // o: {slug,title,meta,img,paras[]}
  var body = o.paras.map(function (p, i) {
    return "    <p data-content=\"posts." + o.slug + ".body" + (i + 1) + "\">" + esc(p) + "</p>";
  }).join("\n");
  return "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" +
    "<title data-content=\"tabs." + o.slug + "\">" + esc(o.title) + " — Luca</title>\n" +
    "<meta name=\"description\" content=\"" + esc(o.title) + " by Luca.\">\n" +
    "<link rel=\"icon\" href=\"data:,\">\n" +
    "<link rel=\"stylesheet\" href=\"../style.css?v=12\">\n</head>\n<body>\n<main>\n" +
    "  <header class=\"site-head\">\n    <a class=\"brand\" href=\"../\" data-content=\"site.brand\">Luca</a>\n" +
    "    <nav>\n      <a href=\"../projects.html\" data-content=\"site.nav.work\">Work</a>\n" +
    "      <a href=\"../about.html\" data-content=\"site.nav.about\">About</a>\n" +
    "      <a href=\"../writing.html\" data-content=\"site.nav.writing\">Writing</a>\n    </nav>\n  </header>\n" +
    "  <article>\n    <img class=\"hero-img\" src=\"../img/" + o.img + "\" alt=\"\">\n" +
    "    <h1 data-content=\"posts." + o.slug + ".title\">" + esc(o.title) + "</h1>\n" +
    "    <time data-content=\"posts." + o.slug + ".meta\">" + esc(o.meta) + "</time>\n" + body + "\n" +
    "  </article>\n</main>\n<script src=\"../content.js?v=13\" defer><\/script>\n</body>\n</html>\n";
}
function carouselFigure(o, i) {
  return "      <figure>\n" +
    "        <a href=\"posts/" + o.slug + ".html\"><img src=\"img/" + o.img + "\" alt=\"" + esc(o.title) + "\" loading=\"lazy\"></a>\n" +
    "        <figcaption><span class=\"name\" data-content=\"projects.items." + i + ".name\">" + esc(o.title) +
    "</span><span class=\"desc\" data-content=\"projects.items." + i + ".meta\">" + esc(o.meta) + "</span></figcaption>\n" +
    "      </figure>";
}
function gridTile(o, i) {
  return "      <figure><a href=\"posts/" + o.slug + ".html\"><img src=\"img/" + o.img + "\" alt=\"" + esc(o.title) +
    "\" loading=\"lazy\"></a><figcaption><span class=\"name\" data-content=\"projects.items." + i + ".name\">" + esc(o.title) +
    "</span><span class=\"desc\" data-content=\"projects.items." + i + ".meta\">" + esc(o.meta) + "</span></figcaption></figure>";
}
function writingRow(o) {
  return "    <a class=\"row\" href=\"posts/" + o.slug + ".html\"><span class=\"name\">" + esc(o.title) +
    "</span><span class=\"desc\">" + esc(o.meta) + "</span><span class=\"go\">&rarr;</span></a>";
}

// ---- auth ----
var lockTimer = null;
function setLocked(locked, msg) {
  $("form").hidden = locked;
  $("save-post").disabled = locked;
  if (msg) log(msg);
}
function disarmLock() { if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; } }
function armLock() {
  disarmLock();
  lockTimer = setTimeout(function () {
    localStorage.removeItem("blog-admin-token");
    setLocked(true);
    $("token-status").textContent = "locked after 15 idle minutes — enter the token again";
    log("auto-locked after 15 idle minutes");
  }, 15 * 60 * 1000);
}
["click", "keydown"].forEach(function (ev) {
  document.addEventListener(ev, function () { if (token()) armLock(); },
    { capture: true, passive: true });
});
async function verify() {
  if (!token()) {
    setLocked(true);
    $("token-status").textContent = "no token";
    return false;
  }
  try {
    var r = await fetch("https://api.github.com/repos/" + OWNER + "/" + REPO,
      { headers: { "Authorization": "Bearer " + token(),
                   "Accept": "application/vnd.github+json" } });
    if (r.status === 401) {
      localStorage.removeItem("blog-admin-token");
      throw new Error("GitHub rejected the token — it has been forgotten, paste a valid one");
    }
    if (!r.ok) throw new Error("GitHub answered HTTP " + r.status + " for " + OWNER + "/" + REPO);
    var j = await r.json();
    var canWrite = !!(j.permissions && j.permissions.push);
    if (!canWrite) {
      setLocked(true);
      $("token-status").textContent = "token verified but cannot write to " + OWNER + "/" + REPO;
      log("ERROR: this token is read-only for this repo — it needs Contents read & write");
      return false;
    }
    setLocked(false);
    $("token-status").textContent = "token verified — read & write unlocked";
    armLock();
    return true;
  } catch (e) {
    setLocked(true);
    $("token-status").textContent = e.message;
    log("ERROR: " + e.message);
    return false;
  }
}
$("token-save").onclick = async function () {
  var v = $("token").value.trim();
  if (!v) return;
  localStorage.setItem("blog-admin-token", v);
  $("token").value = "";
  await verify();
};
$("token-clear").onclick = function () {
  localStorage.removeItem("blog-admin-token");
  disarmLock();
  setLocked(true);
  $("token-status").textContent = "no token";
  log("token forgotten");
};

// ---- images ----
var imageNames = [];
function fillImageSelects() {
  var sel = $("c-img"), keep = sel.value;
  sel.textContent = "";
  imageNames.forEach(function (n) {
    var o = document.createElement("option");
    o.value = n; o.textContent = n;
    sel.appendChild(o);
  });
  if (imageNames.indexOf(keep) !== -1) sel.value = keep;
}
async function loadImages() {
  var names = ["about-hero.svg", "post-hero.svg", "project-1.svg",
    "project-2.svg", "project-3.svg", "project-4.svg", "project-5.svg",
    "project-6.svg", "project-7.svg"];
  try {
    var j = await api("GET", "img?ref=" + BRANCH);
    var live = j.filter(function (f) { return f.type === "file"; }).map(function (f) { return f.name; });
    if (live.length) names = live;
  } catch (e) { log("image list: using built-in set (" + e.message.slice(0, 60) + ")"); }
  imageNames = names;
  fillImageSelects();
}
async function readUpload(input) {
  if (!input.files || !input.files[0]) return null;
  var f = input.files[0];
  if (!/\.(png|jpe?g|gif|webp|svg)$/i.test(f.name)) throw new Error("image must be png/jpg/gif/webp/svg");
  if (f.size > 8 * 1024 * 1024) throw new Error("image is larger than 8 MB — resize it first");
  var name = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
  var dataUrl = await new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { res(r.result); };
    r.onerror = rej;
    r.readAsDataURL(f);
  });
  return { name: name, b64: dataUrl.split(",", 2)[1] };
}
async function freeImageName(name) {
  var dot = name.lastIndexOf("."), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
  var candidate = name, n = 2;
  for (;;) {
    try {
      await api("GET", "img/" + encodeURIComponent(candidate) + "?ref=" + BRANCH);
      candidate = base + "-" + (n++) + ext;
    } catch (e) {
      if (e.status === 404) return candidate;
      throw e;
    }
  }
}

// ---- live preview ----
var uploadUrl = null;
function clearUploadUrl() {
  if (uploadUrl) { URL.revokeObjectURL(uploadUrl); uploadUrl = null; }
}
function previewImgSrc() {
  var f = $("c-upload").files && $("c-upload").files[0];
  if (f) {
    if (!uploadUrl) uploadUrl = URL.createObjectURL(f);
    return uploadUrl;
  }
  var img = $("c-img").value;
  return img ? "img/" + img : "";
}
function updatePreview() {
  var title = $("c-title").value.trim() || "Title";
  var meta = $("c-meta").value.trim() || "Meta line";
  var src = previewImgSrc();
  var body = $("c-body").value;
  var paras = body.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);

  $("prev-title").textContent = title;
  $("prev-meta").textContent = meta;

  var article = $("preview").querySelector("article");
  var hero = article.querySelector(".preview-hero-img, .preview-hero-placeholder");
  var node;
  if (src) {
    node = document.createElement("img");
    node.className = "preview-hero-img";
    node.src = src;
    node.alt = "";
    node.style.width = "100%";
    node.style.aspectRatio = "3 / 2";
    node.style.objectFit = "cover";
    node.style.display = "block";
    node.style.background = "var(--line)";
    node.style.borderRadius = "8px";
  } else {
    node = document.createElement("div");
    node.className = "preview-hero-placeholder";
    node.textContent = "Hero image appears here";
  }
  if (hero) hero.replaceWith(node);
  else article.insertBefore(node, article.firstChild);

  article.querySelectorAll("p").forEach(function (p) { p.remove(); });
  paras.forEach(function (p) {
    var pe = document.createElement("p");
    pe.textContent = p;
    article.appendChild(pe);
  });
}

["c-title", "c-meta", "c-body", "c-img"].forEach(function (id) {
  $(id).addEventListener("input", updatePreview);
  $(id).addEventListener("change", updatePreview);
});
$("c-upload").addEventListener("change", function () {
  // Show the chosen file in the preview straight away; the real upload happens on publish.
  clearUploadUrl();
  updatePreview();
});

// ---- edit existing ----
var editSlug = null, editTitle = "", editProjectIndex = -1, postsCache = null;

async function fetchContentJson() {
  var r = await fetch(RAW + "content.json?t=" + Date.now());
  if (!r.ok) throw new Error("could not load content.json (" + r.status + ")");
  return r.json();
}
async function loadPostOptions() {
  try {
    postsCache = await fetchContentJson();
    var sel = $("c-post");
    sel.textContent = "";
    var blank = document.createElement("option");
    blank.value = ""; blank.textContent = "— New post —";
    sel.appendChild(blank);
    var slugs = Object.keys(postsCache.posts);
    slugs.sort(function (a, b) {
      return String(postsCache.posts[a].title).localeCompare(String(postsCache.posts[b].title));
    });
    slugs.forEach(function (s) {
      var o = document.createElement("option");
      o.value = s; o.textContent = postsCache.posts[s].title;
      sel.appendChild(o);
    });
  } catch (e) { log("post list: " + e.message); }
}
function pickImage(name) {
  if (imageNames.indexOf(name) === -1) { imageNames.push(name); fillImageSelects(); }
  $("c-img").value = name;
}
function setType(kind, editing) {
  $("type-writing").className = kind === "writing" ? "active" : "";
  $("type-project").className = kind === "project" ? "active" : "";
  $("c-meta").placeholder = kind === "project" ? "Product design — 2027" : "Oct 2026";
  $("save-post").textContent = editing ? "Save changes"
    : (kind === "project" ? "Publish project" : "Publish post");
  $("delete-post").hidden = !editing;
  $("delete-post").textContent = kind === "project" ? "Delete project" : "Delete post";
  $("type-writing").disabled = !!editing;
  $("type-project").disabled = !!editing;
}
async function loadForEdit(slug) {
  if (!postsCache) postsCache = await fetchContentJson();
  var p = postsCache.posts[slug];
  if (!p) throw new Error("no post called " + slug);
  $("c-title").value = p.title || "";
  $("c-meta").value = p.meta || "";
  var bodies = [];
  for (var i = 1; p["body" + i] !== undefined; i++) bodies.push(p["body" + i]);
  $("c-body").value = bodies.join("\n\n");
  $("c-upload").value = "";
  clearUploadUrl();
  var pi = -1, items = (postsCache.projects && postsCache.projects.items) || [];
  items.forEach(function (it, k) { if (it.name === p.title) pi = k; });
  editSlug = slug; editTitle = p.title; editProjectIndex = pi;
  setType(pi >= 0 ? "project" : "writing", true);
  try {
    var r = await fetch(RAW + "posts/" + slug + ".html?t=" + Date.now());
    if (r.ok) {
      var m = (await r.text()).match(/<img class="hero-img" src="\.\.\/img\/([^"]+)"/);
      if (m) pickImage(m[1]);
    }
  } catch (e) { log("hero image: " + e.message); }
  updatePreview();
}
function exitEditMode(keepFields) {
  editSlug = null; editTitle = ""; editProjectIndex = -1;
  $("c-post").value = "";
  setType("writing", false);
  if (!keepFields) {
    ["c-title", "c-meta", "c-body"].forEach(function (id) { $(id).value = ""; });
    $("c-upload").value = "";
    clearUploadUrl();
  }
  updatePreview();
}
$("c-post").addEventListener("change", function () {
  var slug = this.value;
  if (!slug) {
    exitEditMode(false);
    if ($("c-img").options.length) $("c-img").selectedIndex = 0;
    return;
  }
  loadForEdit(slug).catch(function (e) { status(e.message, "err"); log("ERROR: " + e.message); });
});

// ---- type toggle ----
$("type-writing").onclick = function () { if (editSlug) return; setType("writing", false); updatePreview(); };
$("type-project").onclick = function () { if (editSlug) return; setType("project", false); updatePreview(); };

// ---- clear ----
$("clear-form").onclick = function () {
  exitEditMode(false);
  if ($("c-img").options.length) $("c-img").selectedIndex = 0;
};

// ---- delete ----
// After removing a project, the data-content indices in the carousel and grid
// must count up again from 0 so the JSON and the markup stay aligned.
function renumberItems(html) {
  var i = -1;
  return html.replace(/data-content="projects\.items\.\d+\.(name|meta)"/g,
    function (m, field) {
      if (field === "name") i++;
      if (i < 0) i = 0;
      return 'data-content="projects.items.' + i + '.' + field + '"';
    });
}

$("delete-post").onclick = async function () {
  if (!needToken() || !editSlug) return;
  var btn = this;
  if (btn.disabled) return;
  var slug = editSlug;
  var title = editTitle || $("c-title").value.trim() || slug;
  var wasProject = editProjectIndex >= 0;
  if (!confirm('Delete "' + title + '"? This removes posts/' + slug +
    '.html and its listing on the site. It cannot be undone.')) return;

  busy(btn, true, "Deleting…");
  status("");
  try {
    var cj = await getFile("content.json");
    var j = JSON.parse(cj.text);
    var ix = await getFile("index.html");
    var px = wasProject ? await getFile("projects.html") : null;
    var postFile = null;
    try { postFile = await getFile("posts/" + slug + ".html"); }
    catch (e) { if (e.status !== 404) throw e; }

    delete j.posts[slug];
    delete j.tabs[slug];
    if (wasProject) {
      j.projects.items = j.projects.items.filter(function (it) { return it.name !== title; });
    }

    var figRe = new RegExp('<figure>\\s*<a href="posts/' + slug + '\\.html">[\\s\\S]*?</figure>');
    var rowRe = new RegExp('\\s*<a class="row" href="posts/' + slug + '\\.html">[\\s\\S]*?</a>');

    await putFile("content.json", JSON.stringify(j, null, 2) + "\n", cj.sha,
      "Delete " + slug + " via admin");
    await updateFile("index.html", function (t) {
      return wasProject ? renumberItems(t.replace(figRe, "")) : t.replace(rowRe, "");
    }, "Remove " + slug + " from index via admin");
    if (wasProject) {
      await updateFile("projects.html", function (t) {
        return renumberItems(t.replace(figRe, ""));
      }, "Remove " + slug + " from grid via admin");
    }
    if (postFile) {
      await api("DELETE", "posts/" + slug + ".html",
        { message: "Delete post page " + slug + " via admin", sha: postFile.sha, branch: BRANCH });
      log("removed posts/" + slug + ".html");
    }

    status("\"" + title + "\" deleted.", "ok");
    log("deleted: " + (wasProject ? "project" : "post") + " " + slug);
    exitEditMode(false);
    if ($("c-img").options.length) $("c-img").selectedIndex = 0;
    loadPostOptions().catch(function () {});
  } catch (e) {
    status(e.message, "err");
    log("ERROR: " + e.message);
  } finally {
    busy(btn, false);
  }
};

// ---- publish ----
function needToken() {
  if (!token()) { log("no token saved — add one above first"); return false; }
  return true;
}

$("save-post").onclick = async function () {
  if (!needToken()) return;
  var btn = this;
  if (btn.disabled) return;
  busy(btn, true, "Publishing…");
  status("");
  try {
    var isEditing = !!editSlug;
    var isProject = $("type-project").className === "active";
    var title = $("c-title").value.trim(), meta = $("c-meta").value.trim();
    if (!title || !meta) throw new Error("title and meta are required");
    var slug = isEditing ? editSlug : slugify(title);
    var paras = $("c-body").value.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!paras.length) throw new Error("at least one paragraph is required");
    var up = await readUpload($("c-upload"));
    var img = up ? await freeImageName(up.name) : $("c-img").value;
    if (!img) throw new Error("choose an image");

    // Preflight: read every file this publish touches before the first commit,
    // so a taken slug, a missing post or a missing marker fails cleanly instead
    // of leaving a half-published post in the repo.
    var cj = await getFile("content.json");
    var j = JSON.parse(cj.text);
    var postSha = null;
    if (isEditing) {
      if (!j.posts[slug]) throw new Error("content.json no longer has posts." + slug);
      postSha = (await getFile("posts/" + slug + ".html")).sha;
    } else {
      if (j.posts[slug]) throw new Error("content.json already has posts." + slug);
      try {
        await api("GET", "posts/" + slug + ".html?ref=" + BRANCH);
        throw new Error("posts/" + slug + ".html already exists");
      } catch (e) { if (e.status !== 404) throw e; }
    }
    var ix = await getFile("index.html");
    if (!isEditing && ix.text.indexOf(isProject ? CAROUSEL_END : WRITING_END) === -1)
      throw new Error("an ADMIN marker is missing from index.html");
    var px = null;
    if (isProject) {
      px = await getFile("projects.html");
      if (!isEditing && px.text.indexOf(GRID_END) === -1)
        throw new Error("ADMIN:GRID-END marker is missing from projects.html");
    }

    if (!confirm((isEditing ? "Save changes to \"" : "Publish \"") + title +
      "\"? This writes several commits to the repo.")) return;

    // Build all content.json changes in memory first.
    var entry = { title: title, meta: meta };
    paras.forEach(function (p, i) { entry["body" + (i + 1)] = p; });
    j.posts[slug] = entry;
    j.tabs[slug] = title + " — Luca";
    if (isProject && !isEditing) j.projects.items.push({ name: title, meta: meta });
    if (isProject && isEditing && editProjectIndex >= 0)
      j.projects.items[editProjectIndex] = { name: title, meta: meta };

    var o = { slug: slug, img: img, title: title, meta: meta, paras: paras };
    var verb = isEditing ? "Update" : "Add";

    // Upload image first.
    if (up) await putBinary("img/" + img, up.b64, "Add image " + img + " via admin");

    // Write the post page (existing sha when editing, so the commit replaces it).
    await putFile("posts/" + slug + ".html", postPage(o), postSha,
      verb + " " + (isProject ? "project" : "post") + " " + slug + " via admin");

    await putFile("content.json", JSON.stringify(j, null, 2) + "\n", cj.sha,
      verb + " " + (isProject ? "project" : "post") + " " + slug + " via admin");

    // Keep the listing pages in step with the new title/meta/image.
    if (isProject) {
      var idx = isEditing ? editProjectIndex : j.projects.items.length - 1;
      if (idx < 0) idx = 0;
      var figRe = new RegExp('<figure>\\s*<a href="posts/' + slug + '\\.html">[\\s\\S]*?</figure>');
      await updateFile("index.html", function (t) {
        return isEditing ? t.replace(figRe, carouselFigure(o, idx))
                         : t.replace(CAROUSEL_END, carouselFigure(o, idx) + "\n" + CAROUSEL_END);
      }, verb + " project " + slug + " in carousel via admin");
      await updateFile("projects.html", function (t) {
        return isEditing ? t.replace(figRe, gridTile(o, idx))
                         : t.replace(GRID_END, gridTile(o, idx) + "\n" + GRID_END);
      }, verb + " project " + slug + " in grid via admin");
    } else {
      var rowRe = new RegExp('<a class="row" href="posts/' + slug + '\\.html">[\\s\\S]*?</a>');
      await updateFile("index.html", function (t) {
        return isEditing ? t.replace(rowRe, writingRow(o))
                         : t.replace(WRITING_END, writingRow(o) + "\n" + WRITING_END);
      }, verb + " post " + slug + " in writing via admin");
    }

    status("\"" + title + "\" saved — live in about a minute.", "ok");
    log((isProject ? "project" : "post") + " saved: posts/" + slug + ".html");
    exitEditMode(false);
    if ($("c-img").options.length) $("c-img").selectedIndex = 0;
    loadImages().catch(function () {});
    loadPostOptions().catch(function () {});
  } catch (e) {
    status(e.message, "err");
    log("ERROR: " + e.message);
  } finally {
    busy(btn, false);
  }
};

setLocked(true);
$("token-status").textContent = "checking token…";
verify();
loadImages().catch(function (e) { log("ERROR: " + e.message); });
loadPostOptions().catch(function () {});
updatePreview();
})();
