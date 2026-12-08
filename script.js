const menuButton = document.querySelector("[data-menu-button]");
const navLinks = document.querySelector("[data-nav-links]");
const navItems = document.querySelectorAll(".nav-links a");
const sectionNavItems = document.querySelectorAll('.nav-links a[href^="#"]');

function closeMenu() {
  if (!menuButton || !navLinks) return;
  menuButton.setAttribute("aria-expanded", "false");
  navLinks.classList.remove("is-open");
  document.body.classList.remove("nav-open");
}

if (menuButton && navLinks) {
  menuButton.addEventListener("click", () => {
    const isOpen = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!isOpen));
    navLinks.classList.toggle("is-open", !isOpen);
    document.body.classList.toggle("nav-open", !isOpen);
  });

  navItems.forEach((item) => {
    item.addEventListener("click", closeMenu);
  });
}

const revealItems = document.querySelectorAll(".reveal");

if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.14 }
  );

  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}

const sections = document.querySelectorAll("main section[id]");

if ("IntersectionObserver" in window) {
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const activeLink = document.querySelector(`.nav-links a[href="#${entry.target.id}"]`);
        if (activeLink) {
          sectionNavItems.forEach((link) => link.classList.remove("is-active"));
          activeLink.classList.add("is-active");
        }
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );

  sections.forEach((section) => sectionObserver.observe(section));
}

