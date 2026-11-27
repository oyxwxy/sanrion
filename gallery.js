/* =========================================================
   GALLERY — 메인 화면 아래 사진 갤러리 (Firebase Firestore)
   - gallery/{id}      : 썸네일(작은 이미지) + 설명  → 목록용, 실시간 구독
   - galleryFull/{id}  : 원본(압축본)              → 클릭했을 때만 1장씩 읽기
   - 사진 추가: '+ 사진 추가' → 코드 입력(config.js galleryCode) → 사진 선택
   ========================================================= */
(function () {
  const PX = window.PX, CFG = window.SITE_CONFIG;
  const PAGE = 24, MAX_FILES = 10;
  const THUMB = { max: 360, q: 0.72, limit: 60000 };
  const FULL = { max: 1400, q: 0.82, limit: 700000 };
  let fb = null, db = null, root, entries = [], shown = PAGE, unlocked = false;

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
      b.append(img, s); b.onclick = () => openPhoto(i);
      grid.appendChild(b);
    });
    PX.$(".gl-more", root).hidden = entries.length <= shown;
  }

  /* ---------- 보기 ---------- */
  function openPhoto(idx) {
    let i = idx, token = 0;
    const body = document.createElement("div"); body.className = "gl-view";
    body.innerHTML = `<img class="gl-img" alt=""><p class="gl-cap"></p><time></time>
      <div class="gl-nav"><button type="button" class="px-btn sm ghost nv-p">◀ 이전</button><span class="nv-c"></span><button type="button" class="px-btn sm ghost nv-n">다음 ▶</button></div>`;
    const img = PX.$(".gl-img", body), full = new Map();
    const show = async () => {
      const e = entries[i], my = ++token;
      img.src = e.thumb; img.alt = e.caption || "사진"; img.style.opacity = ".7";
      PX.$(".gl-cap", body).textContent = e.caption || ""; PX.$("time", body).textContent = fmt(e.createdAt);
      PX.$(".nv-c", body).textContent = `${i + 1} / ${entries.length}`;
      PX.$(".nv-p", body).disabled = i <= 0; PX.$(".nv-n", body).disabled = i >= entries.length - 1;
      try {
        if (!full.has(e.id)) { const d = await fb.getDoc(fb.doc(db, CFG.galleryFullCollection, e.id)); full.set(e.id, d.exists() ? d.data().image : e.thumb); }
        if (my === token) { img.src = full.get(e.id); img.style.opacity = ""; }
      } catch (err) { console.error(err); if (my === token) img.style.opacity = ""; }
    };
    const m = PX.ui.modal({ title: "PHOTO.JPG", body, cls: "note-modal" });
    PX.$(".nv-p", body).onclick = () => { if (i > 0) { i--; show(); PX.sfx("move"); } };
    PX.$(".nv-n", body).onclick = () => { if (i < entries.length - 1) { i++; show(); PX.sfx("move"); } };
    const key = (e) => { if (!document.body.contains(body)) return document.removeEventListener("keydown", key); if (e.key === "ArrowLeft") PX.$(".nv-p", body).click(); if (e.key === "ArrowRight") PX.$(".nv-n", body).click(); };
    document.addEventListener("keydown", key);
    show();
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

  /* ---------- 사진 추가 ---------- */
  function openAdd() {
    const body = document.createElement("div"); body.className = "gl-up";
    const m = PX.ui.modal({ title: "ADD PHOTO", body });
    const gate = () => {
      body.innerHTML = `<div class="mk-row"><div class="mk-label">코드</div><input class="px-input gl-code" type="password" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="코드를 입력해 주세요"></div>
        <div style="text-align:center"><button type="button" class="px-btn gl-ok">확인</button></div>`;
      const inp = PX.$(".gl-code", body);
      const go = () => { if (inp.value.trim() === CFG.galleryCode) { unlocked = true; PX.sfx("send"); form(); } else { PX.sfx("hit"); PX.toast("코드가 달라요"); inp.value = ""; inp.focus(); } };
      PX.$(".gl-ok", body).onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      setTimeout(() => inp.focus(), 50);
    };
    const form = () => {
      body.innerHTML = `<div class="mk-row"><div class="mk-label">사진</div><div><button type="button" class="chip gl-pick">사진 고르기 (최대 ${MAX_FILES}장)</button><input class="gl-file" type="file" accept="image/*" multiple hidden><div class="gl-pv"></div></div></div>
        <div class="mk-row"><div class="mk-label">설명</div><input class="px-input gl-cap-in" maxlength="40" placeholder="한 줄 설명 (선택, 40자)"></div>
        <p class="gl-msg"></p>
        <div style="text-align:center"><button type="button" class="px-btn gl-go" disabled>갤러리에 올리기</button></div>`;
      const file = PX.$(".gl-file", body), pv = PX.$(".gl-pv", body), go = PX.$(".gl-go", body), msg = PX.$(".gl-msg", body);
      let files = [];
      PX.$(".gl-pick", body).onclick = () => file.click();
      file.onchange = () => {
        files = Array.from(file.files).filter((f) => /^image\//.test(f.type)).slice(0, MAX_FILES);
        pv.innerHTML = ""; files.forEach((f) => { const im = document.createElement("img"); im.src = URL.createObjectURL(f); im.onload = () => URL.revokeObjectURL(im.src); pv.appendChild(im); });
        go.disabled = !files.length; msg.textContent = files.length ? `${files.length}장 선택됨` : "";
      };
      go.onclick = async () => {
        if (!fb) return PX.toast("서버에 연결 중이에요. 잠시 후 다시 시도해 주세요");
        go.disabled = true; const cap = PX.$(".gl-cap-in", body).value.trim().slice(0, 40);
        let ok = 0;
        for (let n = 0; n < files.length; n++) {
          msg.textContent = `올리는 중… ${n + 1}/${files.length}`;
          try {
            const im = await loadImg(files[n]);
            const thumb = squareThumb(im), image = shrink(im, FULL);
            const ref = fb.doc(fb.collection(db, CFG.galleryCollection)), refFull = fb.doc(db, CFG.galleryFullCollection, ref.id);
            const meta = { code: CFG.galleryCode, createdAt: fb.serverTimestamp() };
            const main = Object.assign({ thumb }, meta); if (cap) main.caption = cap;
            const batch = fb.writeBatch(db);
            batch.set(ref, main); batch.set(refFull, Object.assign({ image }, meta));
            await batch.commit(); ok++;
          } catch (err) { console.error(err); msg.textContent = `${n + 1}번째 사진 실패 (${err.code || err.message})`; PX.sfx("hit"); }
        }
        if (ok) { PX.sfx("send"); PX.toast(`사진 ${ok}장을 올렸어요!`); m.close(); } else go.disabled = false;
      };
    };
    unlocked ? form() : gate();
  }

  function mount(el) {
    root = el;
    PX.$(".gl-add", el).onclick = openAdd;
    PX.$(".gl-more", el).onclick = () => { shown += PAGE; render(); };
    status("사진을 불러오는 중…");
    init().then(listen).catch((err) => { console.error(err); status("갤러리 서버에 연결하지 못했어요."); });
  }
  PX.gallery = { mount };
})();
