(() => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const wideLayout = window.matchMedia("(min-width: 981px)");

  /* ---------- Navigation ---------- */
  const menuButton = document.querySelector("[data-menu-button]");
  const navLinks = document.querySelector("[data-nav-links]");

  function setMenu(open) {
    if (!menuButton) return;
    menuButton.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("nav-open", open);
  }

  menuButton?.addEventListener("click", () => {
    setMenu(menuButton.getAttribute("aria-expanded") !== "true");
  });

  navLinks?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMenu(false)));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("nav-open")) {
      setMenu(false);
      menuButton?.focus();
    }
  });

  window.matchMedia("(min-width: 861px)").addEventListener("change", (event) => {
    if (event.matches) setMenu(false);
  });

  const sectionLinks = new Map();
  navLinks?.querySelectorAll('a[href^="#"]').forEach((link) => {
    sectionLinks.set(link.getAttribute("href").slice(1), link);
  });

  if ("IntersectionObserver" in window && sectionLinks.size) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          sectionLinks.forEach((link, id) => {
            const active = id === entry.target.id;
            link.classList.toggle("is-active", active);
            if (active) link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
          });
        });
      },
      { rootMargin: "-40% 0px -55% 0px" }
    );
    document.querySelectorAll("main section[id]").forEach((section) => sectionObserver.observe(section));
  }

  /* ---------- Theme ---------- */
  const themeToggle = document.querySelector("[data-theme-toggle]");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

  function currentTheme() {
    return root.dataset.theme || (prefersDark.matches ? "dark" : "light");
  }

  function syncThemeLabel() {
    if (!themeToggle) return;
    const next = currentTheme() === "dark" ? "light" : "dark";
    themeToggle.setAttribute("aria-label", `Switch to ${next} theme`);
    themeToggle.title = `Switch to ${next} theme`;
  }

  themeToggle?.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("bo-theme", next);
    } catch (error) {
      /* storage unavailable */
    }
    syncThemeLabel();
    document.dispatchEvent(new CustomEvent("themechange"));
  });

  prefersDark.addEventListener("change", () => {
    syncThemeLabel();
    document.dispatchEvent(new CustomEvent("themechange"));
  });
  syncThemeLabel();

  /* ---------- Reveal ---------- */
  const revealItems = document.querySelectorAll(".reveal");
  if (!reduceMotion && "IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    revealItems.forEach((item) => revealObserver.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add("is-visible"));
  }

  /* ---------- Hero composition ---------- */
  const composition = document.querySelector("[data-composition]");
  const recompose = document.querySelector("[data-recompose]");

  if (composition) {
    const tiles = Array.from(composition.querySelectorAll(".tile"));
    const shapes = ["circle", "quarter", "square", "triangle", "half", "ring", "bars", "blank"];
    const colors = ["red", "yellow", "blue", "ink"];
    const rotation = new WeakMap();
    let tickId = null;
    let heroVisible = true;

    tiles.forEach((tile) => {
      const match = tile.className.match(/r-(\d+)/);
      rotation.set(tile, match ? Number(match[1]) : 0);
    });

    function rotateTile(tile, step = 90) {
      const next = rotation.get(tile) + step;
      rotation.set(tile, next);
      tile.style.setProperty("--r", `${next}deg`);
    }

    function pick(list) {
      return list[Math.floor(Math.random() * list.length)];
    }

    function recomposeTiles() {
      tiles.forEach((tile, index) => {
        const apply = () => {
          const shape = Math.random() < 0.12 ? "blank" : pick(shapes.slice(0, -1));
          tile.className = `tile tile--${shape} c-${pick(colors)}${Math.random() < 0.15 ? " is-small" : ""}`;
          rotation.set(tile, Math.floor(Math.random() * 4) * 90);
          tile.style.setProperty("--r", `${rotation.get(tile)}deg`);
        };
        if (reduceMotion) apply();
        else window.setTimeout(apply, index * 35);
      });
    }

    tiles.forEach((tile) => {
      tile.addEventListener("pointerenter", () => {
        if (finePointer.matches) rotateTile(tile);
      });
      tile.addEventListener("click", () => rotateTile(tile));
    });

    recompose?.addEventListener("click", recomposeTiles);

    function tick() {
      rotateTile(pick(tiles), Math.random() < 0.5 ? 90 : -90);
    }

    function startTicker() {
      if (reduceMotion || tickId || !heroVisible || document.hidden) return;
      tickId = window.setInterval(tick, 2400);
    }

    function stopTicker() {
      window.clearInterval(tickId);
      tickId = null;
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        heroVisible = entry.isIntersecting;
        if (heroVisible) startTicker();
        else stopTicker();
      }).observe(composition);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopTicker();
      else startTicker();
    });

    startTicker();
  }

  /* ---------- Direction layers ---------- */
  const direction = document.querySelector("[data-direction]");

  if (direction) {
    const layers = Array.from(direction.querySelectorAll("[data-layer]"));
    const triggers = layers.map((layer) => layer.querySelector("[data-layer-trigger]"));
    let activeLayer = layers[0];

    function setActive(layer) {
      activeLayer = layer;
      layers.forEach((item, index) => {
        const active = item === layer;
        item.classList.toggle("is-active", active);
        triggers[index]?.setAttribute("aria-expanded", String(active));
      });
    }

    layers.forEach((layer, index) => {
      const trigger = triggers[index];
      layer.addEventListener("pointerenter", () => {
        if (finePointer.matches && wideLayout.matches) setActive(layer);
      });
      trigger?.addEventListener("click", () => {
        if (!wideLayout.matches && activeLayer === layer) setActive(null);
        else setActive(layer);
      });
      trigger?.addEventListener("focus", () => {
        if (wideLayout.matches) setActive(layer);
      });
      trigger?.addEventListener("keydown", (event) => {
        const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          triggers[event.key === "Home" ? 0 : triggers.length - 1]?.focus();
          return;
        }
        if (!(event.key in keys)) return;
        event.preventDefault();
        const next = (index + keys[event.key] + triggers.length) % triggers.length;
        triggers[next]?.focus();
        if (!wideLayout.matches) setActive(layers[next]);
      });
    });

    setActive(layers[0]);
  }

  /* ---------- Projects + GitHub snapshot ---------- */
  const panel = document.querySelector("[data-panel]");
  const projects = Array.from(document.querySelectorAll("[data-project]"));

  if (panel && projects.length) {
    const $ = (selector) => panel.querySelector(selector);
    const ui = {
      repo: $("[data-panel-repo]"),
      title: $("[data-panel-title]"),
      summary: $("[data-panel-summary]"),
      novelty: $("[data-panel-novelty]"),
      foundationRow: $("[data-panel-foundation-row]"),
      foundation: $("[data-panel-foundation]"),
      live: $("[data-panel-live]"),
      activity: $("[data-panel-activity]"),
      language: $("[data-panel-language]"),
      stars: $("[data-panel-stars]"),
      commits: $("[data-panel-commits]"),
      commit: $("[data-panel-commit]"),
      commitState: $("[data-panel-commit-state]"),
      commitDate: $("[data-panel-commit-date]"),
      fetched: $("[data-panel-fetched]"),
      refresh: $("[data-panel-refresh]"),
      action: $("[data-panel-action]"),
      actionLabel: $("[data-panel-action-label]"),
    };
    const selects = projects.map((project) => project.querySelector("[data-project-select]"));
    const cache = new Map();
    const cacheTtl = 10 * 60 * 1000;
    const timeoutMs = 8000;
    const compact = new Intl.NumberFormat("en", { notation: "compact" });
    const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
    let activeProject = null;
    let requestId = 0;

    ui.refresh.hidden = false;

    function relativeDate(value) {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "";
      const days = Math.round((date.getTime() - Date.now()) / 86400000);
      if (Math.abs(days) < 1) return "today";
      if (Math.abs(days) < 31) return relative.format(days, "day");
      if (Math.abs(days) < 365) return relative.format(Math.round(days / 30), "month");
      return relative.format(Math.round(days / 365), "year");
    }

    function formatDate(value) {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
    }

    function readStored(repo) {
      try {
        const stored = JSON.parse(sessionStorage.getItem(`bo-gh:${repo}`) || "null");
        if (stored && Date.now() - stored.fetchedAt < cacheTtl) return stored;
      } catch (error) {
        /* ignore */
      }
      return null;
    }

    function store(repo, snapshot) {
      cache.set(repo, snapshot);
      try {
        sessionStorage.setItem(`bo-gh:${repo}`, JSON.stringify(snapshot));
      } catch (error) {
        /* ignore */
      }
    }

    async function githubFetch(url) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, {
          headers: { Accept: "application/vnd.github+json" },
          signal: controller.signal,
        });
        if (response.status === 409) return { response, data: [] };
        if (!response.ok) throw new Error(`GitHub responded ${response.status}`);
        return { response, data: await response.json() };
      } finally {
        window.clearTimeout(timer);
      }
    }

    async function fetchSnapshot(repo) {
      const base = `https://api.github.com/repos/${repo.split("/").map(encodeURIComponent).join("/")}`;
      const [details, history] = await Promise.allSettled([
        githubFetch(base),
        githubFetch(`${base}/commits?per_page=1`),
      ]);

      if (details.status === "rejected" && history.status === "rejected") {
        throw details.reason;
      }

      const snapshot = { fetchedAt: Date.now(), partial: details.status === "rejected" || history.status === "rejected" };

      if (details.status === "fulfilled") {
        const data = details.value.data || {};
        snapshot.fullName = data.full_name || repo;
        snapshot.language = data.language || "—";
        snapshot.stars = Number.isFinite(data.stargazers_count) ? data.stargazers_count : null;
        snapshot.pushedAt = data.pushed_at || null;
      }

      if (history.status === "fulfilled") {
        const { response, data } = history.value;
        const list = Array.isArray(data) ? data : [];
        const last = (response.headers.get("link") || "").match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/i);
        snapshot.commits = last ? Number.parseInt(last[1], 10) : list.length;
        const head = list[0];
        if (head && /^[a-f0-9]{40}$/i.test(head.sha)) {
          snapshot.latestCommit = {
            title: (head.commit?.message || "View latest commit").split(/\r?\n/)[0],
            url: `https://github.com/${repo}/commit/${head.sha}`,
            date: head.commit?.committer?.date || head.commit?.author?.date || null,
          };
        }
      }

      return snapshot;
    }

    function setLive(state, text) {
      ui.live.className = `live is-${state}`;
      ui.live.lastChild.textContent = text;
    }

    function renderLoading(repo) {
      setLive("loading", "Fetching");
      ui.repo.textContent = repo;
      ui.repo.title = repo;
      [ui.activity, ui.language, ui.stars, ui.commits].forEach((node) => (node.textContent = "…"));
      ui.commit.hidden = true;
      ui.commitDate.hidden = true;
      ui.commitState.hidden = false;
      ui.commitState.textContent = "Loading latest commit…";
      ui.fetched.textContent = "Fetching GitHub data…";
      ui.refresh.disabled = true;
    }

    function renderSnapshot(repo, snapshot) {
      setLive(snapshot.partial ? "error" : "ok", snapshot.partial ? "Partial" : "Live data");
      ui.repo.textContent = snapshot.fullName || repo;
      ui.repo.title = snapshot.fullName || repo;

      const activity = snapshot.latestCommit?.date || snapshot.pushedAt;
      if (activity) {
        ui.activity.innerHTML = "";
        ui.activity.append(formatDate(activity));
        const small = document.createElement("small");
        small.textContent = relativeDate(activity);
        ui.activity.append(small);
      } else {
        ui.activity.textContent = "—";
      }
      ui.language.textContent = snapshot.language || "—";
      ui.language.title = snapshot.language || "";
      ui.stars.textContent = snapshot.stars == null ? "—" : compact.format(snapshot.stars);
      ui.commits.textContent = snapshot.commits == null ? "—" : compact.format(snapshot.commits);

      if (snapshot.latestCommit) {
        ui.commit.hidden = false;
        ui.commit.href = snapshot.latestCommit.url;
        ui.commit.textContent = snapshot.latestCommit.title;
        ui.commit.title = snapshot.latestCommit.title;
        ui.commitState.hidden = true;
        const date = formatDate(snapshot.latestCommit.date);
        ui.commitDate.hidden = !date;
        ui.commitDate.textContent = date;
        if (date) ui.commitDate.dateTime = snapshot.latestCommit.date;
      } else {
        ui.commit.hidden = true;
        ui.commitDate.hidden = true;
        ui.commitState.hidden = false;
        ui.commitState.textContent = "Latest commit unavailable";
      }

      ui.fetched.textContent = `${snapshot.partial ? "Partial data fetched" : "Fetched"} ${timeFormat.format(new Date(snapshot.fetchedAt))}`;
      ui.refresh.disabled = false;
    }

    function renderError(repo) {
      setLive("error", "Offline");
      ui.repo.textContent = repo;
      [ui.activity, ui.language, ui.stars, ui.commits].forEach((node) => (node.textContent = "—"));
      ui.commit.hidden = true;
      ui.commitDate.hidden = true;
      ui.commitState.hidden = false;
      ui.commitState.textContent = "GitHub could not be reached. Project details above still apply.";
      ui.fetched.textContent = "GitHub data unavailable";
      ui.refresh.disabled = false;
    }

    async function loadSnapshot(project, { force = false } = {}) {
      const repo = project.dataset.repo;
      const current = ++requestId;
      const cached = !force && (cache.get(repo) || readStored(repo));

      if (cached && Date.now() - cached.fetchedAt < cacheTtl) {
        cache.set(repo, cached);
        renderSnapshot(repo, cached);
        return;
      }

      renderLoading(repo);
      try {
        const snapshot = await fetchSnapshot(repo);
        store(repo, snapshot);
        if (current === requestId) renderSnapshot(repo, snapshot);
      } catch (error) {
        if (current === requestId) renderError(repo);
      }
    }

    function selectProject(project, { load = true, animate = true } = {}) {
      if (project === activeProject) return;
      activeProject = project;

      projects.forEach((item, index) => {
        const selected = item === project;
        item.classList.toggle("is-selected", selected);
        selects[index]?.setAttribute("aria-pressed", String(selected));
      });

      const apply = () => {
        panel.style.setProperty("--accent", project.style.getPropertyValue("--accent"));
        const onAccent = project.style.getPropertyValue("--on-accent");
        if (onAccent) panel.style.setProperty("--on-accent", onAccent);
        else panel.style.removeProperty("--on-accent");

        ui.title.textContent = project.querySelector("[data-project-select]").textContent.trim();
        ui.summary.textContent = project.dataset.summary || "";
        ui.novelty.textContent = project.dataset.novelty || "";
        ui.foundationRow.hidden = !project.dataset.foundation;
        ui.foundation.textContent = project.dataset.foundation || "";
        ui.action.href = project.dataset.actionUrl;
        ui.actionLabel.textContent = project.dataset.actionLabel || "Open project";
        panel.classList.remove("is-swapping");
      };

      if (reduceMotion || !animate) apply();
      else {
        panel.classList.add("is-swapping");
        window.setTimeout(apply, 160);
      }

      if (load) loadSnapshot(project);
    }

    projects.forEach((project, index) => {
      const select = selects[index];
      select?.addEventListener("click", () => {
        selectProject(project);
        if (!wideLayout.matches) panel.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      });
      select?.addEventListener("keydown", (event) => {
        const keys = { ArrowDown: 1, ArrowUp: -1 };
        if (!(event.key in keys)) return;
        event.preventDefault();
        const next = (index + keys[event.key] + projects.length) % projects.length;
        selects[next]?.focus();
        selectProject(projects[next]);
      });
    });

    ui.refresh.addEventListener("click", () => {
      if (activeProject) loadSnapshot(activeProject, { force: true });
    });

    selectProject(projects[0], { load: false, animate: false });

    if ("IntersectionObserver" in window) {
      const panelObserver = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        panelObserver.disconnect();
        loadSnapshot(activeProject);
      }, { rootMargin: "300px 0px" });
      panelObserver.observe(panel);
    } else {
      loadSnapshot(activeProject);
    }
  }

  /* ---------- Email ---------- */
  function emailOf(element) {
    const { emailUser, emailDomain } = element.dataset;
    return emailUser && emailDomain ? `${emailUser}@${emailDomain}` : "";
  }

  document.querySelectorAll("[data-email-action]").forEach((link) => {
    const email = emailOf(link);
    if (email) link.href = `mailto:${email}`;
  });

  function copyFallback(text) {
    const input = document.createElement("textarea");
    input.value = text;
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.append(input);
    input.select();
    const copied = document.execCommand("copy");
    input.remove();
    if (!copied) throw new Error("Copy unavailable");
  }

  const copyStatus = document.querySelector("[data-copy-status]");
  document.querySelectorAll("[data-copy-email]").forEach((button) => {
    const label = button.querySelector("[data-copy-label]");
    let resetId = null;
    button.hidden = false;
    button.addEventListener("click", async () => {
      const email = emailOf(button);
      if (!email) return;
      try {
        if (navigator.clipboard?.writeText && window.isSecureContext) await navigator.clipboard.writeText(email);
        else copyFallback(email);
        label.textContent = "Email copied ✓";
        button.classList.add("is-copied");
        if (copyStatus) copyStatus.textContent = "Email address copied to your clipboard.";
      } catch (error) {
        label.textContent = "Copy unavailable";
        if (copyStatus) copyStatus.textContent = "Copy did not work. Use “Email me” to open your mail app.";
      }
      window.clearTimeout(resetId);
      resetId = window.setTimeout(() => {
        label.textContent = "Copy email";
        button.classList.remove("is-copied");
        if (copyStatus) copyStatus.textContent = "";
      }, 2800);
    });
  });

  /* ---------- Footer grid ---------- */
  // The site-wide footer's isometric grid, kept in step with script.js. It
  // rests flat, rises into a hill under a mouse or pen, and ripples outward
  // when the lions roar (weight-type.js sends "wt:roar"). Raised points pick
  // up the site's accent colours and raised facets catch the light. Frames
  // run only while the grid is moving.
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
})();
