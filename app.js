(() => {
  const artworks = window.ARTWORKS || [];
  const carousel = document.getElementById("carousel");
  const dotsEl = document.getElementById("dots");
  const prevBtn = document.querySelector(".nav-btn.prev");
  const nextBtn = document.querySelector(".nav-btn.next");
  const detail = document.getElementById("detail");
  const detailImage = document.getElementById("detail-image");
  const detailCopy = document.getElementById("detail-copy");
  const detailFrame = document.getElementById("detail-frame");
  const kenburns = document.getElementById("kenburns");
  const canvas = document.getElementById("atmosphere");
  const closeBtn = document.getElementById("close-detail");
  const motionBtn = document.getElementById("toggle-motion");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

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

  function slideEls() {
    return [...carousel.querySelectorAll(".slide")];
  }

  function clampIndex(index) {
    return Math.max(0, Math.min(artworks.length - 1, index));
  }

  function subtitle(art) {
    return [art.artist, art.year].filter(Boolean).join(" · ");
  }

  function renderGallery() {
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
  }

  function nearestIndex() {
    const slides = slideEls();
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
    const slide = slideEls()[clampIndex(index)];
    if (!slide) return;
    const left =
      slide.offsetLeft - (carousel.clientWidth - slide.clientWidth) / 2;
    carousel.scrollTo({
      left,
      behavior: smooth && !reduceMotion.matches ? "smooth" : "auto",
    });
    setActive(index);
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
    bits.push(`<p class="meta-line">${escapeHtml(subtitle(art))}</p>`);
    if (art.location) {
      bits.push(`<p class="meta-line">${escapeHtml(art.location)}</p>`);
    }
    bits.push(`<p class="note">${escapeHtml(art.note)}</p>`);
    if (art.link) {
      bits.push(
        `<a class="source-link" href="${escapeHtml(art.link)}" target="_blank" rel="noopener noreferrer">Artwork source · 作品来源</a>`
      );
    }

    if (art.philosophy) {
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

    if (art.poem) {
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

  function updateMotionButton() {
    motionBtn.setAttribute("aria-pressed", motionPaused ? "true" : "false");
    motionBtn.textContent = motionPaused
      ? "Play animation · 播放"
      : "Pause animation · 暂停";
  }

  function applyMotionState() {
    const playing = !motionPaused && !reduceMotion.matches;
    kenburns.classList.toggle("is-playing", playing);
    if (atmosphere) atmosphere.resize();
    if (atmosphere) atmosphere.setPlaying(playing);
    updateMotionButton();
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
    detail.hidden = false;
    resetDetailScroll();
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

  function resetDetailScroll() {
    detailCopy.scrollTop = 0;
    detail.scrollTop = 0;
    const layout = detail.querySelector(".detail-layout");
    if (layout) layout.scrollTop = 0;
  }

  function closeDetail() {
    stopAtmosphere();
    kenburns.classList.remove("is-playing");
    detail.classList.remove("is-open");
    resetDetailScroll();
    document.body.classList.remove("detail-open");
    detailFrame.style.transform = "";
    window.setTimeout(() => {
      if (!detail.classList.contains("is-open")) detail.hidden = true;
    }, 420);
    if (location.hash) history.replaceState(null, "", location.pathname);
    scrollToIndex(activeIndex, false);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    else carousel.focus();
  }

  function bindDetail() {
    closeBtn.addEventListener("click", closeDetail);
    motionBtn.addEventListener("click", () => {
      motionPaused = !motionPaused;
      applyMotionState();
    });

    detail.addEventListener("pointermove", (event) => {
      if (motionPaused || reduceMotion.matches) {
        detailFrame.style.transform = "";
        return;
      }
      const rect = detailFrame.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      detailFrame.style.transform = `rotateY(${(x * 6).toFixed(2)}deg) rotateX(${(-y * 5).toFixed(2)}deg)`;
    });

    detail.addEventListener("pointerleave", () => {
      detailFrame.style.transform = "";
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

  function openFromHash() {
    const id = location.hash.replace("#", "");
    const index = artworks.findIndex((art) => art.id === id);
    if (index >= 0) {
      scrollToIndex(index, false);
      openDetail(index);
    }
  }

  function init() {
    if (!artworks.length) return;
    renderGallery();
    bindCarousel();
    bindDetail();
    bindKeys();
    setActive(0);
    requestAnimationFrame(() => scrollToIndex(0, false));
    window.addEventListener("resize", () => scrollToIndex(activeIndex, false));
    reduceMotion.addEventListener("change", () => {
      if (reduceMotion.matches) motionPaused = true;
      if (detail.classList.contains("is-open")) applyMotionState();
    });
    openFromHash();
  }

  init();
})();
