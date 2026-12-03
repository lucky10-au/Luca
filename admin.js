/* Site admin: edits content.json straight to GitHub via the Contents API.
   Token lives in this browser only. Post/project creation and editing live
   on create-post.html. */
(function () {
"use strict";
var OWNER = "lucky10-au", REPO = "Luca", BRANCH = "main";
var API = "https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/";
var RAW = "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/" + BRANCH + "/";

function $(id) { return document.getElementById(id); }
function log(m) {
  var el = $("log");
  el.textContent += m + "\n";
  el.scrollTop = el.scrollHeight;
}
// Toast: errors used to be written to #log only, which sits below the fold,
// so a failed save looked like nothing happened.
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
function flat(o, p, out) {
  out = out || {};
  for (var k in o) {
    var v = o[k], key = p ? p + "." + k : k;
    if (v && typeof v === "object") flat(v, key, out);
    else out[key] = v;
  }
  return out;
}
function setPath(o, path, v) {
  var parts = path.split("."), cur = o;
  for (var i = 0; i < parts.length - 1; i++) {
    var p = (cur instanceof Array) ? +parts[i] : parts[i];
    var next = parts[i + 1];
    if (cur[p] === null || typeof cur[p] !== "object") {
      cur[p] = /^\d+$/.test(next) ? [] : {};
    }
    cur = cur[p];
  }
  var last = parts[parts.length - 1];
  cur[(cur instanceof Array) ? +last : last] = v;
}
function mergeInto(orig, m) {
  var o = JSON.parse(JSON.stringify(orig));
  Object.keys(m).forEach(function (path) { setPath(o, path, m[path]); });
  return o;
}
function token() { return localStorage.getItem("blog-admin-token") || ""; }
async function api(method, path, body) {
  var opt = { method: method,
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
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "untitled";
}
// Which page holds a content key? tab slugs map to their pages,
// projects.* to the grid page, everything else to its section page.
function pageFor(key) {
  var m = key.match(/^posts\.([^.]+)/);
  if (m) return "posts/" + m[1] + ".html";
  if (key.indexOf("projects.") === 0) return "projects.html";
  if (key.indexOf("home.") === 0 || key.indexOf("site.") === 0) return "index.html";
  if (key.indexOf("about.") === 0) return "about.html";
  if (key.indexOf("writing.") === 0) return "writing.html";
  m = key.match(/^tabs\.(.+)$/);
  if (m) {
    if (m[1] === "home") return "index.html";
    if (m[1] === "projects" || m[1] === "writing" || m[1] === "about") return m[1] + ".html";
    return "posts/" + m[1] + ".html";
  }
  return "index.html";
}
// ---- text tab ----
var contentCache = null;     // parsed content.json as loaded
var contentSnapshot = null;  // flat map the form was built from

async function readContent() {
  try {
    var f = await getFile("content.json");
    return { sha: f.sha, text: f.text };
  } catch (e) {
    var r = await fetch(RAW + "content.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw new Error("could not load content.json (HTTP " + r.status + ")");
    return { sha: null, text: await r.text() };
  }
}
function renderText(json) {
  contentCache = json;
  var m = flat(json), box = $("fields");
  contentSnapshot = Object.assign({}, m);
  box.textContent = "";
  Object.keys(m).sort().forEach(function (k) {
    var lab = document.createElement("label");
    var a = document.createElement("a");
    a.href = pageFor(k) + "#hl=" + encodeURIComponent(k);
    a.target = "_blank";
    a.rel = "noopener";
    a.title = "Open this text on the site, highlighted";
    a.textContent = k;
    lab.appendChild(a);
    lab.setAttribute("for", "f-" + k);
    var inp = (String(m[k]).length > 100 || String(m[k]).indexOf("\n") !== -1)
      ? document.createElement("textarea") : document.createElement("input");
    if (inp.tagName === "INPUT") inp.type = "text";
    inp.id = "f-" + k;
    inp.value = m[k];
    box.appendChild(lab);
    box.appendChild(inp);
  });
  return Object.keys(m).length;
}
async function loadText() {
  var f = await readContent();
  log("loaded " + renderText(JSON.parse(f.text)) + " strings");
}
function hasUnsavedText() {
  if (!contentSnapshot) return false;
  var dirty = false;
  $("fields").querySelectorAll("input,textarea").forEach(function (el) {
    if (String(contentSnapshot[el.id.slice(2)]) !== el.value) dirty = true;
  });
  return dirty;
}
window.addEventListener("beforeunload", function (e) {
  if (hasUnsavedText()) { e.preventDefault(); e.returnValue = ""; }
});

$("save-text").onclick = async function () {
  if (!needToken()) return;
  var btn = this;
  if (btn.disabled) return;
  busy(btn, true, "Saving…");
  status("");
  try {
    if (!contentSnapshot) throw new Error("the text form did not load — press ⌘R and try again");
    var changed = {};
    $("fields").querySelectorAll("input,textarea").forEach(function (el) {
      var k = el.id.slice(2);
      if (String(contentSnapshot[k]) === el.value) return; // untouched
      changed[k] = el.value;
    });
    if (!Object.keys(changed).length) {
      status("No changes to save.");
      return;
    }
    var cur = await getFile("content.json");
    var live = JSON.parse(cur.text), liveFlat = flat(live);
    var conflict = Object.keys(changed).filter(function (k) {
      return k in contentSnapshot && k in liveFlat &&
             String(liveFlat[k]) !== String(contentSnapshot[k]);
    });
    if (conflict.length && !confirm(
        "These fields changed on GitHub since this page loaded:\n\n" +
        conflict.slice(0, 10).join("\n") +
        (conflict.length > 10 ? "\n…and " + (conflict.length - 10) + " more" : "") +
        "\n\nOverwrite them with the values in this form?")) {
      status("Save cancelled — reload the page to pick up the newer text.", "err");
      return;
    }
    var merged = mergeInto(live, changed);
    var res = await putFile("content.json",
      JSON.stringify(merged, null, 2) + "\n", cur.sha, "Update site text via admin");
    renderText(merged);
    status("Saved " + Object.keys(changed).length + " field(s) — GitHub Pages rebuilds in about a minute.", "ok");
    log("text saved" + (res && res.commit ? " · " + res.commit.html_url : ""));
  } catch (e) {
    status(e.message, "err");
    log("ERROR: " + e.message);
  } finally {
    busy(btn, false);
  }
};

// ---- auth: panel stays hidden until a token verifies against GitHub ----
var lockTimer = null;
function setLocked(locked, msg) {
  ["text"].forEach(function (id) { $(id).hidden = locked; });
  ["save-text"].forEach(function (id) { $(id).disabled = locked; });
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

function needToken() {
  if (!token()) { log("no token saved — add one above first"); return false; }
  return true;
}

setLocked(true);
$("token-status").textContent = "checking token…";
verify();
loadText().catch(function (e) {
  $("fields").innerHTML = "<p>Could not load content.json: " + esc(e.message) + "</p>";
});
})();
