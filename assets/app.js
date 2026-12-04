/* ============================================================
   Sunhyeong HQ · 라이브 오피스
   - 화면은 state.json 하나로 움직입니다 (바드리가 이 파일을 고치면 다음 동기화에 반영)
   - 체크·요청 초안은 이 브라우저(localStorage)에 남습니다
   ============================================================ */
(function () {
  "use strict";

  /* ---------- 설정 ---------- */
  var CONFIG = {
    owner: "jeleesus1-ship-it",       // GitHub 사용자
    repo: "sunhyeong-office",         // 저장소 이름 (배포 후 이 값 그대로)
    branch: "main",
    statePath: "state.json",
    pollMs: 45000,                    // 동기화 주기
    /* 추후 확장 자리 — 지금은 "poll"(state.json 폴링)만 씁니다.
       Firebase 무료 실시간 DB를 붙이면 provider를 "firebase"로 바꾸고 아래 주소만 채우면 됩니다. */
    realtime: {
      provider: "poll",               // "poll" | "firebase"
      firebaseUrl: ""                 // 예: https://sunhyeong-hq-default-rtdb.firebaseio.com/state.json
    }
  };
  if (window.SHQ_CONFIG) {
    Object.keys(window.SHQ_CONFIG).forEach(function (k) { CONFIG[k] = window.SHQ_CONFIG[k]; });
  }
  try {
    var qs = new URLSearchParams(location.search);
    ["owner", "repo", "branch", "statePath", "state"].forEach(function (k) {
      if (qs.get(k)) CONFIG[k] = qs.get(k);
    });
    if (qs.get("poll")) CONFIG.pollMs = Math.max(5000, parseInt(qs.get("poll"), 10) || CONFIG.pollMs);
  } catch (e) {}

  /* ---------- 공간 정의 (지도 위치·아이콘) ---------- */
  var ICON = {
    flag: '<path d="M5 20V4"/><path d="M5 5h9.5l-1.7 2.8 1.7 2.7H5"/>',
    bottle: '<path d="M10.2 3h3.6v2.4h-3.6z"/><path d="M9.4 7.2h5.2l.9 11.3a2 2 0 01-2 2.1h-3a2 2 0 01-2-2.1z"/><path d="M8.1 12.2h7.8"/>',
    pad: '<rect x="2.5" y="7.5" width="19" height="10.5" rx="5"/><path d="M7 11.4v3M5.5 12.9h3"/><circle cx="16" cy="11.9" r=".9"/><circle cx="18.1" cy="14.3" r=".9"/>',
    car: '<path d="M3.5 16.5v-3.3l2.2-4.6h12.6l2.2 4.6v3.3"/><path d="M3.5 13.2h17"/><circle cx="7.5" cy="17.6" r="1.9"/><circle cx="16.5" cy="17.6" r="1.9"/>',
    talk: '<path d="M4 5.2h16v10.3H9.4L4 19.4z"/><path d="M8 9.2h8M8 12.4h5"/>',
    tools: '<rect x="3" y="8.4" width="18" height="10.6" rx="2.2"/><path d="M9 8.4V6.2a2 2 0 012-2h2a2 2 0 012 2v2.2"/><path d="M3 13.2h18"/>',
    spark: '<rect x="6.8" y="6.8" width="10.4" height="10.4" rx="3"/><path d="M12 3.4v3.4M12 17.2v3.4M3.4 12h3.4M17.2 12h3.4"/><path d="M12 9.5l.95 2.05 2.05.95-2.05.95L12 15.5l-.95-2.05L9 12.5l2.05-.95z"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.8V12l3 1.8"/>',
    send: '<path d="M21 3L10.5 13.5"/><path d="M21 3l-6.6 18-3.9-7.5L3 9.6z"/>',
    copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.4"/><path d="M5.5 15.5A2 2 0 013.5 13.5v-9a1 1 0 011-1h9a2 2 0 012 2"/>',
    refresh: '<path d="M20 11a8 8 0 10-2.3 6.4"/><path d="M20 5v6h-6"/>',
    chev: '<path d="M6 9.5l6 6 6-6"/>',
    back: '<path d="M14 6l-6 6 6 6"/>'
  };
  function icon(name, cls) {
    return '<svg viewBox="0 0 24 24" class="' + (cls || "") + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[name] || "") + "</svg>";
  }

  var SPACES = [
    { id: "home", name: "지휘실", short: "홈", icon: "flag", pos: { x: "14%", y: "14%" }, tone: "ink" },
    { id: "parenting", name: "육아실", short: "육아", icon: "bottle", pos: { x: "34%", y: "32%" }, tone: "amber" },
    { id: "game", name: "게임룸", short: "게임", icon: "pad", pos: { x: "54%", y: "17%" }, tone: "green" },
    { id: "car", name: "개러지", short: "개러지", icon: "car", pos: { x: "79%", y: "27%" }, tone: "blue" },
    { id: "ai", name: "AI 랩", short: "AI", icon: "spark", pos: { x: "46%", y: "45%" }, tone: "violet" },
    { id: "meeting", name: "회의실", short: "회의", icon: "talk", pos: { x: "29%", y: "73%" }, tone: "ink" },
    { id: "workshop", name: "작업실", short: "작업", icon: "tools", pos: { x: "77%", y: "64%" }, tone: "green" }
  ];
  var ROOM_IDS = ["parenting", "game", "car", "ai", "meeting", "workshop"];

  /* ---------- 유틸 ---------- */
  var PREFIX = "shq.v3.";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function nl2br(s) { return esc(s).replace(/\n/g, "<br>"); }
  function load(key, fb) {
    try { var raw = localStorage.getItem(PREFIX + key); return raw === null ? fb : JSON.parse(raw); }
    catch (e) { return fb; }
  }
  function save(key, val) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(val)); } catch (e) {}
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hhmm(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function hhmms(d) { return hhmm(d) + ":" + pad(d.getSeconds()); }

  function toast(msg, ms) {
    var wrap = $("#toastwrap");
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(function () {
      t.style.transition = "opacity .25s ease, transform .25s ease";
      t.style.opacity = "0";
      t.style.transform = "translateY(6px)";
      setTimeout(function () { t.remove(); }, 260);
    }, ms || 2600);
  }

  /* ---------- 상태 ---------- */
  var S = {
    data: null,
    source: "loading",     // remote | local | cache | fallback | error
    lastSync: null,
    lastTry: null,
    error: null,
    signature: ""
  };
  var overrides = load("checks", {});
  var localRequests = load("requests", []);
  var draft = load("draft", "");

  function saveOverrides() { save("checks", overrides); }
  function saveLocalRequests() { save("requests", localRequests); }

  function stateUrl() {
    if (CONFIG.state) return CONFIG.state;
    if (CONFIG.realtime && CONFIG.realtime.provider === "firebase" && CONFIG.realtime.firebaseUrl) {
      return CONFIG.realtime.firebaseUrl;
    }
    if (CONFIG.owner && CONFIG.repo) {
      return "https://raw.githubusercontent.com/" + CONFIG.owner + "/" + CONFIG.repo + "/" + CONFIG.branch + "/" + CONFIG.statePath;
    }
    return "state.json";
  }
  function bust(url) {
    return url + (url.indexOf("?") < 0 ? "?" : "&") + "t=" + Date.now();
  }

  function fetchJSON(url, ms) {
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 9000);
    var opt = { cache: "no-store" };
    if (ctrl) opt.signal = ctrl.signal;
    return fetch(bust(url), opt).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }, function (e) { clearTimeout(timer); throw e; });
  }

  function valid(d) {
    return d && typeof d === "object" && Array.isArray(d.rooms);
  }

  function sync(manual) {
    var url = stateUrl();
    S.lastTry = new Date();
    if (manual) paintLive("loading");
    return fetchJSON(url).then(function (d) {
      if (!valid(d)) throw new Error("state.json 형식이 아니에요");
      var sig = JSON.stringify([d.version, d.updated_at, (d.requests || []).length, JSON.stringify(d.rooms)]);
      var changed = sig !== S.signature;
      S.data = d;
      S.signature = sig;
      S.source = /^https?:\/\/raw\.githubusercontent|^https?:\/\/api\.github/.test(url) ? "remote"
        : (CONFIG.realtime.provider === "firebase" ? "remote" : "local");
      S.lastSync = new Date();
      S.error = null;
      save("cache", { at: S.lastSync.getTime(), data: d });
      if (changed) renderAll();
      else paintLive();
      return d;
    }).catch(function (err) {
      S.error = err && err.message ? err.message : "연결 실패";
      if (!S.data) {
        // 1) 같은 폴더의 state.json
        var local = (url === "state.json") ? Promise.reject() : fetchJSON("state.json", 6000);
        return local.then(function (d) {
          if (!valid(d)) throw new Error("형식 오류");
          S.data = d; S.source = "local"; S.lastSync = new Date(); S.signature = "";
          save("cache", { at: S.lastSync.getTime(), data: d });
          renderAll();
        }).catch(function () {
          // 2) 브라우저 캐시
          var cached = load("cache", null);
          if (cached && valid(cached.data)) {
            S.data = cached.data; S.source = "cache"; S.lastSync = new Date(cached.at);
            renderAll();
          } else {
            S.source = "fallback";
            renderNoData();
            paintLive();
          }
        });
      }
      paintLive();
    });
  }

  function startPolling() {
    setInterval(function () {
      if (document.hidden) return;
      sync(false);
    }, CONFIG.pollMs);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && (!S.lastSync || Date.now() - S.lastSync.getTime() > CONFIG.pollMs)) sync(false);
    });
    window.addEventListener("online", function () { sync(false); });
  }

  /* ---------- LIVE 표시 ---------- */
  function paintLive(state) {
    var pill = $("#livePill"), txt = $("#liveText");
    var st = state || (S.source === "remote" || S.source === "local" ? "remote" : (S.source === "cache" ? "cache" : S.source));
    if (st === "loading") { pill.dataset.state = "loading"; txt.textContent = "연결 중"; return; }
    if (S.source === "remote" || S.source === "local") {
      pill.dataset.state = "remote";
      txt.textContent = "LIVE";
      pill.title = "마지막 동기화 " + hhmms(S.lastSync || new Date());
    } else if (S.source === "cache") {
      pill.dataset.state = "cache";
      txt.textContent = "저장본";
      pill.title = "서버에 닿지 않아 브라우저에 저장된 사본을 보여줘요";
    } else if (S.source === "fallback") {
      pill.dataset.state = "fallback";
      txt.textContent = "오프라인";
      pill.title = "state.json을 불러오지 못했어요";
    } else {
      pill.dataset.state = "loading";
      txt.textContent = "연결 중";
    }
  }

  /* ---------- 계산 ---------- */
  function roomById(id) {
    if (!S.data) return null;
    for (var i = 0; i < S.data.rooms.length; i++) if (S.data.rooms[i].id === id) return S.data.rooms[i];
    return null;
  }
  function checklistBlocks(room) {
    return (room.blocks || []).map(function (b, i) { return { b: b, i: i }; })
      .filter(function (x) { return x.b.type === "checklist"; });
  }
  function itemsFor(room, blockIndex) {
    var out = [];
    var b = (room.blocks || [])[blockIndex];
    if (b && Array.isArray(b.items)) {
      b.items.forEach(function (it) {
        out.push({ id: it.id, text: it.text, done: (it.id in overrides) ? !!overrides[it.id] : !!it.done, local: false });
      });
    }
    var extras = load("extra." + room.id, []);
    extras.forEach(function (it) {
      out.push({ id: it.id, text: it.text, done: (it.id in overrides) ? !!overrides[it.id] : !!it.done, local: true });
    });
    return out;
  }
  function roomProgress(room) {
    var done = 0, total = 0;
    checklistBlocks(room).forEach(function (cb) {
      itemsFor(room, cb.i).forEach(function (it) { total++; if (it.done) done++; });
    });
    return { done: done, total: total };
  }
  function overallProgress() {
    var done = 0, total = 0;
    (S.data ? S.data.rooms : []).forEach(function (r) {
      var p = roomProgress(r); done += p.done; total += p.total;
    });
    return { done: done, total: total };
  }

  function dday(dateStr) {
    if (!dateStr) return null;
    var t = new Date(); t.setHours(0, 0, 0, 0);
    var d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) return null;
    return Math.round((d.getTime() - t.getTime()) / 86400000);
  }
  function ddayLabel(n) {
    if (n === null) return "";
    if (n === 0) return "오늘";
    if (n === 1) return "내일";
    if (n > 1) return "D-" + n;
    return "지남";
  }

  /* ---------- 렌더: 데이터가 없을 때 ---------- */
  function renderNoData() {
    var ag = $("#agenda"), rc = $("#roomcards");
    if (ag) ag.innerHTML = '<li class="empty">일정을 불러오지 못했어요</li>';
    if (rc) {
      rc.innerHTML = '<div class="card tight" style="text-align:center;margin:0">' +
        '<p style="margin:0 0 10px;font-size:12.5px;color:#667085;font-weight:600;line-height:1.6">' +
        "state.json을 받지 못했어요.<br>잠시 뒤 다시 시도해 주세요.</p>" +
        '<button class="btn ghost" type="button" id="retryBtn" style="width:100%">다시 시도</button></div>';
    }
    var sub = $("#heroSub");
    if (sub) sub.textContent = "지금은 데이터를 받지 못했어요. 연결되면 방마다 상황이 채워집니다.";
  }

  /* ---------- 렌더: 내비게이션 ---------- */
  function renderNav() {
    var tabs = $("#tabs"), bottom = $("#bottom");
    tabs.innerHTML = SPACES.map(function (s) {
      return '<button type="button" role="tab" data-go="' + s.id + '" aria-selected="false">' +
        icon(s.icon) + "<span>" + esc(s.name) + "</span></button>";
    }).join("");
    bottom.innerHTML = SPACES.map(function (s) {
      return '<button type="button" data-go="' + s.id + '" aria-selected="false">' +
        '<span class="ib">' + icon(s.icon) + "</span><span>" + esc(s.short) + "</span></button>";
    }).join("");
  }

  /* ---------- 렌더: 홈 ---------- */
  function renderHome() {
    var d = S.data;
    if (!d) return;
    $("#headline").innerHTML = nl2br(d.headline || "Sunhyeong HQ");
    $("#heroSub").textContent = d.sub || "";
    var pr = overallProgress();
    var chips = (d.chips || []).slice();
    if (pr.total) chips.push("체크 " + pr.done + "/" + pr.total);
    $("#heroChips").innerHTML = chips.map(function (c) { return '<span class="chip">' + esc(c) + "</span>"; }).join("");
    $("#brandSub").textContent = "라이브 오피스 · " + d.rooms.length + "개 공간";

    // 지도 핫스팟
    var map = $("#map"), old = $$(".hs", map);
    old.forEach(function (n) { n.remove(); });
    SPACES.forEach(function (s) {
      var room = roomById(s.id);
      var tone = room ? (room.tone || "green") : s.tone;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "hs";
      b.dataset.go = s.id;
      b.dataset.tone = tone;
      b.style.left = s.pos.x;
      b.style.top = s.pos.y;
      var label = s.id === "home" ? "지휘실" : (room ? room.name : s.name);
      var p = room ? roomProgress(room) : null;
      b.innerHTML = "<i></i>" + esc(label) + (p && p.total ? ' <span style="opacity:.62;font-weight:700">' + p.done + "/" + p.total + "</span>" : "");
      map.appendChild(b);
    });

    // 최근 작업 (데스크톱 왼쪽 칼럼)
    var ws = roomById("workshop");
    var feedBlock = ws && (ws.blocks || []).filter(function (b) { return b.type === "feed"; })[0];
    var hf = $("#homeFeed");
    if (hf) {
      hf.innerHTML = feedBlock ? feedBlock.items.slice(0, 3).map(function (f) {
        return '<li><span class="when">' + esc(f.when) + "</span><b>" + esc(f.title) + "</b>" +
          (f.text ? "<p>" + esc(f.text) + "</p>" : "") + "</li>";
      }).join("") : "";
    }

    // 일정
    var agenda = (d.agenda || []).slice().sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date));
    });
    $("#agenda").innerHTML = agenda.length ? agenda.map(function (a) {
      var n = dday(a.date);
      var dt = new Date(a.date + "T00:00:00");
      var mono = isNaN(dt.getTime()) ? "" : (dt.getMonth() + 1) + "";
      var day = isNaN(dt.getTime()) ? "" : dt.getDate();
      var cls = n === 0 ? "is-today" : "";
      var dcls = n === 0 ? "today" : (n !== null && n > 0 && n <= 3 ? "soon" : "");
      return '<li class="' + cls + '" data-go="' + esc(a.room || "home") + '">' +
        '<span class="d"><span>' + mono + "월</span><b>" + day + "</b></span>" +
        '<span class="tx"><b>' + esc(a.title) + "</b><span>" + esc(a.meta || a.when || "") + "</span></span>" +
        '<span class="dd ' + dcls + '">' + esc(ddayLabel(n)) + "</span></li>";
    }).join("") : '<li class="empty">일정이 비어 있어요</li>';

    // 방 카드
    $("#roomcards").innerHTML = d.rooms.map(function (r) {
      var p = roomProgress(r);
      var pct = p.total ? Math.round(p.done / p.total * 100) : 0;
      var sp = SPACES.filter(function (s) { return s.id === r.id; })[0] || { icon: "flag" };
      return '<button class="roomcard" type="button" data-go="' + esc(r.id) + '">' +
        '<span class="ic">' + icon(r.icon || sp.icon) + "</span>" +
        '<span class="tx"><b>' + esc(r.name) + "</b><span>" + esc(r.summary || r.tag || "") + "</span></span>" +
        '<span class="meta"><span class="badge b-' + esc(r.tone || "ink") + '">' + esc(r.status || "가동") + "</span>" +
        (p.total ? '<span class="num">' + p.done + "/" + p.total + "</span>" : "") +
        (p.total ? '<span class="meter"><i style="width:' + pct + '%"></i></span>' : "") +
        "</span></button>";
    }).join("");

    $("#roomsHint").textContent = d.rooms.length + "개 · " + hhmm(new Date(d.updated_at || Date.now())) + " 갱신";
    $("#mapHint").textContent = d.updated_by ? d.updated_by + " 정리" : "바드리";
  }

  /* ---------- 렌더: 블록 ---------- */
  function blockHTML(room, block, index) {
    var t = block.type;
    var head = block.title
      ? '<div class="card-h"><h2>' + esc(block.title) + "</h2>" +
        (t === "checklist" ? '<span class="sub" data-count="' + room.id + ":" + index + '"></span>' : "") +
        "</div>"
      : "";
    if (t === "rows") {
      return '<div class="card">' + head + '<div class="rows">' + (block.rows || []).map(function (r) {
        return '<div class="row"><span class="k">' + esc(r.k) + '</span><span class="v">' + esc(r.v) + "</span>" +
          (r.sub ? '<small class="s">' + esc(r.sub) + "</small>" : "") + "</div>";
      }).join("") + "</div></div>";
    }
    if (t === "checklist") {
      return '<div class="card">' + head +
        '<ul class="list" data-list="' + room.id + ":" + index + '"></ul>' +
        '<form class="add" data-add="' + room.id + ":" + index + '" data-room="' + esc(room.id) + '">' +
        '<input type="text" placeholder="내 할 일 추가" aria-label="할 일 추가">' +
        '<button type="submit" aria-label="추가">+</button></form>' +
        "</div>";
    }
    if (t === "inspect") {
      var cnt = inspectItems(block).length, dn = inspectDone(block);
      return '<div class="card insp" data-insp-block="' + room.id + ":" + index + '">' +
        '<div class="card-h"><h2>' + esc(block.title || "현장 검수 체크리스트") + '</h2>' +
        '<span class="sub" data-insp-count="' + room.id + ":" + index + '">' + dn + " / " + cnt + " 완료</span></div>" +
        (block.meta ? '<p class="inspmeta">' + esc(block.meta) + "</p>" : "") +
        '<div class="inspbar"><i data-insp-bar="' + room.id + ":" + index + '" style="width:' + (cnt ? Math.round(dn / cnt * 100) : 0) + '%"></i></div>' +
        '<div class="inspgroups" data-insp-list="' + room.id + ":" + index + '"></div>' +
        '<button class="insp-toggle" type="button" data-insp-toggle="' + room.id + ":" + index + '"></button>' +
        "</div>";
    }
    if (t === "fold") {
      var body = "";
      if (block.lead) body += '<p class="foldlead">' + nl2br(block.lead) + "</p>";
      body += (block.groups || []).map(function (g) {
        return '<div class="foldrow"><b>' + esc(g.k) + "</b>" +
          '<div class="fr ok"><span>무상</span><p>' + esc(g.ok || "") + "</p></div>" +
          '<div class="fr no"><span>불가</span><p>' + esc(g.no || "") + "</p></div>" +
          (g.tip ? '<div class="fr tip"><span>팁</span><p>' + esc(g.tip) + "</p></div>" : "") +
          "</div>";
      }).join("");
      if (block.foot) body += '<p class="foldfoot">' + nl2br(block.foot) + "</p>";
      return '<details class="card fold"' + (block.open ? " open" : "") + ">" +
        '<summary><span class="fold-t"><h2>' + esc(block.title || "더 보기") + "</h2>" +
        (block.sub ? "<small>" + esc(block.sub) + "</small>" : "") + "</span>" +
        '<span class="chev">' + icon("chev") + "</span></summary>" +
        '<div class="foldbody">' + body + "</div></details>";
    }
    if (t === "links") {
      return '<div class="card">' + head + '<div class="rows">' + (block.items || []).map(function (l) {
        var href = /^https?:\/\//i.test(l.url || "") ? l.url : "";
        var inner = '<span class="k">' + esc(l.title || "") + "</span>" +
          (l.v ? '<span class="v">' + esc(l.v) + "</span>" : "") +
          (l.sub ? '<small class="s">' + esc(l.sub) + "</small>" : "");
        return href
          ? '<a class="row link" href="' + esc(href) + '" target="_blank" rel="noopener">' + inner + "</a>"
          : '<div class="row">' + inner + "</div>";
      }).join("") + "</div></div>";
    }
    if (t === "note") {
      return '<div class="card tight"><p class="note" style="margin:0">' + nl2br(block.text || "") + "</p></div>";
    }
    if (t === "tags") {
      return '<div class="card tight"><div class="tagrow" style="margin:0">' + (block.tags || []).map(function (x) {
        return '<span class="tag">' + esc(x) + "</span>";
      }).join("") + "</div></div>";
    }
    if (t === "feed") {
      return '<div class="card">' + head + '<ul class="feed">' + (block.items || []).map(function (f) {
        return '<li><span class="when">' + esc(f.when) + "</span><b>" + esc(f.title) + "</b>" +
          (f.text ? "<p>" + esc(f.text) + "</p>" : "") + "</li>";
      }).join("") + "</ul></div>";
    }
    if (t === "compare") {
      var heads = block.heads || [];
      return '<div class="card">' + head + '<table class="cmp"><thead><tr><th></th>' +
        heads.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") +
        "</tr></thead><tbody>" + (block.rows || []).map(function (r) {
          return "<tr><th>" + esc(r.k) + "</th>" + (r.cells || []).map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>";
        }).join("") + "</tbody></table></div>";
    }
    return "";
  }

  function renderChecklist(roomId, blockIndex) {
    var room = roomById(roomId);
    var ul = $('[data-list="' + roomId + ":" + blockIndex + '"]');
    if (!room || !ul) return;
    var items = itemsFor(room, blockIndex);
    ul.innerHTML = items.length ? items.map(function (it) {
      return '<li class="item ' + (it.done ? "done" : "") + '">' +
        '<button class="check" type="button" data-toggle="' + esc(it.id) + '" data-room="' + esc(roomId) + '" data-block="' + blockIndex + '">' +
        '<span class="box">' + (it.done ? '<svg viewBox="0 0 12 12"><path d="M2.6 6.3l2.2 2.2 4.6-4.8"/></svg>' : "") + "</span>" +
        '<span class="txt">' + esc(it.text) + "</span></button>" +
        (it.local ? '<button class="del" type="button" data-del="' + esc(it.id) + '" data-room="' + esc(roomId) + '" data-block="' + blockIndex + '" aria-label="삭제">' +
          '<svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>' : "") +
        "</li>";
    }).join("") : '<li class="empty">아직 비어 있어요. 아래에서 추가해 보세요.</li>';
    var counter = $('[data-count="' + roomId + ":" + blockIndex + '"]');
    if (counter) {
      var d = items.filter(function (i) { return i.done; }).length;
      counter.textContent = d + "/" + items.length;
    }
  }

  function renderAllChecklists(room) {
    checklistBlocks(room).forEach(function (cb) { renderChecklist(room.id, cb.i); });
  }

  /* ---------- 렌더: 현장 검수 (체크하면 사라지는 목록) ---------- */
  var inspShow = {};
  function inspectItems(block) {
    var out = [];
    (block.groups || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        out.push({ id: it.id, text: it.text, how: it.how, must: !!it.must, area: g.name });
      });
    });
    return out;
  }
  function isInspectDone(id) { return (id in overrides) ? !!overrides[id] : false; }
  function inspectDone(block) {
    return inspectItems(block).filter(function (it) { return isInspectDone(it.id); }).length;
  }
  function renderInspect(roomId, blockIndex) {
    var room = roomById(roomId);
    if (!room) return;
    var block = (room.blocks || [])[blockIndex];
    if (!block || block.type !== "inspect") return;
    var key = roomId + ":" + blockIndex;
    var items = inspectItems(block);
    var total = items.length;
    var done = inspectDone(block);
    var show = !!inspShow[key];
    var list = $('[data-insp-list="' + key + '"]');
    if (!list) return;
    var html = "";
    (block.groups || []).forEach(function (g) {
      var all = g.items || [];
      var rest = all.filter(function (it) { return show || !isInspectDone(it.id); });
      if (!rest.length) return;
      var gdone = all.filter(function (it) { return isInspectDone(it.id); }).length;
      html += '<div class="insp-group"><div class="insp-g"><b>' + esc(g.name) + "</b>" +
        (show ? "<span>" + gdone + "/" + all.length + "</span>" : "") + "</div>" +
        rest.map(function (it) {
          var d = isInspectDone(it.id);
          return '<button class="insp-item' + (d ? " done" : "") + '" type="button" data-icheck="' + esc(it.id) +
            '" data-room="' + esc(roomId) + '" data-block="' + blockIndex + '">' +
            '<span class="box">' + (d ? '<svg viewBox="0 0 12 12"><path d="M2.6 6.3l2.2 2.2 4.6-4.8"/></svg>' : "") + "</span>" +
            '<span class="tx"><b>' + esc(it.text) + (it.must ? '<em class="must">필수</em>' : '<em class="opt">권장</em>') + "</b>" +
            (it.how ? "<small>" + esc(it.how) + "</small>" : "") + "</span></button>";
        }).join("") + "</div>";
    });
    if (!html) {
      html = '<p class="inspdone">🎉 ' + total + "개 항목을 모두 확인했어요. 시공 전 촬영만 잊지 마세요!</p>";
    }
    list.innerHTML = html;
    var counter = $('[data-insp-count="' + key + '"]');
    if (counter) counter.textContent = done + " / " + total + " 완료";
    var bar = $('[data-insp-bar="' + key + '"]');
    if (bar) bar.style.width = (total ? Math.round(done / total * 100) : 0) + "%";
    var tg = $('[data-insp-toggle="' + key + '"]');
    if (tg) {
      tg.textContent = show ? "완료 항목 숨기기" : (done ? "완료 항목 보기 (" + done + ")" : "완료 항목 보기");
      tg.style.display = (done || show) ? "inline-flex" : "none";
    }
  }
  function renderAllInspects(room) {
    (room.blocks || []).forEach(function (b, i) { if (b.type === "inspect") renderInspect(room.id, i); });
  }

  /* ---------- 렌더: 요청(회의실) ---------- */
  function statusBadge(st) {
    var map = { "완료": "b-green", "진행 중": "b-blue", "접수": "b-amber", "보냄": "b-amber", "초안": "b-ink" };
    return '<span class="badge ' + (map[st] || "b-ink") + '">' + esc(st || "접수") + "</span>";
  }
  function fmtAt(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return esc(String(iso || ""));
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + hhmm(d);
  }

  function renderRequests() {
    var box = $("#reqList");
    if (!box) return;
    var remote = (S.data && S.data.requests) || [];
    var local = localRequests.filter(function (l) {
      return !remote.some(function (r) { return r.text === l.text; });
    }).map(function (l) {
      return { id: l.id, at: l.at, text: l.text, status: l.status || "보냄", reply: "", local: true };
    });
    var all = remote.concat(local).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    if (!all.length) {
      box.innerHTML = '<li class="empty">아직 요청이 없어요. 위에 한 줄 적어 보세요.</li>';
      return;
    }
    box.innerHTML = all.map(function (r) {
      return '<li class="req">' +
        '<span class="av">' + esc((r.from || "순").slice(0, 1)) + "</span>" +
        '<div class="bd"><div class="hd"><b>' + esc(r.from || "이순형") + "</b>" +
        statusBadge(r.status) + '<span class="tm">' + fmtAt(r.at) + (r.local ? " · 브라우저" : "") + "</span></div>" +
        '<p class="tx">' + nl2br(r.text) + "</p>" +
        (r.reply ? '<p class="rp"><b>바드리</b> · ' + nl2br(r.reply) + "</p>" : "") +
        (r.local && r.status !== "완료" ? '<p class="rp local"><b>접수 대기</b> · GitHub에 이슈로 올리면 바드리가 state.json에 반영해요. 앱 채팅에 붙여넣어도 돼요.</p>' : "") +
        "</div></li>";
    }).join("");
  }

  function issueUrl(text) {
    var first = (text.split("\n")[0] || "").slice(0, 64);
    var title = "@바드리 " + first;
    var body = text + "\n\n---\n보낸 곳: Sunhyeong HQ 라이브 오피스 · " + new Date().toLocaleString("ko-KR");
    return "https://github.com/" + CONFIG.owner + "/" + CONFIG.repo + "/issues/new?title=" +
      encodeURIComponent(title) + "&body=" + encodeURIComponent(body);
  }

  function renderComposer() {
    var ta = $("#reqText");
    if (!ta) return;
    if (ta.value !== draft) ta.value = draft;
    var canSend = !!(CONFIG.owner && CONFIG.repo);
    var btn = $("#reqSend");
    btn.disabled = !canSend;
    btn.title = canSend ? "GitHub 이슈로 보내기" : "저장소가 연결되면 켜져요";
    $("#sendHint").innerHTML = canSend
      ? "<b>" + esc(CONFIG.owner + "/" + CONFIG.repo) + "</b> 저장소에 이슈로 올라가요. GitHub에서 <b>Submit new issue</b>만 누르면 접수돼요."
      : "저장소가 아직 연결되지 않았어요. 지금은 <b>복사</b>해서 앱 채팅에 붙여넣으면 돼요.";
  }

  /* ---------- 렌더: 방 ---------- */
  function roomViewHTML(room, sp) {
    var bannerSrc = "assets/rooms/" + room.id + ".webp";
    var blocks = (room.blocks || []).map(function (b, i) { return blockHTML(room, b, i); }).join("");
    if (room.id === "meeting") {
      var reqCard = '<div class="card"><div class="card-h"><h2>요청 기록</h2><span class="sub" id="reqCount"></span></div>' +
        '<ul class="list" id="reqList"></ul></div>';
      var memCard = '<div class="card"><div class="card-h"><h2>함께 쓰는 사람</h2><span class="sub">invite</span></div>' +
        '<div class="members" id="members"></div>' +
        '<p class="hintline">지금은 순형 님이 혼자 쓰고 있어요. 배우자분 피클이 생기면 state.json <b>members</b>에 한 줄 추가하면 여기 함께 보여요.</p></div>';
      blocks = '<div class="composer">' +
        '<div class="card-h" style="margin-bottom:10px"><h2>바드리에게</h2><span class="sub">@바드리</span></div>' +
        '<textarea id="reqText" placeholder="예) 트립트랩 2대째 언제 주문할지 정리해줘"></textarea>' +
        '<div class="quickrow" id="quickRow"></div>' +
        '<div class="actions">' +
        '<button class="btn primary" id="reqSend" type="button">' + icon("send", "") + "보내기</button>" +
        '<button class="btn ghost" id="reqCopy" type="button">' + icon("copy", "") + "복사</button>" +
        "</div>" +
        '<p class="hintline" id="sendHint"></p>' +
        "</div>" + reqCard + blocks + memCard;
    }
    if (room.id === "workshop") {
      blocks += '<div class="card"><div class="card-h"><h2>연결 상태</h2><span class="sub" id="sysAt"></span></div>' +
        '<div class="sys" id="sysGrid"></div>' +
        '<p class="hintline">다음 단계는 <b>Firebase 무료 실시간 DB</b>를 붙여 대화까지 실시간으로 만드는 거예요. app.js 맨 위 <b>CONFIG.realtime</b> 한 곳만 바꾸면 되게 해 뒀어요.</p></div>';
    }
    return '<section class="view" data-view="' + esc(room.id) + '" id="v-' + esc(room.id) + '">' +
      '<div class="roomhead">' +
      '<img class="bg" src="' + esc(bannerSrc) + '" alt="" loading="lazy" onerror="this.src=\'assets/office-iso.webp\'">' +
      '<button class="back" type="button" data-go="home" aria-label="홈으로">' + icon("back") + "</button>" +
      '<span class="badge st">' + esc(room.status || "가동") + "</span>" +
      '<div class="inner"><div><h1>' + icon(room.icon || sp.icon) + esc(room.name) + "</h1>" +
      "<p>" + esc(room.tag || "") + "</p></div></div></div>" +
      blocks +
      '<div style="height:6px"></div>' +
      "</section>";
  }

  function renderRooms() {
    var host = $("#roomViews");
    host.innerHTML = (S.data.rooms || []).map(function (r) {
      var sp = SPACES.filter(function (s) { return s.id === r.id; })[0] || SPACES[0];
      return roomViewHTML(r, sp);
    }).join("");
    (S.data.rooms || []).forEach(function (r) {
      renderAllChecklists(r);
      renderAllInspects(r);
      if (r.id === "meeting") {
        renderComposer();
        renderRequests();
        var mem = $("#members");
        if (mem) {
          mem.innerHTML = (S.data.members || []).map(function (m) {
            return '<span class="member"><i>' + esc(m.initial || m.name.slice(0, 1)) + "</i>" + esc(m.name) +
              " <small>" + esc(m.role || "") + "</small></span>";
          }).join("") + '<span class="member ghost">+ 배우자분 피클 자리</span>';
        }
        var qr = $("#quickRow");
        if (qr) {
          var quick = [
            "트립트랩 2대째 언제 주문할까?",
            "뉴본세트 그레이 vs 당근 중고로 정리해줘",
            "모델 Y 인도 당일 준비물 정리해줘",
            "대전 유성구 보조금 확인해줘",
            "육아 SNS 첫 글 초안 잡아줘",
            "AI 랩에서 더 자동화할 일 찾아줘"
          ];
          qr.innerHTML = quick.map(function (q) { return '<button class="qchip" type="button" data-fill="' + esc(q) + '">' + esc(q) + "</button>"; }).join("");
        }
        var rc = $("#reqCount");
        if (rc) rc.textContent = (((S.data.requests || []).length + localRequests.length) || 0) + "건";
      }
      if (r.id === "workshop") renderSys();
    });
    applyView(currentView(), true);
  }

  function renderSys() {
    var grid = $("#sysGrid");
    if (!grid) return;
    var label = { remote: "원격 연결", local: "같은 폴더", cache: "저장된 사본", fallback: "불러오기 실패", loading: "연결 중" };
    var cls = (S.source === "remote" || S.source === "local") ? "ok" : "warn";
    var fb = CONFIG.realtime && CONFIG.realtime.provider === "firebase" && CONFIG.realtime.firebaseUrl;
    grid.innerHTML =
      '<div class="sysbox"><div class="l">데이터</div><div class="v ' + cls + '">' + esc(label[S.source] || S.source) +
      "<small>" + (CONFIG.owner ? esc(CONFIG.owner + "/" + CONFIG.repo) : "저장소 미설정") + "</small></div></div>" +
      '<div class="sysbox"><div class="l">마지막 동기화</div><div class="v ' + cls + '">' + (S.lastSync ? hhmms(S.lastSync) : "—") +
      "<small>" + Math.round(CONFIG.pollMs / 1000) + "초마다 다시 확인</small></div></div>" +
      '<div class="sysbox"><div class="l">state.json</div><div class="v">v' + esc((S.data && S.data.version) || "-") +
      "<small>" + esc((S.data && S.data.updated_by) || "바드리") + " · " + esc(fmtAt(S.data && S.data.updated_at)) + "</small></div></div>" +
      '<div class="sysbox"><div class="l">실시간 확장</div><div class="v ' + (fb ? "ok" : "warn") + '">' + (fb ? "Firebase 연결됨" : "폴링 모드") +
      "<small>" + (fb ? "실시간 대화 연결" : "Firebase 자리 비어 있음") + "</small></div></div>";
    var at = $("#sysAt");
    if (at) at.textContent = S.lastSync ? hhmm(S.lastSync) + " 기준" : "";
  }

  function renderAll() {
    if (!S.data) return;
    renderHome();
    renderRooms();
    paintLive();
  }

  /* ---------- 라우팅 ---------- */
  function currentView() {
    var h = (location.hash || "#home").replace("#", "");
    return SPACES.some(function (s) { return s.id === h; }) ? h : "home";
  }
  function applyView(id, silent) {
    if (!$('.view[data-view="' + id + '"]')) id = "home";
    $$(".view").forEach(function (v) { v.classList.toggle("on", v.getAttribute("data-view") === id); });
    $$("[data-go]").forEach(function (b) {
      if (b.classList.contains("hs") || b.classList.contains("roomcard") || b.tagName === "LI") return;
      if (b.hasAttribute("role")) b.setAttribute("aria-selected", String(b.getAttribute("data-go") === id));
      else if (b.parentElement && (b.parentElement.id === "bottom")) b.setAttribute("aria-selected", String(b.getAttribute("data-go") === id));
    });
    var sp = SPACES.filter(function (s) { return s.id === id; })[0];
    document.title = (id === "home" ? "Sunhyeong HQ · 라이브 오피스" : (sp ? sp.name : "") + " · Sunhyeong HQ");
    if (!silent) window.scrollTo({ top: 0, behavior: "auto" });
  }
  function go(id) {
    if (id !== "home" && !roomById(id)) { toast("아직 이 방의 데이터가 없어요"); return; }
    if (location.hash === "#" + id) applyView(id);
    else location.hash = "#" + id;
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    document.addEventListener("click", function (e) {
      var goEl = e.target.closest("[data-go]");
      if (goEl && !e.target.closest("[data-toggle]")) {
        e.preventDefault();
        go(goEl.getAttribute("data-go"));
        return;
      }
      var tg = e.target.closest("[data-toggle]");
      if (tg) {
        var id = tg.getAttribute("data-toggle");
        var room = tg.getAttribute("data-room");
        var block = parseInt(tg.getAttribute("data-block"), 10);
        var cur = tg.closest(".item").classList.contains("done");
        overrides[id] = !cur;
        saveOverrides();
        renderChecklist(room, block);
        var r = roomById(room);
        if (r) { updateRoomChrome(r); }
        return;
      }
      var del = e.target.closest("[data-del]");
      if (del) {
        var rid = del.getAttribute("data-room");
        var bid = parseInt(del.getAttribute("data-block"), 10);
        var lid = del.getAttribute("data-del");
        var list = load("extra." + rid, []).filter(function (x) { return x.id !== lid; });
        save("extra." + rid, list);
        delete overrides[lid]; saveOverrides();
        renderChecklist(rid, bid);
        var rr = roomById(rid); if (rr) updateRoomChrome(rr);
        return;
      }
      var fill = e.target.closest("[data-fill]");
      if (fill) {
        var ta = $("#reqText");
        ta.value = fill.getAttribute("data-fill");
        draft = ta.value; save("draft", draft);
        ta.focus();
        return;
      }
      var ic = e.target.closest("[data-icheck]");
      if (ic) {
        overrides[ic.getAttribute("data-icheck")] = !ic.classList.contains("done");
        saveOverrides();
        renderInspect(ic.getAttribute("data-room"), parseInt(ic.getAttribute("data-block"), 10));
        var ir = roomById(ic.getAttribute("data-room"));
        if (ir) updateRoomChrome(ir);
        return;
      }
      var itg = e.target.closest("[data-insp-toggle]");
      if (itg) {
        var tkey = itg.getAttribute("data-insp-toggle");
        inspShow[tkey] = !inspShow[tkey];
        renderInspect(tkey.split(":")[0], parseInt(tkey.split(":")[1], 10));
        return;
      }
      if (e.target.closest("#retryBtn")) { sync(true); return; }
      if (e.target.closest("#reqSend")) { sendRequest(); return; }
      if (e.target.closest("#reqCopy")) { copyRequest(); return; }
      if (e.target.closest("#livePill")) { openSheet(); return; }
      if (e.target.closest("#sheetClose") || e.target.id === "sheetbg") { closeSheet(); return; }
      if (e.target.closest("#syncNow")) {
        sync(true).then(function () {
          renderSheet();
          toast(S.source === "remote" || S.source === "local" ? "동기화했어요" : "지금은 서버에 닿지 않아요 · 저장본을 보여줘요");
        });
        return;
      }
      if (e.target.closest("#sheetCopy")) { copyText(location.href.split("#")[0], "주소를 복사했어요"); return; }
    });

    document.addEventListener("submit", function (e) {
      var form = e.target.closest("form.add");
      if (!form) return;
      e.preventDefault();
      var input = form.querySelector("input");
      var text = (input.value || "").trim();
      if (!text) return;
      var rid = form.getAttribute("data-room");
      var bid = parseInt(form.getAttribute("data-add").split(":")[1], 10);
      var list = load("extra." + rid, []);
      list.push({ id: "l-" + uid(), text: text });
      save("extra." + rid, list);
      input.value = "";
      renderChecklist(rid, bid);
      var r = roomById(rid); if (r) updateRoomChrome(r);
    });

    document.addEventListener("input", function (e) {
      if (e.target && e.target.id === "reqText") { draft = e.target.value; save("draft", draft); }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeSheet();
    });

    window.addEventListener("hashchange", function () { applyView(currentView()); });
  }

  function updateRoomChrome(room) {
    // 홈 카드·칩의 진행률 갱신 (방을 나가면 다시 그려지므로 가볍게)
    var p = roomProgress(room);
    var card = document.querySelector('.roomcard[data-go="' + room.id + '"]');
    if (card) {
      var num = card.querySelector(".num"); if (num) num.textContent = p.done + "/" + p.total;
      var bar = card.querySelector(".meter i"); if (bar) bar.style.width = (p.total ? Math.round(p.done / p.total * 100) : 0) + "%";
    }
    var pr = overallProgress();
    var chips = $$("#heroChips .chip");
    if (chips.length) {
      var last = chips[chips.length - 1];
      if (/^체크 /.test(last.textContent)) last.textContent = "체크 " + pr.done + "/" + pr.total;
    }
    var hs = document.querySelector('.hs[data-go="' + room.id + '"]');
    if (hs && p.total) {
      var sp = hs.innerHTML.replace(/<span style="opacity:\.62[\s\S]*$/, "");
      hs.innerHTML = sp + ' <span style="opacity:.62;font-weight:700">' + p.done + "/" + p.total + "</span>";
    }
  }

  /* ---------- 요청 ---------- */
  function sendRequest() {
    var ta = $("#reqText");
    var text = (ta.value || "").trim();
    if (!text) { toast("보낼 내용을 먼저 적어 주세요"); ta.focus(); return; }
    if (!CONFIG.owner || !CONFIG.repo) { toast("저장소가 아직 연결되지 않았어요. 복사로 보내 주세요"); return; }
    var url = issueUrl(text);
    localRequests.push({ id: "lr-" + uid(), at: new Date().toISOString(), text: text, status: "보냄", issue: url });
    saveLocalRequests();
    window.open(url, "_blank", "noopener");
    ta.value = ""; draft = ""; save("draft", "");
    renderRequests();
    var rc = $("#reqCount"); if (rc) rc.textContent = (((S.data.requests || []).length + localRequests.length) || 0) + "건";
    toast("GitHub가 열렸어요 · Submit new issue를 누르면 접수돼요", 4200);
  }

  function copyText(text, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(msg || "복사했어요"); },
        function () { fallbackCopy(text, msg); });
    } else fallbackCopy(text, msg);
  }
  function fallbackCopy(text, msg) {
    var t = document.createElement("textarea");
    t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); toast(msg || "복사했어요"); } catch (e) { toast("복사가 막혔어요. 길게 눌러 복사해 주세요"); }
    t.remove();
  }
  function copyRequest() {
    var text = ($("#reqText").value || "").trim();
    if (!text) { toast("복사할 내용이 없어요"); return; }
    copyText("@바드리 " + text, "복사했어요 · 앱 채팅에 붙여넣으세요");
  }

  /* ---------- 시트 ---------- */
  function renderSheet() {
    var body = $("#sheetBody");
    var label = { remote: "GitHub에서 받는 중", local: "같은 폴더 state.json", cache: "브라우저 저장본", fallback: "불러오기 실패", loading: "연결 중" };
    var cls = (S.source === "remote" || S.source === "local") ? "ok" : "warn";
    var repo = CONFIG.owner && CONFIG.repo;
    body.innerHTML = '<div class="sys">' +
      '<div class="sysbox"><div class="l">상태</div><div class="v ' + cls + '">' + esc(label[S.source] || S.source) + "<small>" + ((S.source === "remote" || S.source === "local") ? "정상" : (S.error ? esc(S.error) : "정상")) + "</small></div></div>" +
      '<div class="sysbox"><div class="l">마지막 동기화</div><div class="v">' + (S.lastSync ? hhmms(S.lastSync) : "—") + "<small>" + Math.round(CONFIG.pollMs / 1000) + "초 주기</small></div></div>" +
      '<div class="sysbox"><div class="l">저장소</div><div class="v">' + (repo ? esc(CONFIG.repo) : "미설정") + "<small>" + (repo ? esc(CONFIG.owner + " · " + CONFIG.branch) : "배포 후 채워져요") + "</small></div></div>" +
      '<div class="sysbox"><div class="l">데이터 버전</div><div class="v">v' + esc((S.data && S.data.version) || "-") + "<small>" + esc(fmtAt(S.data && S.data.updated_at)) + "</small></div></div>" +
      "</div>" +
      (repo ? '<p class="hintline">저장소 · <a href="https://github.com/' + esc(CONFIG.owner) + "/" + esc(CONFIG.repo) + '" target="_blank" rel="noopener">github.com/' + esc(CONFIG.owner) + "/" + esc(CONFIG.repo) + "</a></p>" : "");
  }
  function openSheet() {
    renderSheet();
    $("#sheetbg").classList.add("on");
    document.body.classList.add("no-scroll");
  }
  function closeSheet() {
    $("#sheetbg").classList.remove("on");
    document.body.classList.remove("no-scroll");
  }

  /* ---------- 시작 ---------- */
  function boot() {
    renderNav();
    bind();
    applyView(currentView(), true);
    sync(false).then(startPolling, startPolling);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
