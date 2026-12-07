/*
  Ignition: keywords set in weight.

  Every [data-ig-split] element is split into letters. Each letter's weight is
  its keyword's base weight (data-weight 1-5) plus a few live terms:
    - ignition: unlit hairline, a flare to black, then a settle to base,
      run once per band as it scrolls into view;
    - breath: a slow travelling wave while motion is on; it settles after a
      stretch with no input and picks up again on the next move, scroll or key,
      so an idle tab stops redrawing;
    - heat: letters near the pointer swell;
    - sparks: a click or tap sends a ring of weight across the page;
    - spotlight: a topic tab, hovered or pressed, thins every other topic
      down to a faint hairline, and pressing one sends a flare through its words.
  Each keyword's box is locked to its width a few hundred units above its
  base weight, so the animation never reflows the page.
*/
(() => {
  "use strict";

  const html = document.documentElement;
  const splitTargets = Array.from(document.querySelectorAll("[data-ig-split]"));

  if (!splitTargets.length) {
    html.classList.remove("ig-pending");
    return;
  }

  const BASE = { 1: 200, 2: 360, 3: 560, 4: 780, 5: 980 };
  const MIN = 200;
  const MAX = 1000;
  const LOCK_HEADROOM = 420;
  const UNLIT = 0.26;
  const BREATH_AMP = 30;
  const BREATH_SPEED = 1.9;
  const HEAT_AMP = 340;
  const HEAT_AMP_REDUCED = 170;
  const RING_AMP = 440;
  const RING_SPEED = 1.25; // px per ms
  const RING_LIFE = 1500;
  const DIM_WEIGHT = 0.94; // share of the way a dimmed letter thins to MIN
  const DIM_OPACITY = 0.66; // share of its opacity a dimmed letter loses
  const PULSE_LIFE = 1500;
  const IDLE_AFTER = 12000; // ms without input before the breath settles
  const STORAGE_KEY = "bo-ignition-motion";

  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = reduceQuery.matches;
  let paused = readPaused();

  const bands = [];
  const bandByElement = new Map();
  const keywords = [];
  const letters = [];
  let rings = [];
  let touchStart = null;
  let activeTopic = null;
  let previewTopic = null;

  const pointer = { inside: false, cx: 0, cy: 0 };
  let heat = 0;
  let motion = reduced || paused ? 0 : 1;
  let fontPx = 64;
  let sigma = 70;
  let ringWidth = 36;
  let breathK = 0.001;
  let raf = 0;
  let last = 0;
  let started = false;
  let lastInput = window.performance.now();

  document.querySelectorAll("[data-ig-band]").forEach((element, index) => {
    const band = { element, index, visible: false, lit: false, letters: [], keywords: [] };
    bands.push(band);
    bandByElement.set(element, band);
  });

  splitTargets.forEach(split);

  function split(target) {
    const text = target.textContent.replace(/\s+/g, " ").trim();
    const band = bandByElement.get(target.closest("[data-ig-band]")) || bands[0];
    const base = BASE[target.dataset.weight] || BASE[3];
    const hot = target.matches(".ig-title, .ig-close__title");
    const topic = target.dataset.topic || null;

    const label = document.createElement("span");
    label.className = "ig-sr";
    label.textContent = text;

    const glyphs = document.createElement("span");
    glyphs.className = "ig-glyphs";
    glyphs.setAttribute("aria-hidden", "true");

    const keyword = {
      target,
      glyphs,
      base,
      index: band.keywords.length,
      topic,
      parts: [],
      letters: [],
    };

    text.split(" ").forEach((word) => {
      const part = document.createElement("span");
      part.className = "ig-part";

      Array.from(word).forEach((character) => {
        const element = document.createElement("span");
        element.className = "ig-l";
        element.textContent = character;
        part.appendChild(element);

        const letter = {
          element,
          band,
          base,
          hot,
          topic,
          dim: 0,
          pulseAt: -Infinity,
          x: 0,
          y: 0,
          weight: -1,
          opacity: -1,
          heat: -1,
          igniteAt: Infinity,
        };
        letters.push(letter);
        band.letters.push(letter);
        keyword.letters.push(letter);
      });

      glyphs.appendChild(part);
      keyword.parts.push(part);
    });

    keywords.push(keyword);
    band.keywords.push(keyword);
    target.textContent = "";
    target.append(label, glyphs);
  }

  // Lock each keyword to its width a few hundred units above its base weight,
  // in em so the lock survives font-size changes. A keyword that fits on one
  // line is locked as a whole, so its own word spaces stay natural; one that
  // has to wrap is locked word by word. Brief swells past the lock (a spark
  // passing through) overflow into the gap rather than reflowing the page.
  function lockWidths() {
    keywords.forEach((keyword) => {
      keyword.glyphs.style.width = "";
      keyword.glyphs.classList.remove("is-locked");
      keyword.glyphs.classList.add("is-measuring");
      keyword.parts.forEach((part) => {
        part.style.width = "";
      });
    });
    letters.forEach((letter) => {
      letter.element.style.fontWeight = Math.min(MAX, letter.base + LOCK_HEADROOM);
    });

    const readings = keywords.map((keyword) => {
      const box = keyword.target.matches("li") ? keyword.target.parentElement : keyword.target;
      return {
        size: parseFloat(window.getComputedStyle(keyword.glyphs).fontSize) || 16,
        width: keyword.glyphs.getBoundingClientRect().width,
        available: box.clientWidth,
        parts: keyword.parts.map((part) => part.getBoundingClientRect().width),
      };
    });

    keywords.forEach((keyword, index) => {
      const reading = readings[index];
      keyword.glyphs.classList.remove("is-measuring");
      if (reading.width <= reading.available) {
        keyword.glyphs.style.width = `${(reading.width / reading.size + 0.02).toFixed(3)}em`;
        keyword.glyphs.classList.add("is-locked");
      } else {
        keyword.parts.forEach((part, partIndex) => {
          part.style.width = `${(reading.parts[partIndex] / reading.size + 0.02).toFixed(3)}em`;
        });
      }
    });

    letters.forEach((letter) => {
      letter.element.style.fontWeight = letter.weight > 0 ? letter.weight : "";
    });
  }

  function measure() {
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    letters.forEach((letter) => {
      const rect = letter.element.getBoundingClientRect();
      letter.x = rect.left + rect.width / 2 + scrollX;
      letter.y = rect.top + rect.height / 2 + scrollY;
    });

    const sample = document.querySelector(".ig-words");
    fontPx = sample ? parseFloat(window.getComputedStyle(sample).fontSize) || 64 : 64;
    sigma = fontPx * 1.1;
    ringWidth = fontPx * 0.55;
    breathK = (Math.PI * 2) / (fontPx * 10);
  }

  function litNow(letter) {
    letter.igniteAt = -1e9;
  }

  function lightEverything() {
    bands.forEach((band) => {
      band.lit = true;
      band.letters.forEach(litNow);
    });
  }

  function ignite(band, now) {
    if (band.lit) return;
    band.lit = true;

    if (reduced || paused) {
      band.letters.forEach(litNow);
      return;
    }

    // Heaviest keywords catch first, so each band's entrance reads out its
    // own weights instead of repeating one left-to-right stagger.
    const count = Math.max(1, band.letters.length);
    const isTitle = band.index === 0;
    const stagger = isTitle ? 70 : Math.min(16, 820 / count);
    const delay = isTitle ? 160 : 40;
    const order = band.keywords
      .slice()
      .sort((a, b) => b.base - a.base || a.index - b.index);
    let step = 0;
    order.forEach((keyword) => {
      keyword.letters.forEach((letter) => {
        letter.igniteAt = now + delay + step * stagger;
        step += 1;
      });
    });
  }

  // Write the resting state without waiting for a frame, so nothing flashes
  // when the pending class comes off.
  function applyRestingState() {
    letters.forEach((letter) => {
      const isLit = letter.igniteAt !== Infinity;
      const weight = isLit ? letter.base : MIN;
      const opacity = isLit ? 1 : UNLIT;
      letter.weight = weight;
      letter.opacity = opacity;
      letter.element.style.fontWeight = weight;
      letter.element.style.opacity = opacity === 1 ? "" : String(opacity);
    });
  }

  function litTopic() {
    return previewTopic || activeTopic;
  }

  // Pressing a tab sends a flare through its words, heaviest first.
  function pulseTopic(topic, now) {
    if (reduced) return;
    const order = keywords
      .filter((keyword) => keyword.topic === topic)
      .sort((a, b) => b.base - a.base || a.index - b.index);
    let step = 0;
    order.forEach((keyword) => {
      keyword.letters.forEach((letter) => {
        letter.pulseAt = now + step * 22;
        step += 1;
      });
    });
  }

  function schedule() {
    if (!raf && started) raf = window.requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;

    // The breath fades out once the visitor has been still for a while, and
    // back in on their next input (see wake).
    const idle = now - lastInput > IDLE_AFTER;
    const motionTarget = reduced || paused || idle ? 0 : 1;
    motion += (motionTarget - motion) * (1 - Math.exp(-dt / 380));
    if (Math.abs(motionTarget - motion) < 0.003) motion = motionTarget;

    const heatTarget = pointer.inside ? 1 : 0;
    heat += (heatTarget - heat) * (1 - Math.exp(-dt / (heatTarget ? 200 : 520)));
    if (Math.abs(heatTarget - heat) < 0.004) heat = heatTarget;

    rings = rings.filter((ring) => now - ring.start < RING_LIFE);

    const px = pointer.cx + window.scrollX;
    const py = pointer.cy + window.scrollY;
    const twoSigma2 = 2 * sigma * sigma;
    const heatReach = twoSigma2 * 9;
    const heatAmp = reduced ? HEAT_AMP_REDUCED : HEAT_AMP;
    const seconds = now / 1000;
    const topic = litTopic();
    const dimEase = reduced ? 1 : 1 - Math.exp(-dt / 190);
    // A resting pointer needs no frames: its heat only changes when the
    // pointer moves or the page scrolls, and both of those schedule one.
    let busy = motion > 0 || heat !== heatTarget || rings.length > 0;

    for (let i = 0; i < letters.length; i += 1) {
      const letter = letters[i];

      if (letter.topic) {
        const dimTarget = topic && letter.topic !== topic ? 1 : 0;
        letter.dim += (dimTarget - letter.dim) * dimEase;
        if (Math.abs(dimTarget - letter.dim) < 0.004) {
          letter.dim = dimTarget;
        } else {
          busy = true;
        }
      }

      if (!letter.band.visible) continue;

      let weight = MIN;
      let opacity = UNLIT;

      if (letter.igniteAt !== Infinity) {
        const age = now - letter.igniteAt;
        if (age < 0) {
          busy = true;
        } else {
          const lit = 1 - Math.exp(-age / 85);
          const flare = Math.exp(-age / 340);
          weight = MIN + (letter.base - MIN) * lit + (MAX - letter.base) * flare * lit;
          opacity = UNLIT + (1 - UNLIT) * lit;
          if (age < 2200) busy = true;
        }
      }

      if (motion > 0) {
        weight +=
          BREATH_AMP *
          motion *
          Math.sin(seconds * BREATH_SPEED - letter.x * breathK - letter.y * breathK * 0.55);
      }

      // What the visitor adds: pointer heat and sparks.
      let boost = 0;

      if (heat > 0) {
        const dx = letter.x - px;
        const dy = letter.y - py;
        const distance2 = dx * dx + dy * dy;
        if (distance2 < heatReach) {
          boost += heatAmp * heat * Math.exp(-distance2 / twoSigma2);
        }
      }

      for (let r = 0; r < rings.length; r += 1) {
        const ring = rings[r];
        const age = now - ring.start;
        const dx = letter.x - ring.x;
        const dy = letter.y - ring.y;
        const offset = (Math.sqrt(dx * dx + dy * dy) - age * RING_SPEED) / ringWidth;
        if (offset > -3 && offset < 3) {
          const fade = 1 - age / RING_LIFE;
          boost += RING_AMP * fade * fade * Math.exp((-offset * offset) / 2);
        }
      }

      // A pressed strip's flare: up towards the heaviest cut and back, without
      // the unlit dip of the first ignition.
      const pulseAge = now - letter.pulseAt;
      if (pulseAge < PULSE_LIFE) {
        if (pulseAge < 0) {
          busy = true;
        } else {
          boost += (MAX - letter.base) * (1 - Math.exp(-pulseAge / 60)) * Math.exp(-pulseAge / 300);
          busy = true;
        }
      }

      weight += boost;

      // Spotlight: other topics thin down to a faint hairline.
      if (letter.dim > 0) {
        weight += (MIN - weight) * letter.dim * DIM_WEIGHT;
        opacity *= 1 - letter.dim * DIM_OPACITY;
      }

      const rounded = Math.round(weight < MIN ? MIN : weight > MAX ? MAX : weight);
      if (rounded !== letter.weight) {
        letter.weight = rounded;
        letter.element.style.fontWeight = rounded;
      }

      const settled = opacity > 0.985 ? 1 : Math.round(opacity * 100) / 100;
      if (settled !== letter.opacity) {
        letter.opacity = settled;
        letter.element.style.opacity = settled === 1 ? "" : String(settled);
      }

      // Headings stay ink at rest and only blush pink where the visitor warms them.
      if (letter.hot) {
        const glow = Math.round(Math.min(1, boost / 220) * 20) / 20;
        if (glow !== letter.heat) {
          letter.heat = glow;
          letter.element.style.setProperty("--h", String(glow));
        }
      }
    }

    if (busy) {
      schedule();
    } else {
      last = 0;
    }
  }

  // Any input keeps the breath going (see IDLE_AFTER). Capturing on window
  // also catches scrolls inside elements, such as the tab row.
  function wake() {
    lastInput = window.performance.now();
    schedule();
  }

  ["pointermove", "pointerdown", "keydown", "focusin", "wheel", "scroll"].forEach((type) => {
    window.addEventListener(type, wake, { capture: true, passive: true });
  });

  // Pointer heat (mouse and pen only; touch scrolls).
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch") return;
      pointer.cx = event.clientX;
      pointer.cy = event.clientY;
      pointer.inside = true;
      schedule();
    },
    { passive: true }
  );

  html.addEventListener("pointerleave", () => {
    pointer.inside = false;
    schedule();
  });

  window.addEventListener("blur", () => {
    pointer.inside = false;
    schedule();
  });

  // Sparks: a mouse or pen press fires at once; a finger fires only on a tap,
  // so scrolling never sets one off.
  function canSpark(event) {
    if (reduced || !started || event.button > 0) return false;
    const target = event.target instanceof Element ? event.target : null;
    return !(target && target.closest("a, button, input, textarea, select, summary, label, .site-header"));
  }

  function spark(clientX, clientY) {
    rings.push({
      x: clientX + window.scrollX,
      y: clientY + window.scrollY,
      start: window.performance.now(),
    });
    if (rings.length > 4) rings.shift();
    schedule();
  }

  document.addEventListener("pointerdown", (event) => {
    if (!canSpark(event)) return;
    if (event.pointerType === "touch") {
      touchStart = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        time: window.performance.now(),
      };
      return;
    }
    spark(event.clientX, event.clientY);
  });

  document.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "touch" || !touchStart || event.pointerId !== touchStart.id) return;
    const moved = Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y);
    const quick = window.performance.now() - touchStart.time < 450;
    touchStart = null;
    if (moved < 10 && quick && canSpark(event)) spark(event.clientX, event.clientY);
  });

  document.addEventListener("pointercancel", () => {
    touchStart = null;
  });

  // Topic key: hover (mouse or pen) previews a topic, a press holds it.
  const key = document.querySelector("[data-ig-key]");
  const topicButtons = Array.from(document.querySelectorAll("[data-ig-topic]"));
  const hint = document.querySelector("[data-ig-hint]");
  const hintDefault = hint ? hint.textContent.replace(/\s+/g, " ").trim() : "";
  let hintTopic = null;

  // The hint line under the title carries the lit topic's note.
  function syncHint(lit) {
    if (!hint || lit === hintTopic) return;
    hintTopic = lit;
    const button = lit ? topicButtons.find((item) => item.dataset.igTopic === lit) : null;
    const name = button ? button.querySelector(".ig-tab__name") : null;
    if (!button || !button.dataset.note || !name) {
      hint.textContent = hintDefault;
      return;
    }
    const label = document.createElement("strong");
    label.textContent = name.textContent;
    hint.textContent = "";
    hint.append(label, ` ${button.dataset.note}`);
  }

  function syncTopics() {
    const lit = litTopic();
    topicButtons.forEach((button) => {
      const topic = button.dataset.igTopic;
      button.setAttribute("aria-pressed", String(topic === activeTopic));
      button.classList.toggle("is-lit", topic === lit);
    });
    syncHint(lit);
    schedule();
  }

  // On a narrow screen the row scrolls; bring a pressed tab fully into view
  // without moving the page.
  function revealTab(button) {
    if (!key || key.scrollWidth <= key.clientWidth) return;
    const row = key.getBoundingClientRect();
    const tab = button.getBoundingClientRect();
    const margin = 16;
    let shift = 0;
    if (tab.left < row.left + margin) shift = tab.left - row.left - margin;
    else if (tab.right > row.right - margin) shift = tab.right - row.right + margin;
    if (shift) key.scrollBy({ left: shift, behavior: reduced ? "auto" : "smooth" });
  }

  topicButtons.forEach((button) => {
    const topic = button.dataset.igTopic;

    button.addEventListener("click", () => {
      activeTopic = activeTopic === topic ? null : topic;
      // A press settles the question: drop the hover preview until the
      // pointer moves to another strip.
      previewTopic = null;
      if (activeTopic) pulseTopic(activeTopic, window.performance.now());
      revealTab(button);
      syncTopics();
    });

    button.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      previewTopic = topic;
      syncTopics();
    });

    button.addEventListener("pointerleave", () => {
      if (previewTopic !== topic) return;
      previewTopic = null;
      syncTopics();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !activeTopic) return;
    activeTopic = null;
    syncTopics();
  });

  // Pause control.
  const motionButton = document.querySelector("[data-ig-motion]");
  const motionLabel = motionButton ? motionButton.querySelector("[data-ig-motion-label]") : null;

  function syncMotionButton() {
    if (!motionButton) return;
    motionButton.hidden = reduced;
    motionButton.classList.toggle("is-paused", paused);
    if (motionLabel) motionLabel.textContent = paused ? "Play motion" : "Pause motion";
  }

  // Step the control aside while the footer is on screen.
  const footer = document.querySelector(".site-footer");
  if (motionButton && footer && "IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      motionButton.classList.toggle("is-tucked", entries[0].isIntersecting);
    }).observe(footer);
  }

  if (motionButton) {
    motionButton.addEventListener("click", () => {
      paused = !paused;
      writePaused(paused);
      if (paused) lightEverything();
      syncMotionButton();
      schedule();
    });
  }

  const onReduceChange = () => {
    reduced = reduceQuery.matches;
    if (reduced) {
      rings = [];
      lightEverything();
    }
    syncMotionButton();
    schedule();
  };

  if (reduceQuery.addEventListener) {
    reduceQuery.addEventListener("change", onReduceChange);
  } else if (reduceQuery.addListener) {
    reduceQuery.addListener(onReduceChange);
  }

  function readPaused() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "paused";
    } catch (error) {
      return false;
    }
  }

  function writePaused(value) {
    try {
      if (value) {
        window.localStorage.setItem(STORAGE_KEY, "paused");
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch (error) {
      // Storage can be blocked; the toggle still works for this visit.
    }
  }

  function start() {
    if (started) return;

    lockWidths();
    if (reduced || paused) lightEverything();
    applyRestingState();
    measure();
    started = true;
    html.classList.remove("ig-pending");
    syncMotionButton();

    if ("IntersectionObserver" in window) {
      const visibility = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const band = bandByElement.get(entry.target);
            if (band) band.visible = entry.isIntersecting;
          });
          schedule();
        },
        { rootMargin: "20% 0px 20% 0px" }
      );

      const ignition = new IntersectionObserver(
        (entries) => {
          const now = window.performance.now();
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const band = bandByElement.get(entry.target);
            if (band) ignite(band, now);
            ignition.unobserve(entry.target);
          });
          schedule();
        },
        { rootMargin: "0px 0px -18% 0px" }
      );

      bands.forEach((band) => {
        visibility.observe(band.element);
        ignition.observe(band.element);
      });
    } else {
      bands.forEach((band) => {
        band.visible = true;
      });
      lightEverything();
    }

    let measureTimer = 0;
    let lastWidth = window.innerWidth;
    const remeasure = () => {
      window.clearTimeout(measureTimer);
      measureTimer = window.setTimeout(() => {
        // Whether a keyword fits on one line depends on the width.
        if (window.innerWidth !== lastWidth) {
          lastWidth = window.innerWidth;
          lockWidths();
        }
        measure();
      }, 120);
    };

    if ("ResizeObserver" in window) {
      new ResizeObserver(remeasure).observe(document.querySelector("main") || document.body);
    }
    window.addEventListener("resize", remeasure);
    window.addEventListener("load", remeasure);

    // On a slow connection the page starts on the fallback face, so the
    // boxes were locked to its widths. Lock them again once Nunito arrives.
    if (!fontLoaded) {
      fontLoad.then(() => {
        lockWidths();
        measure();
      });
    }

    lastInput = window.performance.now();
    schedule();
  }

  let fontLoaded = false;
  const fontLoad = (
    document.fonts && document.fonts.load
      ? document.fonts.load('1000 1em "Nunito"').catch(() => {})
      : Promise.resolve()
  ).then(() => {
    fontLoaded = true;
  });
  const timeout = new Promise((resolve) => {
    window.setTimeout(resolve, 2400);
  });

  Promise.race([fontLoad, timeout]).then(start);
})();