const canvas = document.querySelector("[data-home-mesh]");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (canvas) {
  const context = canvas.getContext("2d");
  const cleanMeshStart = document.querySelector("#about");
  const contactSection = document.querySelector("#contact");
  const supportsFinePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const meshColumns = 18;
  const meshRows = 9;
  let width = 0;
  let height = 0;
  let frame = 0;
  let animationId = null;
  let scrollUpdateId = null;
  let scrollPosition = window.scrollY;
  let meshRegionActive = true;
  let signalLayerOpacity = 1;
  let mesh = [];
  const pointer = {
    active: false,
    x: 0,
    y: 0,
    velocityX: 0,
    velocityY: 0,
  };

  function buildMesh() {
    const top = height * 0.08;
    const bottom = height * 1.02;
    const center = width * 0.5;

    mesh = Array.from({ length: meshRows + 1 }, (_, rowIndex) => {
      const depth = rowIndex / meshRows;
      const easedDepth = depth ** 1.18;
      const spread = 0.62 + depth * 0.5;
      const baseY = top + easedDepth * (bottom - top);

      return Array.from({ length: meshColumns + 1 }, (_, columnIndex) => {
        const columnPosition = columnIndex / meshColumns - 0.5;
        const baseX = center + columnPosition * width * spread;

        return {
          baseX,
          baseY,
          x: baseX,
          y: baseY,
          velocityX: 0,
          velocityY: 0,
        };
      });
    });
  }

  function resizeCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const bounds = canvas.getBoundingClientRect();
    width = Math.floor(bounds.width);
    height = Math.floor(bounds.height);
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    buildMesh();
  }

  function updateMesh() {
    const influenceRadius = Math.min(240, Math.max(130, width * 0.18));
    const repulsionRadius = Math.min(190, Math.max(105, width * 0.14));

    mesh.forEach((row) => {
      row.forEach((point) => {
        point.velocityX += (point.baseX - point.x) * 0.045;
        point.velocityY += (point.baseY - point.y) * 0.045;

        if (pointer.active) {
          const deltaX = pointer.x - point.x;
          const deltaY = pointer.y - point.y;
          const distance = Math.hypot(deltaX, deltaY);

          if (distance < influenceRadius) {
            const influence = (1 - distance / influenceRadius) ** 2;
            point.velocityX += pointer.velocityX * influence * 0.12;
            point.velocityY += pointer.velocityY * influence * 0.12;
          }

          if (distance < repulsionRadius) {
            const safeDistance = Math.max(distance, 0.001);
            const repulsion = (1 - distance / repulsionRadius) ** 2;
            const repulsionStrength = repulsion * 1.65;
            point.velocityX -= (deltaX / safeDistance) * repulsionStrength;
            point.velocityY -= (deltaY / safeDistance) * repulsionStrength;
          }
        }

        point.velocityX *= 0.86;
        point.velocityY *= 0.86;
        point.x += point.velocityX;
        point.y += point.velocityY;
      });
    });

    pointer.velocityX *= 0.8;
    pointer.velocityY *= 0.8;
  }

  function drawMesh() {
    context.lineWidth = 1;
    context.strokeStyle = "rgba(24, 89, 168, 0.14)";

    mesh.forEach((row, rowIndex) => {
      context.beginPath();
      row.forEach((point, columnIndex) => {
        const idleOffset =
          Math.sin(
            frame * 0.012 +
              scrollPosition * 0.0015 +
              rowIndex * 0.48 +
              columnIndex * 0.16
          ) * 0.7;
        const y = point.y + idleOffset;

        if (columnIndex === 0) {
          context.moveTo(point.x, y);
        } else {
          context.lineTo(point.x, y);
        }
      });
      context.stroke();
    });

    for (let columnIndex = 0; columnIndex <= meshColumns; columnIndex += 1) {
      context.beginPath();
      mesh.forEach((row, rowIndex) => {
        const point = row[columnIndex];
        const idleOffset =
          Math.sin(
            frame * 0.012 +
              scrollPosition * 0.0015 +
              rowIndex * 0.48 +
              columnIndex * 0.16
          ) * 0.7;

        if (rowIndex === 0) {
          context.moveTo(point.x, point.y + idleOffset);
        } else {
          context.lineTo(point.x, point.y + idleOffset);
        }
      });
      context.stroke();
    }
  }

  function drawSignalLayer() {
    const horizon = height * 0.64;
    const cellWidth = width / meshColumns;

    for (let column = 0; column < meshColumns; column += 1) {
      const phase = (frame * 0.018 + column * 0.7) % 6;
      const barHeight = 18 + ((column * 23 + frame) % 90);
      const x = column * cellWidth + cellWidth * 0.18;
      const y = horizon - barHeight - Math.sin(phase) * 10;
      const w = Math.max(12, cellWidth * 0.34);

      context.fillStyle =
        column % 5 === 0
          ? "rgba(201, 54, 43, 0.3)"
          : column % 3 === 0
            ? "rgba(226, 174, 37, 0.38)"
            : "rgba(24, 89, 168, 0.24)";
      context.fillRect(x, y, w, barHeight);
    }

    context.fillStyle = "rgba(226, 174, 37, 0.42)";
    context.fillRect(
      width * 0.72,
      height * 0.18,
      Math.min(130, width * 0.12),
      Math.min(130, width * 0.12)
    );

    context.fillStyle = "rgba(201, 54, 43, 0.32)";
    context.beginPath();
    context.arc(width * 0.18, height * 0.34, Math.min(72, width * 0.07), 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "rgba(24, 89, 168, 0.28)";
    context.beginPath();
    context.moveTo(width * 0.82, height * 0.54);
    context.lineTo(width * 0.92, height * 0.54);
    context.lineTo(width * 0.87, height * 0.38);
    context.closePath();
    context.fill();

    context.strokeStyle = "rgba(23, 23, 19, 0.24)";
    context.lineWidth = 2;
    context.beginPath();
    for (let x = 0; x <= width; x += 16) {
      const y =
        horizon -
        44 -
        Math.sin(x * 0.014 + frame * 0.025 + scrollPosition * 0.001) * 18 -
        Math.cos(x * 0.006 + frame * 0.01) * 12;
      if (x === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }
    context.stroke();
  }

  function drawFrame() {
    context.clearRect(0, 0, width, height);
    context.fillStyle = "rgba(250, 249, 245, 0.26)";
    context.fillRect(0, 0, width, height);

    updateMesh();
    drawMesh();

    if (signalLayerOpacity > 0.001) {
      context.save();
      context.globalAlpha = signalLayerOpacity;
      drawSignalLayer();
      context.restore();
    }

    frame += 1;
  }

  function releasePointer() {
    pointer.active = false;
    pointer.velocityX = 0;
    pointer.velocityY = 0;
  }

  function stopAnimation() {
    if (animationId === null) return;
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  function animateMesh() {
    animationId = null;
    if (reduceMotion || !meshRegionActive || document.hidden) return;
    drawFrame();
    animationId = requestAnimationFrame(animateMesh);
  }

  function startAnimation() {
    if (reduceMotion || !meshRegionActive || document.hidden || animationId !== null) {
      return;
    }
    animationId = requestAnimationFrame(animateMesh);
  }

  function updateMeshRegion() {
    const bounds = canvas.getBoundingClientRect();
    const cleanMeshTop =
      cleanMeshStart?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY;
    const contactTop =
      contactSection?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY;
    const shouldBeActive = contactTop > bounds.top + 2;
    const signalFadeDistance = Math.min(240, Math.max(140, height * 0.26));
    const signalFadeStart = bounds.bottom - signalFadeDistance;

    signalLayerOpacity = Math.max(
      0,
      Math.min(1, (cleanMeshTop - signalFadeStart) / signalFadeDistance)
    );

    meshRegionActive = shouldBeActive;
    canvas.classList.toggle("is-suspended", !shouldBeActive);

    if (shouldBeActive) {
      startAnimation();
    } else {
      releasePointer();
      stopAnimation();
    }
  }

  function acceptsPointer(event) {
    if (!meshRegionActive) return false;

    const bounds = canvas.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    ) {
      return false;
    }

    const target = event.target instanceof Element ? event.target : null;
    return !target?.closest(".site-header, .contact-section, .site-footer");
  }

  resizeCanvas();
  updateMeshRegion();
  drawFrame();
  startAnimation();

  if (supportsFinePointer && !reduceMotion) {
    window.addEventListener(
      "pointermove",
      (event) => {
        if (!acceptsPointer(event)) {
          releasePointer();
          return;
        }

        const bounds = canvas.getBoundingClientRect();
        const nextX = event.clientX - bounds.left;
        const nextY = event.clientY - bounds.top;

        if (!pointer.active) {
          pointer.active = true;
          pointer.x = nextX;
          pointer.y = nextY;
          pointer.velocityX = 0;
          pointer.velocityY = 0;
          return;
        }

        pointer.velocityX = Math.max(-28, Math.min(28, nextX - pointer.x));
        pointer.velocityY = Math.max(-28, Math.min(28, nextY - pointer.y));
        pointer.x = nextX;
        pointer.y = nextY;
      },
      { passive: true }
    );

    window.addEventListener("pointercancel", releasePointer);
    window.addEventListener("blur", releasePointer);
    document.addEventListener("pointerout", (event) => {
      if (!event.relatedTarget) releasePointer();
    });
  }

  window.addEventListener(
    "scroll",
    () => {
      if (scrollUpdateId !== null) return;
      scrollUpdateId = requestAnimationFrame(() => {
        scrollUpdateId = null;
        scrollPosition = window.scrollY;
        updateMeshRegion();
        if (reduceMotion) drawFrame();
      });
    },
    { passive: true }
  );

  window.addEventListener("resize", () => {
    resizeCanvas();
    scrollPosition = window.scrollY;
    updateMeshRegion();
    if (reduceMotion) drawFrame();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      releasePointer();
      stopAnimation();
    } else {
      updateMeshRegion();
      startAnimation();
    }
  });
}

