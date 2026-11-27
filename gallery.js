/* =========================================================
   GALLERY — 메인 화면 아래 사진 갤러리 (Firebase Firestore)
   - gallery/{id}      : 썸네일(작은 이미지) + 설명  → 목록용, 실시간 구독
   - galleryFull/{id}  : 원본(압축본)              → 클릭했을 때만 1장씩 읽기
   - 사진 추가: '+ 사진 추가' → 코드 입력(config.js galleryCode) → 사진 선택
       · 여러 장 고르면 '각각 따로' / '한 카드로 묶기' 선택 (한 카드 최대 10장)
       · 묶음 카드의 2번째 사진부터는 galleryFull/{id}_1, {id}_2 … 로 저장
   - 사진 삭제: '+ 사진 추가' 에서 삭제 코드(config.js galleryDeleteCode)를 치면 삭제 모드 → 지울 카드를 누름
   ========================================================= */
(function () {
  const PX = window.PX, CFG = window.SITE_CONFIG;
  const PAGE = 24, MAX_FILES = 10;
  const THUMB = { max: 360, q: 0.72, limit: 60000 };
  const FULL = { max: 1400, q: 0.82, limit: 700000 };
  let fb = null, db = null, root, entries = [], shown = PAGE, delMode = false;
  const cnt = (e) => Math.max(1, Math.min(MAX_FILES, +e.count || 1));
  const fullKey = (e, k) => (k ? `${e.id}_${k}` : e.id);

  async function init() {
    const base = `https://www.gstatic.com/firebasejs/${CFG.firebaseVersion}/`;
    const [app, fs] = await Promise.all([import(base + "firebase-app.js"), import(base + "firebase-firestore.js")]);
    const a = app.getApps().length ? app.getApp() : app.initializeApp(CFG.firebase);
    fb = fs; db = fs.getFirestore(a);
  }
  const status = (s) => { const el = PX.$(".gl-status", root); if (el) el.textContent = s; };
  const fmt = (ts) => { try { const d = ts && ts.toDate ? ts.toDate() : null; return d ? `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}` : ""; } catch (e) { return ""; } };

  function listen() {
    const q = fb.query(fb.collection(db, CFG.galleryCollection), fb.orderBy("createdAt", "desc"), fb.limit(200));
    fb.onSnapshot(q, (snap) => {
      entries = [];
      snap.forEach((d) => entries.push(Object.assign({ id: d.id }, d.data())));
      status(entries.length ? `${entries.length}장` : "아직 사진이 없어요.");
      render();
    }, (err) => { console.error(err); status("갤러리를 불러오지 못했어요. (Firestore 규칙을 확인해 주세요)"); });
  }

  function render() {
    const grid = PX.$(".gl-grid", root); grid.innerHTML = "";
    entries.slice(0, shown).forEach((e, i) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "gl-item";
      const img = document.createElement("img"); img.src = e.thumb; img.alt = e.caption || "사진"; img.loading = "lazy"; img.decoding = "async";
      const s = document.createElement("span"); s.textContent = e.caption || "";
      b.append(img, s);
      if (cnt(e) > 1) { const g = document.createElement("i"); g.className = "gl-badge"; g.textContent = `▣ ${cnt(e)}`; g.title = `사진 ${cnt(e)}장`; b.appendChild(g); }
      b.onclick = () => (delMode ? askDelete(e) : openPhoto(i));
      grid.appendChild(b);
    });
    PX.$(".gl-more", root).hidden = entries.length <= shown;
  }

  /* ---------- 보기 (카드 안 여러 장 → 이전/다음으로 이어서 넘김) ---------- */
  function openPhoto(idx) {
    let c = idx, p = 0, token = 0;
    const body = document.createElement("div"); body.className = "gl-view";
    body.innerHTML = `<img class="gl-img" alt=""><div class="gl-dots" hidden></div><p class="gl-cap"></p><time></time>
      <div class="gl-nav"><button type="button" class="px-btn sm ghost nv-p">◀ 이전</button><span class="nv-c"></span><button type="button" class="px-btn sm ghost nv-n">다음 ▶</button></div>`;
    const img = PX.$(".gl-img", body), dots = PX.$(".gl-dots", body), full = new Map();
    const show = async () => {
      const e = entries[c]; if (!e) return;
      p = Math.min(p, cnt(e) - 1);
      const my = ++token, k = fullKey(e, p), n = cnt(e);
      PX.$(".gl-cap", body).textContent = e.caption || ""; PX.$("time", body).textContent = fmt(e.createdAt);
      PX.$(".nv-c", body).textContent = `${c + 1} / ${entries.length}` + (n > 1 ? ` · 사진 ${p + 1}/${n}` : "");
      PX.$(".nv-p", body).disabled = c <= 0 && p <= 0; PX.$(".nv-n", body).disabled = c >= entries.length - 1 && p >= n - 1;
      dots.hidden = n < 2; dots.innerHTML = "";
      for (let j = 0; n > 1 && j < n; j++) {
        const d = document.createElement("button"); d.type = "button"; d.className = "gl-dot" + (j === p ? " is-on" : ""); d.setAttribute("aria-label", `${j + 1}번째 사진`);
        d.onclick = () => { if (j !== p) { p = j; show(); PX.sfx("move"); } };
        dots.appendChild(d);
      }
      img.alt = e.caption || "사진";
      if (full.has(k)) { img.src = full.get(k); img.style.opacity = ""; return; }
      if (p === 0) img.src = e.thumb;   // 첫 장은 썸네일을 먼저 보여주고, 나머지는 이전 사진을 흐리게 둔 채 로딩
      img.style.opacity = ".6";
      try {
        const d = await fb.getDoc(fb.doc(db, CFG.galleryFullCollection, k));
        full.set(k, d.exists() ? d.data().image : e.thumb);
        if (my === token) { img.src = full.get(k); img.style.opacity = ""; }
      } catch (err) { console.error(err); if (my === token) img.style.opacity = ""; }
    };
    const m = PX.ui.modal({ title: "PHOTO.JPG", body, cls: "note-modal" });
    const prev = () => { if (p > 0) p--; else if (c > 0) { c--; p = cnt(entries[c]) - 1; } else return; show(); PX.sfx("move"); };
    const next = () => { if (p < cnt(entries[c]) - 1) p++; else if (c < entries.length - 1) { c++; p = 0; } else return; show(); PX.sfx("move"); };
    PX.$(".nv-p", body).onclick = prev; PX.$(".nv-n", body).onclick = next;
    const key = (e) => { if (!document.body.contains(body)) return document.removeEventListener("keydown", key); if (e.key === "ArrowLeft") prev(); if (e.key === "ArrowRight") next(); };
    document.addEventListener("keydown", key);
    show();
  }

  /* ---------- 삭제 ---------- */
  function setDelMode(on) {
    delMode = on;
    PX.$(".gl-grid", root).classList.toggle("is-del", on);
    PX.$(".gl-delbar", root).hidden = !on;
  }
  // 규칙: galleryDel/{id} 에 삭제 코드가 든 문서를 같은 배치로 만들어야 gallery·galleryFull 삭제가 통과돼요
  async function removeCard(e) {
    const batch = fb.writeBatch(db);
    batch.set(fb.doc(db, CFG.galleryDelCollection, e.id), { code: CFG.galleryDeleteCode, createdAt: fb.serverTimestamp() });
    batch.delete(fb.doc(db, CFG.galleryCollection, e.id));
    for (let k = 0; k < cnt(e); k++) batch.delete(fb.doc(db, CFG.galleryFullCollection, fullKey(e, k)));
    await batch.commit();
  }
  function askDelete(e) {
    const body = document.createElement("div"); body.className = "gl-confirm";
    body.innerHTML = `<img alt=""><p></p><div class="gl-confirm-btns"><button type="button" class="px-btn sm ghost gl-no">취소</button><button type="button" class="px-btn sm gl-yes">지우기</button></div>`;
    PX.$("img", body).src = e.thumb;
    PX.$("p", body).textContent = cnt(e) > 1 ? `이 카드(사진 ${cnt(e)}장)를 통째로 지울까요?\n되돌릴 수 없어요.` : "이 사진을 지울까요?\n되돌릴 수 없어요.";
    const m = PX.ui.modal({ title: "DELETE.JPG", body });
    PX.$(".gl-no", body).onclick = () => m.close();
    PX.$(".gl-yes", body).onclick = async () => {
      if (!fb) return PX.toast("서버에 연결 중이에요. 잠시 후 다시 시도해 주세요");
      const yes = PX.$(".gl-yes", body); yes.disabled = true; yes.textContent = "지우는 중…";
      try { await removeCard(e); PX.sfx("send"); PX.toast("지웠어요"); m.close(); }
      catch (err) {
        console.error(err); PX.sfx("hit"); yes.disabled = false; yes.textContent = "지우기";
        PX.toast(err && err.code === "permission-denied" ? "삭제 권한이 없어요 (Firestore 규칙을 새로 게시했는지 확인해 주세요)" : `삭제 실패 (${(err && (err.code || err.message)) || "알 수 없음"})`);
      }
    };
  }

  /* ---------- 이미지 줄이기 ---------- */
  function loadImg(file) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => { URL.revokeObjectURL(u); res(im); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error("이미지를 읽지 못했어요")); };
      im.src = u;
    });
  }
  function shrink(im, { max, q, limit }) {
    let s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), url = "";
    for (let k = 0; k < 10; k++) {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      url = c.toDataURL("image/jpeg", q);
      if (url.length <= limit) return url;
      if (q > 0.5) q -= 0.1; else s *= 0.85;
    }
    throw new Error("사진이 너무 커서 줄이지 못했어요");
  }
  // 썸네일은 정사각형으로 가운데를 잘라서 만든다
  function squareThumb(im) {
    const side = Math.min(im.naturalWidth, im.naturalHeight), sx = (im.naturalWidth - side) / 2, sy = (im.naturalHeight - side) / 2;
    const c = document.createElement("canvas"); c.width = c.height = THUMB.max;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, sx, sy, side, side, 0, 0, c.width, c.height);
    let q = THUMB.q, url = c.toDataURL("image/jpeg", q);
    while (url.length > THUMB.limit && q > 0.3) { q -= 0.1; url = c.toDataURL("image/jpeg", q); }
    if (url.length > THUMB.limit) throw new Error("썸네일을 만들지 못했어요");
    return url;
  }

  /* ---------- 사진 추가 / 삭제 모드 진입 ---------- */
  function openAdd() {
    const body = document.createElement("div"); body.className = "gl-up";
    const m = PX.ui.modal({ title: "ADD PHOTO", body });
    const gate = () => {
      body.innerHTML = `<div class="mk-row"><div class="mk-label">코드</div><input class="px-input gl-code" type="password" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="코드를 입력해 주세요"></div>
        <div style="text-align:center"><button type="button" class="px-btn gl-ok">확인</button></div>`;
      const inp = PX.$(".gl-code", body);
      const go = () => {
        const v = inp.value.trim();
        if (v === CFG.galleryCode) { PX.sfx("send"); form(); }
        else if (v === CFG.galleryDeleteCode) { PX.sfx("send"); m.close(); setDelMode(true); PX.toast("삭제 모드예요. 지울 사진을 눌러 주세요"); }
        else { PX.sfx("hit"); PX.toast("코드가 달라요"); inp.value = ""; inp.focus(); }
      };
      PX.$(".gl-ok", body).onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      setTimeout(() => inp.focus(), 50);
    };
    const form = () => {
      body.innerHTML = `<div class="mk-row"><div class="mk-label">사진</div><div><button type="button" class="chip gl-pick">사진 고르기 (최대 ${MAX_FILES}장)</button><input class="gl-file" type="file" accept="image/*" multiple hidden><div class="gl-pv"></div></div></div>
        <div class="mk-row gl-moderow" hidden><div class="mk-label">올리기</div><div><button type="button" class="chip gl-m is-on" data-m="each">각각 따로</button><button type="button" class="chip gl-m" data-m="one">한 카드로 묶기</button></div></div>
        <div class="mk-row"><div class="mk-label">설명</div><input class="px-input gl-cap-in" maxlength="40" placeholder="한 줄 설명 (선택, 40자)"></div>
        <p class="gl-msg"></p>
        <div style="text-align:center"><button type="button" class="px-btn gl-go" disabled>갤러리에 올리기</button></div>`;
      const file = PX.$(".gl-file", body), pv = PX.$(".gl-pv", body), go = PX.$(".gl-go", body), msg = PX.$(".gl-msg", body), moderow = PX.$(".gl-moderow", body);
      let files = [], mode = "each";
      const say = () => {
        if (!files.length) { msg.textContent = ""; return; }
        msg.textContent = files.length > 1 && mode === "one" ? `${files.length}장을 한 카드에 담아요` : files.length > 1 ? `${files.length}장 선택됨 (카드 ${files.length}개로 올라가요)` : "1장 선택됨";
      };
      PX.$$(".gl-m", body).forEach((b) => (b.onclick = () => { mode = b.dataset.m; PX.$$(".gl-m", body).forEach((x) => x.classList.toggle("is-on", x === b)); PX.sfx("move"); say(); }));
      PX.$(".gl-pick", body).onclick = () => file.click();
      file.onchange = () => {
        files = Array.from(file.files).filter((f) => /^image\//.test(f.type)).slice(0, MAX_FILES);
        pv.innerHTML = ""; files.forEach((f) => { const im = document.createElement("img"); im.src = URL.createObjectURL(f); im.onload = () => URL.revokeObjectURL(im.src); pv.appendChild(im); });
        go.disabled = !files.length; moderow.hidden = files.length < 2; say();
      };
      go.onclick = async () => {
        if (!fb) return PX.toast("서버에 연결 중이에요. 잠시 후 다시 시도해 주세요");
        go.disabled = true; const cap = PX.$(".gl-cap-in", body).value.trim().slice(0, 40);
        const groups = mode === "one" && files.length > 1 ? [files] : files.map((f) => [f]);
        let ok = 0;
        for (let gi = 0; gi < groups.length; gi++) {
          const grp = groups[gi];
          try {
            const ref = fb.doc(fb.collection(db, CFG.galleryCollection));
            const meta = { code: CFG.galleryCode, createdAt: fb.serverTimestamp() };
            let thumb = "", firstImage = "";
            for (let k = 0; k < grp.length; k++) {
              msg.textContent = `올리는 중… ${groups.length > 1 ? `카드 ${gi + 1}/${groups.length} · ` : ""}사진 ${k + 1}/${grp.length}`;
              const im = await loadImg(grp[k]), image = shrink(im, FULL);
              if (k === 0) { thumb = squareThumb(im); firstImage = image; }
              else await fb.setDoc(fb.doc(db, CFG.galleryFullCollection, `${ref.id}_${k}`), Object.assign({ image }, meta));
            }
            // 카드(gallery 문서)는 마지막에 만들어서, 사진이 다 올라간 뒤에 화면에 나타나게 한다
            const main = Object.assign({ thumb }, meta); if (cap) main.caption = cap; if (grp.length > 1) main.count = grp.length;
            const batch = fb.writeBatch(db);
            batch.set(ref, main); batch.set(fb.doc(db, CFG.galleryFullCollection, ref.id), Object.assign({ image: firstImage }, meta));
            await batch.commit(); ok++;
          } catch (err) { console.error(err); msg.textContent = `${gi + 1}번째 업로드 실패 (${err.code || err.message})`; PX.sfx("hit"); }
        }
        if (ok) { PX.sfx("send"); PX.toast(groups.length > 1 || files.length < 2 ? `사진 ${ok}장을 올렸어요!` : `사진 ${files.length}장을 한 카드로 올렸어요!`); m.close(); } else go.disabled = false;
      };
    };
    gate();
  }

  function mount(el) {
    root = el;
    PX.$(".gl-add", el).onclick = openAdd;
    const bar = document.createElement("div"); bar.className = "gl-delbar"; bar.hidden = true;
    bar.innerHTML = `<span>🗑 삭제 모드 — 지울 사진을 눌러 주세요</span><button type="button" class="px-btn sm ghost">끝내기</button>`;
    PX.$("button", bar).onclick = () => setDelMode(false);
    PX.$(".gl-grid", el).before(bar);
    PX.$(".gl-more", el).onclick = () => { shown += PAGE; render(); };
    status("사진을 불러오는 중…");
    init().then(listen).catch((err) => { console.error(err); status("갤러리 서버에 연결하지 못했어요."); });
  }
  PX.gallery = { mount };
})();
