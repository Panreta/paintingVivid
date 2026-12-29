(() => {
  const galleries = window.GALLERIES || {};
  const carousel = document.getElementById("carousel");
  const dotsEl = document.getElementById("dots");
  const prevBtn = document.querySelector(".nav-btn.prev");
  const nextBtn = document.querySelector(".nav-btn.next");
  const detail = document.getElementById("detail");
  const detailImage = document.getElementById("detail-image");
  const detailCopy = document.getElementById("detail-copy");
  const detailFrame = document.getElementById("detail-frame");
  const detailStage = document.getElementById("detail-stage");
  const kenburns = document.getElementById("kenburns");
  const canvas = document.getElementById("atmosphere");
  const sheen = document.getElementById("sheen");
  const closeBtn = document.getElementById("close-detail");
  const motionBtn = document.getElementById("toggle-motion");
  const bgmButtons = [
    document.getElementById("toggle-bgm"),
    document.getElementById("toggle-bgm-detail"),
  ].filter(Boolean);
  const ledeEl = document.getElementById("gallery-lede");
  const modeButtons = [...document.querySelectorAll(".mode-btn")];
  const restoreBtn = document.getElementById("restore-removed");
  const editBtn = document.getElementById("edit-artwork");
  const removeBtn = document.getElementById("remove-artwork");
  const removeConfirm = document.getElementById("remove-confirm");
  const cancelRemoveBtn = document.getElementById("cancel-remove");
  const confirmRemoveBtn = document.getElementById("confirm-remove");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const HIDDEN_KEY = "paintingVivid.hiddenArtworks";
  const ARTWORKS_SOURCE = "data/artworks.js";
  const ARTWORKS_EDIT_URL =
    "https://github.com/Panreta/paintingVivid/edit/main/data/artworks.js";
  let editLookupToken = 0;

  let galleryId = "originals";
  let artworks = [];
  let activeIndex = 0;
  let dragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartScroll = 0;
  let pressedIndex = null;
  let snapTimer = 0;
  let motionPaused = reduceMotion.matches;
  let atmosphere = null;
  let lastFocus = null;
  let hideDetailTimer = 0;
  const tilt = { tx: 0, ty: 0, cx: 0, cy: 0, raf: 0, hovering: false };

  function slideEls() {
    return [...carousel.querySelectorAll(".slide")];
  }

  function clampIndex(index) {
    if (!artworks.length) return 0;
    return Math.max(0, Math.min(artworks.length - 1, index));
  }

  function knownArtworkIds() {
    const ids = new Set();
    Object.values(galleries).forEach((gallery) => {
      (gallery.works || []).forEach((art) => ids.add(art.id));
    });
    return ids;
  }

  function loadHidden() {
    try {
      const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      const known = knownArtworkIds();
      return [...new Set(raw.filter((id) => typeof id === "string" && known.has(id)))];
    } catch {
      return [];
    }
  }

  function saveHidden(ids) {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
    } catch {
      /* Ignore storage failures in private browsing. */
    }
  }

  function visibleWorks(gallery) {
    const hidden = new Set(loadHidden());
    return (gallery.works || []).filter((art) => !hidden.has(art.id));
  }

  function updateRestoreControl() {
    const count = loadHidden().length;
    restoreBtn.hidden = count === 0;
    restoreBtn.textContent = `Restore removed · 恢复已移除 (${count})`;
  }

  function setRemoveConfirm(open) {
    removeConfirm.hidden = !open;
    removeBtn.hidden = open;
  }

  function updateNavState() {
    const locked = artworks.length < 2;
    prevBtn.disabled = locked;
    nextBtn.disabled = locked;
    prevBtn.hidden = artworks.length === 0;
    nextBtn.hidden = artworks.length === 0;
  }

  function subtitle(art) {
    return [art.artist, art.year].filter(Boolean).join(" · ");
  }

  function renderGallery() {
    if (!artworks.length) {
      carousel.innerHTML = `
        <div class="empty-gallery">
          <p>This gallery is quiet for now. · 此馆暂时空着。</p>
          <button class="text-btn" id="restore-empty" type="button">Restore removed · 恢复已移除</button>
        </div>`;
      dotsEl.innerHTML = "";
      updateNavState();
      return;
    }

    carousel.innerHTML = artworks
      .map(
        (art, index) => `
        <figure class="slide" data-index="${index}">
          <div class="frame" role="button" tabindex="0" aria-label="${art.title}">
            <img
              src="${art.thumb}"
              data-full="${art.image}"
              alt="${art.title} · ${art.titleZh}"
              decoding="async"
              loading="${index === 0 ? "eager" : "lazy"}"
              draggable="false"
            />
          </div>
          <figcaption>
            <h2>${art.title}</h2>
            <p class="zh">${art.titleZh}</p>
            <p class="sub">${subtitle(art)}</p>
          </figcaption>
        </figure>`
      )
      .join("");

    dotsEl.innerHTML = artworks
      .map(
        (art, index) =>
          `<button class="dot" type="button" role="tab" aria-label="${art.title}" data-index="${index}"></button>`
      )
      .join("");
    updateNavState();
  }

  function nearestIndex() {
    const slides = slideEls();
    if (!slides.length) return 0;
    const mid = carousel.getBoundingClientRect().left + carousel.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    slides.forEach((slide, index) => {
      const rect = slide.getBoundingClientRect();
      const dist = Math.abs(rect.left + rect.width / 2 - mid);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    return best;
  }

  function setActive(index, { upgrade = true } = {}) {
    activeIndex = clampIndex(index);
    slideEls().forEach((slide, i) => {
      const on = i === activeIndex;
      slide.classList.toggle("is-active", on);
      const img = slide.querySelector("img");
      if (!img) return;
      if (on && upgrade) {
        if (img.getAttribute("src") !== img.dataset.full) {
          img.src = img.dataset.full;
          img.addEventListener("load", () => recenterActive(false), { once: true });
        }
      } else if (!on && img.getAttribute("src") !== artworks[i].thumb) {
        img.src = artworks[i].thumb;
      }
    });
    [...dotsEl.children].forEach((dot, i) => {
      dot.classList.toggle("is-active", i === activeIndex);
      dot.setAttribute("aria-selected", i === activeIndex ? "true" : "false");
    });
    preloadNeighbors();
  }

  function preloadNeighbors() {
    [activeIndex - 1, activeIndex + 1].forEach((i) => {
      if (!artworks[i]) return;
      const img = new Image();
      img.decoding = "async";
      img.src = artworks[i].image;
    });
  }

  function scrollToIndex(index, smooth = true) {
    if (!artworks.length) return;
    const slide = slideEls()[clampIndex(index)];
    if (!slide) return;
    const carouselRect = carousel.getBoundingClientRect();
    const slideRect = slide.getBoundingClientRect();
    const delta =
      slideRect.left + slideRect.width / 2 - (carouselRect.left + carouselRect.width / 2);
    const left = carousel.scrollLeft + delta;
    carousel.scrollTo({
      left,
      behavior: smooth && !reduceMotion.matches ? "smooth" : "auto",
    });
    setActive(index);
  }

  function recenterActive(smooth = false) {
    scrollToIndex(activeIndex, smooth);
  }

  function onScroll() {
    if (dragging) return;
    window.clearTimeout(snapTimer);
    snapTimer = window.setTimeout(() => {
      setActive(nearestIndex());
    }, 80);
    setActive(nearestIndex(), { upgrade: false });
  }

  function bindCarousel() {
    carousel.addEventListener("scroll", onScroll, { passive: true });

    carousel.addEventListener(
      "wheel",
      (event) => {
        if (detail.classList.contains("is-open")) return;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        event.preventDefault();
        carousel.scrollLeft += event.deltaY;
      },
      { passive: false }
    );

    carousel.addEventListener("pointerdown", (event) => {
      const slide = event.target.closest(".slide");
      pressedIndex = slide ? Number(slide.dataset.index) : null;
      if (event.pointerType === "touch") return;
      dragging = true;
      dragMoved = false;
      dragStartX = event.clientX;
      dragStartScroll = carousel.scrollLeft;
      carousel.classList.add("is-dragging");
    });

    window.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - dragStartX;
      if (Math.abs(dx) > 5) dragMoved = true;
      carousel.scrollLeft = dragStartScroll - dx;
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      carousel.classList.remove("is-dragging");
      scrollToIndex(nearestIndex());
    };

    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    carousel.addEventListener("click", (event) => {
      if (event.target.closest("#restore-empty")) {
        restoreHidden();
        return;
      }
      const slide = event.target.closest(".slide");
      const index = slide ? Number(slide.dataset.index) : pressedIndex;
      pressedIndex = null;
      if (index == null || Number.isNaN(index) || dragMoved) {
        dragMoved = false;
        return;
      }
      dragMoved = false;
      if (index !== activeIndex) {
        scrollToIndex(index);
        return;
      }
      openDetail(index);
    });

    carousel.addEventListener("keydown", (event) => {
      const slide = event.target.closest(".slide");
      if (!slide) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        const index = Number(slide.dataset.index);
        if (index !== activeIndex) scrollToIndex(index);
        else openDetail(index);
      }
    });

    prevBtn.addEventListener("click", () => scrollToIndex(activeIndex - 1));
    nextBtn.addEventListener("click", () => scrollToIndex(activeIndex + 1));
    dotsEl.addEventListener("click", (event) => {
      const dot = event.target.closest(".dot");
      if (!dot) return;
      scrollToIndex(Number(dot.dataset.index));
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function linesHtml(lines, className) {
    return lines
      .map((line) =>
        line
          ? `<p class="${className}">${escapeHtml(line)}</p>`
          : `<div class="poem-gap"></div>`
      )
      .join("");
  }

  function renderDetailCopy(art) {
    const bits = [];
    bits.push(`<h2 id="detail-title">${escapeHtml(art.title)}</h2>`);
    bits.push(`<p class="zh-title">${escapeHtml(art.titleZh)}</p>`);
    bits.push(`<p class="meta-line">${escapeHtml(art.type)}</p>`);
    if (subtitle(art)) {
      bits.push(`<p class="meta-line">${escapeHtml(subtitle(art))}</p>`);
    }
    if (art.location) {
      bits.push(`<p class="meta-line">${escapeHtml(art.location)}</p>`);
    }
    if (art.noteEn) {
      bits.push(`<p class="note note-en">${escapeHtml(art.noteEn)}</p>`);
    }
    if (art.note) {
      bits.push(`<p class="note note-zh">${escapeHtml(art.note)}</p>`);
    }
    if (art.inspiredBy) {
      bits.push(`<p class="inspired">${escapeHtml(art.inspiredBy)}</p>`);
    }
    if (art.link) {
      bits.push(
        `<a class="source-link" href="${escapeHtml(art.link)}" target="_blank" rel="noopener noreferrer">Artwork source · 作品来源</a>`
      );
    }

    if (galleryId === "ai" && art.philosophy) {
      const p = art.philosophy;
      bits.push(`<section class="block"><h3>Philosophy · 哲思</h3>`);
      if (p.original) {
        bits.push(`<p class="quote-original">${escapeHtml(p.original)}</p>`);
      }
      if (p.en && p.original) {
        bits.push(`<p class="quote-en">${escapeHtml(p.en)}</p>`);
      } else if (p.en) {
        bits.push(`<p class="quote-original">${escapeHtml(p.en)}</p>`);
      }
      if (p.zh) {
        bits.push(`<p class="quote-zh">${escapeHtml(p.zh)}</p>`);
      }
      bits.push(`<p class="attribution">${escapeHtml(p.attribution)}</p></section>`);
    }

    if (galleryId === "ai" && art.poem) {
      const poem = art.poem;
      const heading = [poem.author, poem.title, poem.year, poem.note]
        .filter(Boolean)
        .join(" · ");
      bits.push(`<section class="block"><h3>Poem · 诗</h3>`);
      bits.push(`<p class="attribution">${escapeHtml(heading)}</p>`);
      bits.push(linesHtml(poem.original, "poem-line"));
      if (poem.translation) {
        bits.push(
          `<p class="attribution">${escapeHtml(poem.translationLabel || "Translation")}</p>`
        );
        bits.push(linesHtml(poem.translation, "poem-line"));
      }
      if (poem.link) {
        bits.push(
          `<a class="source-link" href="${escapeHtml(poem.link)}" target="_blank" rel="noopener noreferrer">Poem source · 诗歌来源</a>`
        );
      }
      bits.push(`</section>`);
    }

    detailCopy.innerHTML = bits.join("");
  }

  function artworkEditUrl(line) {
    return line ? `${ARTWORKS_EDIT_URL}#L${line}` : ARTWORKS_EDIT_URL;
  }

  function findArtworkSourceLine(source, workId) {
    const needle = `id: "${workId}"`;
    const lines = String(source).split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].includes(needle)) return i + 1;
    }
    return 0;
  }

  async function updateEditLink(art) {
    if (!editBtn || !art) return;
    const token = ++editLookupToken;
    editBtn.href = artworkEditUrl(0);
    try {
      const response = await fetch(
        `${ARTWORKS_SOURCE}?v=${Date.now()}`,
        { cache: "no-store" }
      );
      if (!response.ok) return;
      const source = await response.text();
      if (token !== editLookupToken) return;
      editBtn.href = artworkEditUrl(findArtworkSourceLine(source, art.id));
    } catch {
      /* Keep the fallback editor URL when the source file cannot be read. */
    }
  }

  function updateMotionButton() {
    motionBtn.setAttribute("aria-pressed", motionPaused ? "true" : "false");
    motionBtn.textContent = motionPaused ? "Play · 播放" : "Pause · 暂停";
  }

  function applyMotionState() {
    const playing = !motionPaused && !reduceMotion.matches;
    kenburns.classList.toggle("is-playing", playing);
    if (atmosphere) atmosphere.resize();
    if (atmosphere) atmosphere.setPlaying(playing);
    updateMotionButton();
  }

  function resetDetailScroll() {
    detailCopy.scrollTop = 0;
    detail.scrollTop = 0;
    const layout = detail.querySelector(".detail-layout");
    if (layout) layout.scrollTop = 0;
  }

  function applyTilt() {
    const rx = (-tilt.cy * 8).toFixed(2);
    const ry = (tilt.cx * 10).toFixed(2);
    detailFrame.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    detailFrame.style.boxShadow = `${(-tilt.cx * 28).toFixed(1)}px ${(22 + tilt.cy * 16).toFixed(1)}px 54px rgba(78, 58, 32, 0.22)`;
    const sheenX = 50 + tilt.cx * 46;
    const sheenY = 38 + tilt.cy * 36;
    sheen.style.setProperty("--sheen-x", `${sheenX}%`);
    sheen.style.setProperty("--sheen-y", `${sheenY}%`);
    canvas.style.transform = `translateZ(26px)`;
  }

  function tickTilt() {
    tilt.cx += (tilt.tx - tilt.cx) * 0.12;
    tilt.cy += (tilt.ty - tilt.cy) * 0.12;
    applyTilt();
    const settled =
      Math.abs(tilt.tx - tilt.cx) < 0.002 && Math.abs(tilt.ty - tilt.cy) < 0.002;
    if (!settled || tilt.hovering) {
      tilt.raf = requestAnimationFrame(tickTilt);
    } else {
      tilt.raf = 0;
      detailFrame.style.transform = "";
      detailFrame.style.boxShadow = "";
      canvas.style.transform = "translateZ(26px)";
    }
  }

  function startTiltLoop() {
    if (!tilt.raf) tilt.raf = requestAnimationFrame(tickTilt);
  }

  function resetTilt(immediate = false) {
    tilt.tx = 0;
    tilt.ty = 0;
    tilt.hovering = false;
    if (immediate || reduceMotion.matches) {
      tilt.cx = 0;
      tilt.cy = 0;
      if (tilt.raf) cancelAnimationFrame(tilt.raf);
      tilt.raf = 0;
      detailFrame.style.transform = "";
      detailFrame.style.boxShadow = "";
      return;
    }
    startTiltLoop();
  }

  function openDetail(index) {
    const art = artworks[index];
    if (!art) return;
    lastFocus = document.activeElement;
    activeIndex = index;
    detailImage.src = art.image;
    detailImage.alt = `${art.title} · ${art.titleZh}`;
    detailImage.onload = () => {
      if (atmosphere) atmosphere.resize();
    };
    renderDetailCopy(art);
    updateEditLink(art);
    setRemoveConfirm(false);
    window.clearTimeout(hideDetailTimer);
    detail.hidden = false;
    resetDetailScroll();
    resetTilt(true);
    requestAnimationFrame(() => {
      detail.classList.add("is-open");
      resetDetailScroll();
    });
    document.body.classList.add("detail-open");
    motionPaused = reduceMotion.matches;
    startAtmosphere(art.atmosphere);
    applyMotionState();
    closeBtn.focus();
    if (location.hash !== `#${art.id}`) {
      history.replaceState(null, "", `#${art.id}`);
    }
  }

  function closeDetail({ recenter = true } = {}) {
    stopAtmosphere();
    kenburns.classList.remove("is-playing");
    detail.classList.remove("is-open");
    resetDetailScroll();
    resetTilt(true);
    setRemoveConfirm(false);
    document.body.classList.remove("detail-open");
    window.clearTimeout(hideDetailTimer);
    hideDetailTimer = window.setTimeout(() => {
      if (!detail.classList.contains("is-open")) detail.hidden = true;
    }, 420);
    history.replaceState(null, "", `#${galleryId}`);
    if (recenter) scrollToIndex(activeIndex, false);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    else carousel.focus();
  }

  function refreshGallery({ index = activeIndex } = {}) {
    const gallery = galleries[galleryId];
    if (!gallery) return;
    artworks = visibleWorks(gallery);
    renderGallery();
    updateRestoreControl();
    if (!artworks.length) {
      activeIndex = 0;
      return;
    }
    activeIndex = clampIndex(index);
    setActive(activeIndex);
    requestAnimationFrame(() => {
      recenterActive(false);
      requestAnimationFrame(() => recenterActive(false));
    });
  }

  function hideCurrentArtwork() {
    const art = artworks[activeIndex];
    if (!art) return;
    const hidden = loadHidden();
    if (!hidden.includes(art.id)) hidden.push(art.id);
    saveHidden(hidden);
    const nextIndex = activeIndex;
    closeDetail({ recenter: false });
    refreshGallery({ index: nextIndex });
  }

  function restoreHidden() {
    saveHidden([]);
    if (detail.classList.contains("is-open")) closeDetail({ recenter: false });
    refreshGallery({ index: 0 });
  }

  function bindDetail() {
    closeBtn.addEventListener("click", () => closeDetail());
    removeBtn.addEventListener("click", () => setRemoveConfirm(true));
    cancelRemoveBtn.addEventListener("click", () => setRemoveConfirm(false));
    confirmRemoveBtn.addEventListener("click", hideCurrentArtwork);
    restoreBtn.addEventListener("click", restoreHidden);
    motionBtn.addEventListener("click", () => {
      motionPaused = !motionPaused;
      applyMotionState();
    });

    const onPointer = (event) => {
      if (motionPaused || reduceMotion.matches || !detail.classList.contains("is-open")) {
        return;
      }
      const rect = detailFrame.getBoundingClientRect();
      tilt.tx = (event.clientX - rect.left) / rect.width - 0.5;
      tilt.ty = (event.clientY - rect.top) / rect.height - 0.5;
      tilt.hovering = true;
      startTiltLoop();
    };

    detailStage.addEventListener("pointermove", onPointer);
    detailStage.addEventListener("pointerdown", onPointer);
    detailStage.addEventListener("pointerleave", () => resetTilt(false));
    detailStage.addEventListener("pointerup", (event) => {
      if (event.pointerType === "touch") resetTilt(false);
    });
  }

  function bindKeys() {
    window.addEventListener("keydown", (event) => {
      if (detail.classList.contains("is-open")) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeDetail();
        }
        return;
      }
      if (!artworks.length) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    });
  }

  function startAtmosphere(kind) {
    stopAtmosphere();
    atmosphere = createAtmosphere(canvas, kind);
    atmosphere.resize();
    atmosphere.setPlaying(!motionPaused && !reduceMotion.matches);
  }

  function stopAtmosphere() {
    if (atmosphere) {
      atmosphere.destroy();
      atmosphere = null;
    }
  }

  function createAtmosphere(target, kind) {
    const ctx = target.getContext("2d");
    let width = 0;
    let height = 0;
    let raf = 0;
    let playing = false;
    let t = 0;
    const particles = [];

    function resize() {
      const rect = target.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      target.width = Math.floor(width * dpr);
      target.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    }

    function seed() {
      particles.length = 0;
      const count =
        kind === "rays" ? 7 : kind === "silver" ? 36 : kind === "sea" ? 42 : 48;
      for (let i = 0; i < count; i += 1) {
        particles.push(makeParticle(i, count));
      }
    }

    function makeParticle(i, count) {
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.6 + Math.random() * 2.4,
        vx: 0.15 + Math.random() * 0.55,
        vy: -0.08 + Math.random() * 0.22,
        a: 0.12 + Math.random() * 0.28,
        p: Math.random() * Math.PI * 2,
        i,
        count,
      };
    }

    function drawSea() {
      ctx.clearRect(0, 0, width, height);
      const shimmer = ctx.createLinearGradient(0, height * 0.18, width, height * 0.42);
      shimmer.addColorStop(0, "rgba(255,255,255,0)");
      shimmer.addColorStop(0.5, `rgba(255, 248, 230, ${0.08 + Math.sin(t * 0.8) * 0.04})`);
      shimmer.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = shimmer;
      ctx.fillRect(0, height * 0.12, width, height * 0.38);

      particles.forEach((p) => {
        p.x += p.vx * 1.4;
        p.y += Math.sin(t + p.p) * 0.25;
        if (p.x > width + 8) p.x = -8;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(255, 252, 245, ${p.a})`;
        ctx.lineWidth = 1;
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + 10, p.y - 3, p.x + 22, p.y + 1);
        ctx.stroke();
      });
    }

    function drawRays() {
      ctx.clearRect(0, 0, width, height);
      particles.forEach((p, idx) => {
        const x = width * (0.18 + idx * 0.1) + Math.sin(t * 0.4 + idx) * 8;
        const grad = ctx.createLinearGradient(x, 0, x + 40, height);
        grad.addColorStop(0, `rgba(255, 214, 140, ${0.16 + Math.sin(t + idx) * 0.05})`);
        grad.addColorStop(1, "rgba(255, 214, 140, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 28, 0);
        ctx.lineTo(x + 70, height);
        ctx.lineTo(x + 18, height);
        ctx.closePath();
        ctx.fill();
      });
    }

    function drawPetals() {
      ctx.clearRect(0, 0, width, height);
      particles.forEach((p) => {
        p.x += Math.sin(t * 0.6 + p.p) * 0.35 + 0.12;
        p.y += 0.18 + p.r * 0.04;
        if (p.y > height + 6) {
          p.y = -6;
          p.x = Math.random() * width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(t * 0.4 + p.p);
        ctx.fillStyle =
          p.i % 3 === 0
            ? `rgba(255, 236, 170, ${p.a + 0.1})`
            : `rgba(255, 255, 255, ${p.a + 0.08})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    function drawSilver() {
      ctx.clearRect(0, 0, width, height);
      const sky = ctx.createLinearGradient(0, 0, 0, height * 0.55);
      sky.addColorStop(0, `rgba(220, 232, 245, ${0.08 + Math.sin(t * 0.5) * 0.03})`);
      sky.addColorStop(1, "rgba(220, 232, 245, 0)");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height * 0.55);

      particles.forEach((p) => {
        p.x += 0.12;
        p.y += Math.sin(t + p.p) * 0.12;
        if (p.x > width + 4) p.x = -4;
        const sparkle = 0.25 + Math.abs(Math.sin(t * 2 + p.p)) * 0.55;
        ctx.fillStyle = `rgba(245, 248, 255, ${sparkle * p.a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    function drawClouds() {
      ctx.clearRect(0, 0, width, height);
      particles.forEach((p) => {
        p.x += 0.16 + p.r * 0.02;
        if (p.x > width + 30) p.x = -30;
        const y = ((p.i / p.count) * height * 0.55 + Math.sin(t * 0.3 + p.p) * 8) % (height * 0.6);
        const grd = ctx.createRadialGradient(p.x, y, 2, p.x, y, 28 + p.r * 8);
        grd.addColorStop(0, `rgba(255, 244, 220, ${0.1 + p.a * 0.25})`);
        grd.addColorStop(1, "rgba(255, 244, 220, 0)");
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(p.x, y, 28 + p.r * 8, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    function drawPollen() {
      ctx.clearRect(0, 0, width, height);
      particles.forEach((p) => {
        p.x += 0.55 + p.vx;
        p.y += Math.sin(t * 1.1 + p.p) * 0.45;
        if (p.x > width + 10) {
          p.x = -10;
          p.y = Math.random() * height;
        }
        ctx.strokeStyle = `rgba(232, 186, 92, ${p.a})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + 16 + p.r * 4, p.y - 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 220, 140, ${p.a + 0.1})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    const painters = {
      sea: drawSea,
      rays: drawRays,
      petals: drawPetals,
      silver: drawSilver,
      clouds: drawClouds,
      pollen: drawPollen,
    };

    function frame() {
      if (!playing) return;
      t += 0.016;
      (painters[kind] || drawClouds)();
      raf = requestAnimationFrame(frame);
    }

    function setPlaying(next) {
      playing = Boolean(next);
      cancelAnimationFrame(raf);
      if (playing) {
        raf = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    }

    function destroy() {
      playing = false;
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, width, height);
      window.removeEventListener("resize", resize);
    }

    window.addEventListener("resize", resize);
    return { resize, setPlaying, destroy };
  }

  function setGallery(nextId, { keepHash = false } = {}) {
    const gallery = galleries[nextId];
    if (!gallery) return;
    if (detail.classList.contains("is-open")) closeDetail();
    galleryId = nextId;
    artworks = visibleWorks(gallery);
    ledeEl.innerHTML = `<span class="lede-zh">${escapeHtml(gallery.lede)}</span><span class="lede-en">${escapeHtml(gallery.ledeEn || "")}</span>`;
    modeButtons.forEach((btn) => {
      const on = btn.dataset.gallery === galleryId;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    renderGallery();
    updateRestoreControl();
    activeIndex = 0;
    if (artworks.length) setActive(0);
    requestAnimationFrame(() => {
      recenterActive(false);
      requestAnimationFrame(() => recenterActive(false));
    });
    if (!keepHash) history.replaceState(null, "", `#${galleryId}`);
  }

  function bindModes() {
    modeButtons.forEach((btn) => {
      btn.addEventListener("click", () => setGallery(btn.dataset.gallery));
    });
  }

  function syncBgmButtons(on) {
    bgmButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("is-on", on);
      btn.textContent = on ? "BGM on · 音乐开" : "BGM · 音乐";
    });
  }

  function bindBgm() {
    bgmButtons.forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.GalleryAudio) return;
        const on = await window.GalleryAudio.toggle();
        syncBgmButtons(on);
      });
    });
  }

  function findWork(id) {
    for (const key of Object.keys(galleries)) {
      const index = galleries[key].works.findIndex((art) => art.id === id);
      if (index >= 0) return { galleryId: key, index };
    }
    return null;
  }

  function openFromHash() {
    const id = location.hash.replace("#", "");
    if (!id || id === "originals") {
      setGallery("originals", { keepHash: true });
      return;
    }
    if (id === "ai") {
      setGallery("ai", { keepHash: true });
      return;
    }
    const found = findWork(id);
    if (found) {
      setGallery(found.galleryId, { keepHash: true });
      const visibleIndex = artworks.findIndex((art) => art.id === id);
      if (visibleIndex < 0) {
        history.replaceState(null, "", `#${galleryId}`);
        return;
      }
      scrollToIndex(visibleIndex, false);
      openDetail(visibleIndex);
    }
  }

  function init() {
    if (!galleries.originals) return;
    bindCarousel();
    bindDetail();
    bindKeys();
    bindModes();
    bindBgm();
    setGallery("originals", { keepHash: true });
    window.addEventListener("resize", () => recenterActive(false));
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => recenterActive(false));
    }
    window.addEventListener("load", () => recenterActive(false));
    reduceMotion.addEventListener("change", () => {
      if (reduceMotion.matches) motionPaused = true;
      if (detail.classList.contains("is-open")) applyMotionState();
    });
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
  }

  init();
})();