const directionAccordion = document.querySelector("[data-direction-accordion]");

if (directionAccordion) {
  const directionPanels = Array.from(
    directionAccordion.querySelectorAll("[data-direction-panel]")
  );
  const supportsDirectionHover = window.matchMedia(
    "(hover: hover) and (pointer: fine)"
  ).matches;
  let hoveredDirection = null;
  let focusedDirection = null;

  function setActiveDirection(activePanel = null) {
    directionPanels.forEach((panel) => {
      const trigger = panel.querySelector("[data-direction-trigger]");
      const details = panel.querySelector("[data-direction-details]");
      const isActive = panel === activePanel;

      panel.classList.toggle("is-active", isActive);
      trigger?.setAttribute("aria-expanded", String(isActive));
      details?.setAttribute("aria-hidden", String(!isActive));
      details?.toggleAttribute("inert", !isActive);
    });
  }

  function syncActiveDirection() {
    setActiveDirection(hoveredDirection ?? focusedDirection);
  }

  setActiveDirection();

  directionPanels.forEach((panel) => {
    const trigger = panel.querySelector("[data-direction-trigger]");

    panel.addEventListener("pointerenter", () => {
      hoveredDirection = panel;
      syncActiveDirection();
    });
    panel.addEventListener("pointerleave", () => {
      if (hoveredDirection === panel) hoveredDirection = null;
      syncActiveDirection();
    });

    trigger?.addEventListener("focus", () => {
      if (trigger.matches(":focus-visible") || !supportsDirectionHover) {
        focusedDirection = panel;
        syncActiveDirection();
      }
    });
    trigger?.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      focusedDirection = null;
      hoveredDirection = null;
      syncActiveDirection();
      trigger.blur();
    });
  });

  directionAccordion.addEventListener("focusout", () => {
    window.setTimeout(() => {
      if (!directionAccordion.contains(document.activeElement)) {
        focusedDirection = null;
        syncActiveDirection();
      }
    }, 0);
  });
}

