# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Visitors evaluating the site's technical direction: recruiters, collaborators,
classmates, hackathon teammates, and engineers scanning for credible project work.
They usually arrive on the homepage and move between it, the writing pages, and
the project repositories on GitHub.

## Product Purpose

Binary Outlook is a personal technical portfolio and writing site for a computing
student. It should make clear, quickly, what the owner is interested in, what kinds
of projects they build, which areas they are exploring now, where to inspect the
work, and how to get in touch.

## Positioning

A serious programming portfolio with a clear technical point of view, not a generic
resume page or a casual diary. The work is real and inspectable: public repositories
with live GitHub snapshots and essays written in the owner's own voice.

## Operating Context

- Static GitHub Pages site with no build step: hand-written HTML, CSS, and vanilla JS.
- Homepage (`index.html`), writing index (`writing.html`), essays under
  `writing/<slug>/`, and the Ignition page (`ignition.html`).
- Article starter in `_templates/article.html`; unpublished drafts in `_drafts/`.
- The Ignition keyword list is static and edited by hand; nothing is fetched live.

## Capabilities and Constraints

- Current direction: AI / application, CNN / model, CUDA / systems, interface.
- Featured projects: HaLoop, Binary Markdown, BadmintonManager,
  The Lank Forenzo Simulator.
- Fonts and assets are self-hosted from the repository.
- No live GitHub data beyond what the homepage project panel already fetches.

## Brand Commitments

- Binary Outlook stays the public brand and account name; body copy is first person.
- Lion mark (`assets/brand/`) and the "Proudly Lions" footer.
- Ignition page: variable-weight rounded typeface, dopamine palette, and dynamic
  font weight, as requested by the owner. Its words are purely expressive (no links)
  and it is linked from the main navigation on every page.

## Evidence on Hand

- Project facts in `README.md` and the homepage project panel.
- Published essays in `writing/`; unlisted ones carry `noindex` and drafts live in
  `_drafts/`, and neither should be surfaced as public keywords.
- No testimonials, metrics, or employer claims exist; none should be invented.

## Product Principles

- Make projects and direction easy to scan quickly.
- Prefer structured, native UI over pasted-in third-party images.
- Use colour and form as signals that carry meaning, not decoration.
- Preserve accessibility, reduced-motion behaviour, and responsive layouts.

## Accessibility & Inclusion

Keyboard-reachable navigation, skip link, visible focus, and a working
`prefers-reduced-motion` path on every animated surface.
