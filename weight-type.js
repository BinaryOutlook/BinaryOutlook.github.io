/*
  Weight type: rounded variable letters that ignite as they come into view
  and answer the pointer. Shared by the site footer and the writing index;
  the Ignition page runs its own, fuller engine (ignition.js).

  Markup
    [data-wt]          Split into letters. The resting weight comes from CSS
                       (font-weight), so the page reads the same without JS.
    [data-wt-ignite]   Lights its letters once, in reading order, as it
                       scrolls into view: unlit hairline, a flare, then rest.
                       Letters outside one rest at their weight from the start.
    [data-wt-lift="N"] Hovering or focusing the element lifts its letters by
                       N weight units.
    [data-wt-glow]     Letters blush towards --wt-glow where they are warmed.
    [data-wt-room="N"] The most its letters may rise above rest (default 380).
                       Boxes are locked to it, so a smaller room keeps light
                       words from sitting in loose boxes.
    [data-wt-roar]     Roars once its scope has lit, and again when clicked
                       or tapped: a weight wave runs out from it through the
                       scope's letters at ROAR_SPEED, and the element carries
                       .is-roaring meanwhile so CSS can draw the matching ring.
                       It also dispatches a bubbling "wt:roar" event carrying
                       its centre (client px) and speed.
  Letters near a mouse or pen swell. Nothing moves on its own after the
  entrance, so frames only run while something is changing.

  The words stay in the page once, as a transparent text layer stacked over
  the letters (see .wt-text in styles.css). Selecting, copying, find-in-page
  and screen readers all meet that plain text; the animated letters are drawn
  by CSS from data-c and hidden from assistive technology.
*/
(() => {
  "use strict";

  const targets = Array.from(document.querySelectorAll("[data-wt]"));
  if (!targets.length) return;

  const MIN = 200;
  const MAX = 1000;
  const UNLIT = 0.26;
  const ROOM = 380; // default room; see data-wt-room
  const HEAT_AMP = 300;
  const HEAT_AMP_REDUCED = 150;
  const FONT_WAIT = 1200;
  const ROAR_SPEED = 1.2; // px per ms; the footer's CSS ring grows at the same rate
  const ROAR_AMP = 520;
  const ROAR_RISE = 150; // ms from the wave front to a letter's peak
  const ROAR_RING = 1450; // ms .is-roaring stays on, covering both CSS rings

  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = reduceQuery.matches;

  const scopes = new Map();
  const lifts = new Map();
  const roars = [];
  const words = [];
  const letters = [];
  const pointer = { inside: false, cx: 0, cy: 0 };
  let heat = 0;
  let raf = 0;
  let last = 0;
  let started = false;

  function scopeFor(target) {
    const element = target.closest("[data-wt-ignite]");
    if (!element) return null;
    let scope = scopes.get(element);
    if (!scope) {
      scope = { element, visible: false, lit: false, letters: [] };
      scopes.set(element, scope);
    }
    return scope;
  }

  function liftFor(target) {
    const element = target.closest("[data-wt-lift]");
    if (!element) return null;
    let lift = lifts.get(element);
    if (!lift) {
      lift = { element, amount: parseFloat(element.dataset.wtLift) || 0, hot: false };
      lifts.set(element, lift);
    }
    return lift;
  }

  targets.forEach(split);

  document.querySelectorAll("[data-wt-roar]").forEach((element) => {
    roars.push({ element, timer: 0 });
  });

  function split(target) {
    const text = target.textContent.replace(/\s+/g, " ").trim();
    if (!text) return;

    const base = Math.round(parseFloat(window.getComputedStyle(target).fontWeight)) || 400;
    const scope = scopeFor(target);
    const lift = liftFor(target);
    const glow = target.closest("[data-wt-glow]") !== null;
    const roomHost = target.closest("[data-wt-room]");
    const room = (roomHost && parseFloat(roomHost.dataset.wtRoom)) || ROOM;

    const label = document.createElement("span");
    label.className = "wt-text";
    label.textContent = text;

    // The text layer rides inside the row of letters, positioned over it, so
    // the row sits in its line exactly as it would alone.
    const glyphs = document.createElement("span");
    glyphs.className = "wt-glyphs";
    glyphs.appendChild(label);

    const word = { target, glyphs, base, parts: [], letters: [] };

    text.split(" ").forEach((chunk) => {
      const part = document.createElement("span");
      part.className = "wt-part";
      part.setAttribute("aria-hidden", "true");
      Array.from(chunk).forEach((character) => {
        const element = document.createElement("span");
        element.className = "wt-l";
        element.dataset.c = character;
        part.appendChild(element);

        const letter = {
          element,
          base,
          scope,
          lift,
          glow,
          room,
          rise: 0,
          sigma2: 1,
          x: 0,
          y: 0,
          weight: -1,
          opacity: -1,
          warmth: -1,
          roarAt: -1e9,
          // Letters outside an ignite scope rest lit from the start.
          igniteAt: scope && !reduced ? Infinity : -1e9,
        };
        letters.push(letter);
        word.letters.push(letter);
        if (scope) scope.letters.push(letter);
      });
      glyphs.appendChild(part);
      word.parts.push(part);
    });

    words.push(word);
    target.textContent = "";
    target.classList.add("wt-split");
    target.append(glyphs);
  }

  // Write each letter's resting state now, so the first paint already shows
  // unlit letters where an entrance is still to come.
  letters.forEach((letter) => {
    const lit = letter.igniteAt !== Infinity;
    letter.weight = lit ? letter.base : MIN;
    letter.opacity = lit ? 1 : UNLIT;
    letter.element.style.fontWeight = letter.weight;
    letter.element.style.opacity = letter.opacity === 1 ? "" : String(letter.opacity);
  });

  // Lock each word to its width at the most it can rise, in em, so nothing
  // reflows while letters swell. A word that fits on one line is locked whole;
  // one that wraps is locked word by word, and each of those boxes gives its
  // spare room back as a negative end margin, so word gaps look natural at
  // rest and a swell only spills into the gap (the room is smaller than it).
  function lockWidths() {
    words.forEach((word) => {
      word.glyphs.style.width = "";
      word.glyphs.classList.remove("is-locked");
      word.glyphs.classList.add("is-measuring");
      word.parts.forEach((part) => {
        part.style.width = "";
        part.style.marginInlineEnd = "";
      });
    });
    letters.forEach((letter) => {
      letter.element.style.fontWeight = letter.base;
    });
    const rests = words.map((word) => word.parts.map((part) => part.getBoundingClientRect().width));
    letters.forEach((letter) => {
      letter.element.style.fontWeight = Math.min(MAX, letter.base + letter.room);
    });

    const readings = words.map((word) => {
      const inline = window.getComputedStyle(word.target).display.startsWith("inline");
      const box = inline ? word.target.parentElement : word.target;
      return {
        size: parseFloat(window.getComputedStyle(word.glyphs).fontSize) || 16,
        width: word.glyphs.getBoundingClientRect().width,
        available: box.clientWidth,
        parts: word.parts.map((part) => part.getBoundingClientRect().width),
      };
    });

    words.forEach((word, index) => {
      const reading = readings[index];
      word.glyphs.classList.remove("is-measuring");
      if (reading.width <= reading.available) {
        word.glyphs.style.width = `${(reading.width / reading.size + 0.02).toFixed(3)}em`;
        word.glyphs.classList.add("is-locked");
      } else {
        word.parts.forEach((part, partIndex) => {
          const locked = reading.parts[partIndex] / reading.size + 0.02;
          const spare = locked - rests[index][partIndex] / reading.size;
          part.style.width = `${locked.toFixed(3)}em`;
          if (spare > 0) part.style.marginInlineEnd = `${(-spare).toFixed(3)}em`;
        });
      }
    });

    letters.forEach((letter) => {
      letter.element.style.fontWeight = letter.weight;
    });
  }

  function measure() {
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    words.forEach((word) => {
      const size = parseFloat(window.getComputedStyle(word.glyphs).fontSize) || 16;
      const sigma = size * 1.1;
      word.letters.forEach((letter) => {
        const rect = letter.element.getBoundingClientRect();
        letter.x = rect.left + rect.width / 2 + scrollX;
        letter.y = rect.top + rect.height / 2 + scrollY;
        letter.sigma2 = 2 * sigma * sigma;
      });
    });
  }

  function lightAll() {
    scopes.forEach((scope) => {
      scope.lit = true;
      scope.letters.forEach((letter) => {
        letter.igniteAt = -1e9;
      });
    });
  }

  function ignite(scope, now) {
    if (scope.lit) return;
    scope.lit = true;
    if (reduced) {
      scope.letters.forEach((letter) => {
        letter.igniteAt = -1e9;
      });
      return;
    }
    const stagger = Math.min(60, 900 / Math.max(1, scope.letters.length));
    scope.letters.forEach((letter, index) => {
      letter.igniteAt = now + 60 + index * stagger;
    });
    // A roar inside the scope answers once its own letters have lit.
    roars.forEach((roarer) => {
      if (!scope.element.contains(roarer.element)) return;
      const lit = scope.letters.filter((letter) => roarer.element.contains(letter.element));
      const ready = lit.length ? Math.max(...lit.map((letter) => letter.igniteAt)) : now;
      window.setTimeout(() => roar(roarer), ready - now + 240);
    });
  }

  // The wave starts at the roarer's centre and reaches each letter in its
  // scope when a ring growing at ROAR_SPEED would.
  function roar(roarer) {
    if (reduced || !started) return;
    const { element } = roarer;
    const scopeElement = element.closest("[data-wt-ignite]");
    const scope = scopeElement && scopes.get(scopeElement);
    const field = scope
      ? scope.letters
      : letters.filter((letter) => element.contains(letter.element));
    const rect = element.getBoundingClientRect();
    const ox = rect.left + rect.width / 2 + window.scrollX;
    const oy = rect.top + rect.height / 2 + window.scrollY;
    const now = window.performance.now();
    field.forEach((letter) => {
      letter.roarAt = now + Math.hypot(letter.x - ox, letter.y - oy) / ROAR_SPEED;
    });

    // Restart the CSS ring even if the last one is still running.
    window.clearTimeout(roarer.timer);
    element.classList.remove("is-roaring");
    void element.offsetWidth;
    element.classList.add("is-roaring");
    roarer.timer = window.setTimeout(() => element.classList.remove("is-roaring"), ROAR_RING);
    // Let the page answer too (the footer grid ripples from here).
    element.dispatchEvent(
      new CustomEvent("wt:roar", {
        bubbles: true,
        detail: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, speed: ROAR_SPEED },
      })
    );
    schedule();
  }

  function schedule() {
    if (!raf && started) raf = window.requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;

    const heatTarget = pointer.inside ? 1 : 0;
    heat += (heatTarget - heat) * (1 - Math.exp(-dt / (heatTarget ? 200 : 520)));
    if (Math.abs(heatTarget - heat) < 0.004) heat = heatTarget;

    // A resting pointer needs no frames: its heat only changes when the
    // pointer moves or the page scrolls, and both of those schedule one.
    let busy = heat !== heatTarget;
    const riseEase = reduced ? 1 : 1 - Math.exp(-dt / 140);
    const heatAmp = reduced ? HEAT_AMP_REDUCED : HEAT_AMP;
    const px = pointer.cx + window.scrollX;
    const py = pointer.cy + window.scrollY;

    for (let i = 0; i < letters.length; i += 1) {
      const letter = letters[i];

      if (letter.lift) {
        const riseTarget = letter.lift.hot ? 1 : 0;
        if (letter.rise !== riseTarget) {
          letter.rise += (riseTarget - letter.rise) * riseEase;
          if (Math.abs(riseTarget - letter.rise) < 0.004) letter.rise = riseTarget;
          else busy = true;
        }
      }

      if (letter.scope && !letter.scope.visible) continue;

      let weight = MIN;
      let opacity = UNLIT;
      const age = now - letter.igniteAt;
      if (age >= 2200) {
        weight = letter.base;
        opacity = 1;
      } else if (age >= 0) {
        const lit = 1 - Math.exp(-age / 85);
        const flare = Math.exp(-age / 340);
        weight = MIN + (letter.base - MIN) * lit + (MAX - letter.base) * flare * lit;
        opacity = UNLIT + (1 - UNLIT) * lit;
        busy = true;
      } else if (letter.igniteAt !== Infinity) {
        busy = true;
      }

      let boost = letter.lift ? letter.lift.amount * letter.rise : 0;
      let roared = 0;
      const since = now - letter.roarAt;
      if (since < 0) {
        busy = true;
      } else if (since < ROAR_RISE * 7) {
        const u = since / ROAR_RISE;
        roared = ROAR_AMP * u * Math.exp(1 - u);
        boost += roared;
        busy = true;
      }
      let warmed = 0;
      if (heat > 0) {
        const dx = letter.x - px;
        const dy = letter.y - py;
        const distance2 = dx * dx + dy * dy;
        if (distance2 < letter.sigma2 * 4.5) {
          warmed = heatAmp * heat * Math.exp(-distance2 / letter.sigma2);
          boost += warmed;
        }
      }
      weight += Math.min(letter.room, boost);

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

      if (letter.glow) {
        const warmth = Math.round(Math.min(1, warmed / 200 + roared / ROAR_AMP) * 20) / 20;
        if (warmth !== letter.warmth) {
          letter.warmth = warmth;
          letter.element.style.setProperty("--wt-h", String(warmth));
        }
      }
    }

    if (busy) {
      schedule();
    } else {
      last = 0;
    }
  }

  // Pointer heat (mouse and pen only; a finger scrolls).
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

  document.documentElement.addEventListener("pointerleave", () => {
    pointer.inside = false;
    schedule();
  });

  window.addEventListener("blur", () => {
    pointer.inside = false;
    schedule();
  });

  window.addEventListener(
    "scroll",
    () => {
      if (pointer.inside) schedule();
    },
    { passive: true }
  );

  // Lift: hover (mouse or pen) or keyboard focus anywhere in the element.
  lifts.forEach((lift) => {
    const set = (hot) => {
      if (lift.hot === hot) return;
      lift.hot = hot;
      schedule();
    };
    lift.element.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch") set(true);
    });
    lift.element.addEventListener("pointerleave", () => {
      set(lift.element.matches(":focus-within"));
    });
    lift.element.addEventListener("focusin", () => set(true));
    lift.element.addEventListener("focusout", (event) => {
      if (!lift.element.contains(event.relatedTarget)) set(lift.element.matches(":hover"));
    });
  });

  roars.forEach((roarer) => {
    roarer.element.addEventListener("click", () => roar(roarer));
  });

  const onReduceChange = () => {
    reduced = reduceQuery.matches;
    if (reduced) lightAll();
    schedule();
  };
  if (reduceQuery.addEventListener) {
    reduceQuery.addEventListener("change", onReduceChange);
  } else if (reduceQuery.addListener) {
    reduceQuery.addListener(onReduceChange);
  }

  function start() {
    if (started) return;
    lockWidths();
    measure();
    started = true;

    if ("IntersectionObserver" in window) {
      const visibility = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const scope = scopes.get(entry.target);
            if (scope) scope.visible = entry.isIntersecting;
          });
          schedule();
        },
        { rootMargin: "20% 0px 20% 0px" }
      );
      // Ignite once a scope is well into view: most of it, or a fair share
      // of the screen. A ratio alone never fires for a scope taller than the
      // screen, and a margin alone never fires for a short one that only
      // ever sits low on a tall screen, such as the footer.
      const entrance = new IntersectionObserver(
        (entries) => {
          const now = window.performance.now();
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const enough =
              entry.intersectionRatio >= 0.6 ||
              entry.intersectionRect.height >= window.innerHeight * 0.25;
            if (!enough) return;
            const scope = scopes.get(entry.target);
            if (scope) ignite(scope, now);
            entrance.unobserve(entry.target);
          });
          schedule();
        },
        { threshold: Array.from({ length: 21 }, (_, step) => step / 20) }
      );
      scopes.forEach((scope) => {
        visibility.observe(scope.element);
        entrance.observe(scope.element);
      });
    } else {
      scopes.forEach((scope) => {
        scope.visible = true;
      });
      lightAll();
    }

    let measureTimer = 0;
    let lastWidth = window.innerWidth;
    const remeasure = () => {
      window.clearTimeout(measureTimer);
      measureTimer = window.setTimeout(() => {
        // Whether a word fits on one line depends on the width.
        if (window.innerWidth !== lastWidth) {
          lastWidth = window.innerWidth;
          lockWidths();
        }
        measure();
        schedule();
      }, 120);
    };
    if ("ResizeObserver" in window) {
      new ResizeObserver(remeasure).observe(document.body);
    }
    window.addEventListener("resize", remeasure);
    window.addEventListener("load", remeasure);

    // On a slow connection the page starts on the fallback face; lock the
    // boxes again once Nunito arrives.
    if (!fontLoaded) {
      fontLoad.then(() => {
        lockWidths();
        measure();
      });
    }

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
    window.setTimeout(resolve, FONT_WAIT);
  });
  Promise.race([fontLoad, timeout]).then(start);
})();