function copyTextFallback(text) {
  const input = document.createElement("textarea");
  input.value = text;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.append(input);
  input.select();
  const copied = document.execCommand("copy");
  input.remove();

  if (!copied) throw new Error("Copy command was unavailable");
}

function getEmailAddress(element) {
  const user = element.dataset.emailUser;
  const domain = element.dataset.emailDomain;
  return user && domain ? `${user}@${domain}` : "";
}

async function copyEmail(button) {
  const email = getEmailAddress(button);
  const label = button.querySelector("[data-copy-label]");
  const status = button.closest(".contact-panel__lead")?.querySelector(".contact-copy-status");

  if (!email || !label) return;

  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(email);
    } else {
      copyTextFallback(email);
    }

    label.textContent = "Email copied";
    button.classList.add("is-copied");
    if (status) status.textContent = "Email address copied to your clipboard.";
  } catch (error) {
    label.textContent = "Copy unavailable";
    if (status) status.textContent = 'Copy did not work. Use “Email me” to open your mail app.';
  }

  window.setTimeout(() => {
    label.textContent = "Copy email";
    button.classList.remove("is-copied");
    if (status) status.textContent = "";
  }, 2800);
}

document.querySelectorAll("[data-email-action]").forEach((link) => {
  const email = getEmailAddress(link);
  if (email) link.href = `mailto:${email}`;
});

document.querySelectorAll("[data-copy-email]").forEach((button) => {
  button.classList.add("is-ready");
  button.addEventListener("click", () => copyEmail(button));
});

// Footer: the band's isometric grid. It rests flat, rises into a hill under a
// mouse or pen, and ripples outward when the lions roar (weight-type.js sends
// "wt:roar"). Raised points pick up the site's accent colours and raised
// facets catch the light. Frames run only while the grid is moving.
const footerGrid = document.querySelector("[data-footer-grid]");
const footerGridContext = footerGrid ? footerGrid.getContext("2d") : null;

const footerGridHost = footerGrid ? footerGrid.closest(".site-footer") : null;

if (footerGridHost && footerGridContext) {
  const footer = footerGridHost;
  const context = footerGridContext;
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const CELL = 64; // diamond width; its sides run at 30 degrees
  const ROW = (CELL * Math.tan(Math.PI / 6)) / 2; // vertical step between node rows
  const HILL = 24; // px the peak rises under the pointer
  const SPREAD = 2 * 85 * 85; // 2σ² of the hill
  const RIPPLE = 15; // px the roar's wave front lifts the grid
  const RIPPLE_WIDTH = 30;
  const RIPPLE_LIFE = 1600;
  const LINE_ALPHA = [0.24, 0.34, 0.48, 0.62];
  const ACCENTS = ["#b3311f", "#1859a8", "#173640"];
  const hill = { x: 0, y: 0, tx: 0, ty: 0, strength: 0, target: 0 };
  const pointer = { clientX: 0, clientY: 0 };
  const ripples = [];
  let rows = [];
  let width = 0;
  let height = 0;
  let ratio = 1;
  let raf = 0;
  let last = 0;

  const densityNow = () => Math.min(window.devicePixelRatio || 1, 2);

  function build() {
    ratio = densityNow();
    const bounds = footerGrid.getBoundingClientRect();
    width = Math.max(1, Math.round(bounds.width));
    height = Math.max(1, Math.round(bounds.height));
    footerGrid.width = Math.round(width * ratio);
    footerGrid.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    // Spare rows below the band, so a raised edge never uncovers a gap.
    const rowCount = Math.ceil(height / ROW) + 6;
    const columnCount = Math.ceil(width / CELL) + 3;
    rows = Array.from({ length: rowCount }, (_, j) => {
      const offset = j % 2 ? CELL / 2 : 0;
      return Array.from({ length: columnCount }, (_, i) => ({
        x: (i - 1) * CELL + offset,
        y: (j - 2) * ROW,
        z: 0,
        tone: (i + j) % 3,
      }));
    });
  }

  // The two nodes a node links to in the row below.
  function below(j, i) {
    const left = j % 2 ? i : i - 1;
    return [rows[j + 1][left], rows[j + 1][left + 1]];
  }

  function draw() {
    context.clearRect(0, 0, width, height);

    // Facets: each raised diamond is lit from the upper left.
    for (let j = 0; j < rows.length - 2; j += 1) {
      for (let i = 0; i < rows[j].length; i += 1) {
        const top = rows[j][i];
        const [left, right] = below(j, i);
        const bottom = rows[j + 2][i];
        if (!left || !right || !bottom) continue;
        if (Math.max(top.z, left.z, right.z, bottom.z) < 0.8) continue;
        const tilt = (right.z - left.z) * 0.9 + (top.z - bottom.z) * 0.5;
        const alpha = Math.min(0.22, Math.abs(tilt) * 0.022);
        if (alpha < 0.01) continue;
        context.fillStyle = tilt > 0 ? `rgba(255, 249, 232, ${alpha})` : `rgba(126, 61, 43, ${alpha})`;
        context.beginPath();
        context.moveTo(top.x, top.y - top.z);
        context.lineTo(right.x, right.y - right.z);
        context.lineTo(bottom.x, bottom.y - bottom.z);
        context.lineTo(left.x, left.y - left.z);
        context.closePath();
        context.fill();
      }
    }

    // Lines, grouped by height so raised ones draw darker.
    const paths = LINE_ALPHA.map(() => new Path2D());
    for (let j = 0; j < rows.length - 1; j += 1) {
      for (let i = 0; i < rows[j].length; i += 1) {
        const from = rows[j][i];
        below(j, i).forEach((to) => {
          if (!to) return;
          const z = (from.z + to.z) / 2;
          const band = z < 1 ? 0 : z < 6 ? 1 : z < 13 ? 2 : 3;
          paths[band].moveTo(from.x, from.y - from.z);
          paths[band].lineTo(to.x, to.y - to.z);
        });
      }
    }
    context.lineWidth = 1.1;
    paths.forEach((path, band) => {
      context.strokeStyle = `rgba(126, 61, 43, ${LINE_ALPHA[band]})`;
      context.stroke(path);
    });

    // Raised points: red circles, blue squares, slate circles.
    rows.forEach((row) => {
      row.forEach((node) => {
        if (node.z < 5) return;
        const size = Math.min(4.5, 1 + node.z * 0.16);
        context.globalAlpha = Math.min(1, (node.z - 5) / 9);
        context.fillStyle = ACCENTS[node.tone];
        const y = node.y - node.z;
        if (node.tone === 1) {
          context.fillRect(node.x - size, y - size, size * 2, size * 2);
        } else {
          context.beginPath();
          context.arc(node.x, y, size, 0, Math.PI * 2);
          context.fill();
        }
      });
    });
    context.globalAlpha = 1;
  }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    // Catch a density change the media query missed before drawing at it.
    if (densityNow() !== ratio) build();

    hill.strength += (hill.target - hill.strength) * (1 - Math.exp(-dt / (hill.target ? 160 : 420)));
    if (Math.abs(hill.target - hill.strength) < 0.005) hill.strength = hill.target;
    const follow = 1 - Math.exp(-dt / 90);
    hill.x += (hill.tx - hill.x) * follow;
    hill.y += (hill.ty - hill.y) * follow;
    const hillMoving =
      hill.strength !== hill.target ||
      (hill.strength > 0 && Math.hypot(hill.tx - hill.x, hill.ty - hill.y) > 0.3);

    for (let k = ripples.length - 1; k >= 0; k -= 1) {
      if (now - ripples[k].start > RIPPLE_LIFE) ripples.splice(k, 1);
    }
    const waves = ripples.map((ripple) => {
      const age = Math.max(0, now - ripple.start);
      return { x: ripple.x, y: ripple.y, radius: age * ripple.speed, lift: RIPPLE * Math.exp(-age / 650) };
    });

    rows.forEach((row) => {
      row.forEach((node) => {
        let z = 0;
        if (hill.strength > 0) {
          const dx = node.x - hill.x;
          const dy = node.y - hill.y;
          z += HILL * hill.strength * Math.exp(-(dx * dx + dy * dy) / SPREAD);
        }
        waves.forEach((wave) => {
          const off = Math.hypot(node.x - wave.x, node.y - wave.y) - wave.radius;
          if (Math.abs(off) < RIPPLE_WIDTH * 3) {
            z += wave.lift * Math.exp(-(off * off) / (RIPPLE_WIDTH * RIPPLE_WIDTH));
          }
        });
        node.z = z;
      });
    });

    draw();
    if (hillMoving || ripples.length) {
      schedule();
    } else {
      last = 0;
    }
  }

  function schedule() {
    if (!raf) raf = window.requestAnimationFrame(frame);
  }

  function settle() {
    hill.target = 0;
    schedule();
  }

  // The hill sits under the pointer in the canvas's own coordinates.
  function aim() {
    const bounds = footerGrid.getBoundingClientRect();
    hill.tx = pointer.clientX - bounds.left;
    hill.ty = pointer.clientY - bounds.top;
  }

  footer.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch" || motionQuery.matches) return;
      pointer.clientX = event.clientX;
      pointer.clientY = event.clientY;
      aim();
      if (hill.strength === 0) {
        hill.x = hill.tx;
        hill.y = hill.ty;
      }
      hill.target = 1;
      schedule();
    },
    { passive: true }
  );
  footer.addEventListener("pointerleave", settle);
  window.addEventListener("blur", settle);

  // Scrolling slides the footer under a resting pointer; keep the hill on it.
  window.addEventListener(
    "scroll",
    () => {
      if (hill.target !== 1) return;
      aim();
      schedule();
    },
    { passive: true }
  );

  footer.addEventListener("wt:roar", (event) => {
    if (motionQuery.matches) return;
    const bounds = footerGrid.getBoundingClientRect();
    ripples.push({
      x: event.detail.x - bounds.left,
      y: event.detail.y - bounds.top,
      speed: event.detail.speed,
      start: window.performance.now(),
    });
    schedule();
  });

  const onMotionChange = () => {
    if (!motionQuery.matches) return;
    hill.target = 0;
    hill.strength = 0;
    ripples.length = 0;
    rows.forEach((row) => row.forEach((node) => (node.z = 0)));
    draw();
  };
  if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);

  const rebuild = () => {
    build();
    draw();
  };
  rebuild();
  footer.classList.add("has-grid");
  if ("ResizeObserver" in window) {
    new ResizeObserver(rebuild).observe(footer);
  } else {
    window.addEventListener("resize", rebuild);
  }

  // A move to a screen of another pixel density changes no size, so redraw
  // at the new density when it happens.
  const watchDensity = () => {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    const onChange = () => {
      if (query.removeEventListener) query.removeEventListener("change", onChange);
      rebuild();
      watchDensity();
    };
    if (query.addEventListener) query.addEventListener("change", onChange);
  };
  watchDensity();
}
