import { animate, inView, scroll, stagger } from "motion";

const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_IMAGE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EASE_UI: [number, number, number, number] = [0.25, 1, 0.5, 1];

let routeCleanups: Array<() => void> = [];
let globalInitialized = false;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function qAll(root: ParentNode, selector: string): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(selector));
}

function qOne(root: ParentNode, selector: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(selector);
}

function clearAfterFinish(
  controls: { finished: Promise<unknown> },
  els: HTMLElement[],
  clearTransform = true
): void {
  controls.finished
    .then(() => {
      for (const el of els) {
        el.style.willChange = "";
        if (clearTransform) {
          el.style.transform = "";
        }
      }
    })
    .catch(() => {
      // Animation was cancelled during route navigation
    });
}

function hideElements(
  els: HTMLElement[],
  y = 28,
  scale?: number
): void {
  const transform =
    scale !== undefined
      ? `translate3d(0, ${y}px, 0) scale(${scale})`
      : `translate3d(0, ${y}px, 0)`;

  for (const el of els) {
    el.style.opacity = "0";
    el.style.transform = transform;
    el.style.willChange = "transform, opacity";
  }
}

interface RevealOptions {
  y?: number;
  x?: number;
  scale?: number;
  duration?: number;
  staggerStep?: number;
  startDelay?: number;
  clearTransform?: boolean;
  scaleImages?: boolean;
  margin?: string;
}

function animateInElements(
  els: HTMLElement[],
  opts: RevealOptions = {}
): void {
  if (!els.length) return;
  const {
    y = 26,
    x = 0,
    scale,
    duration = 0.72,
    staggerStep = 0.075,
    startDelay = 0,
    clearTransform = true,
    scaleImages = false,
  } = opts;

  const keyframes: Record<string, unknown> = {
    opacity: [0, 1],
    y: [y, 0],
  };
  if (x !== 0) keyframes.x = [x, 0];
  if (scale !== undefined) keyframes.scale = [scale, 1];

  const controls = animate(els, keyframes, {
    duration,
    delay:
      els.length > 1
        ? stagger(staggerStep, { startDelay })
        : startDelay,
    ease: EASE_EDITORIAL,
  });

  clearAfterFinish(controls, els, clearTransform);

  if (scaleImages) {
    const imgs: HTMLElement[] = [];
    for (const el of els) {
      if (el.tagName === "IMG") {
        imgs.push(el);
      } else {
        imgs.push(...qAll(el, "img"));
      }
    }
    if (imgs.length) {
      const imgControls = animate(
        imgs,
        { scale: [1.065, 1] },
        {
          duration: Math.max(duration + 0.18, 0.9),
          delay:
            imgs.length > 1
              ? stagger(staggerStep, { startDelay })
              : startDelay,
          ease: EASE_IMAGE,
        }
      );
      clearAfterFinish(imgControls, imgs, true);
    }
  }
}

function revealOnScroll(
  triggerEl: Element | null,
  targets: HTMLElement[],
  opts: RevealOptions = {}
): void {
  if (!triggerEl || !targets.length) return;
  if (prefersReducedMotion()) return;

  const { y = 28, scale, margin = "0px 0px -48px 0px" } = opts;
  hideElements(targets, y, scale);

  let triggered = false;
  const stop = inView(
    triggerEl,
    () => {
      if (triggered) return;
      triggered = true;
      animateInElements(targets, opts);
    },
    { margin: margin as never, amount: "some" }
  );

  routeCleanups.push(stop);
}

function attachSubtleParallax(
  container: HTMLElement | null,
  imgSelector = "img"
): void {
  if (!container || prefersReducedMotion()) return;
  const img = qOne(container, imgSelector);
  if (!img) return;

  const stop = scroll(
    animate(
      img,
      { y: ["-3.5%", "3.5%"], scale: [1.08, 1.08] },
      { ease: "linear" }
    ),
    {
      target: container,
      offset: ["start end", "end start"],
    }
  );
  routeCleanups.push(stop);
}

export function resetRouteMotion(): void {
  for (const stop of routeCleanups) {
    try {
      stop();
    } catch {
      // Ignore already-disposed observers
    }
  }
  routeCleanups = [];
}

export function initGlobalMotion(): void {
  if (globalInitialized || prefersReducedMotion()) return;
  globalInitialized = true;

  // 1. Top reading scroll progress hairline
  const bar = document.getElementById("scroll-progress-bar");
  if (bar) {
    scroll(animate(bar, { scaleX: [0, 1] }, { ease: "linear" }));
  }

  // 2. Subtle top-bar navigation entrance on first load
  const topBarItems = qAll(
    document,
    "#top-bar .main-nav a, #top-bar .nav-actions > button"
  );
  if (topBarItems.length) {
    hideElements(topBarItems, -10);
    animateInElements(topBarItems, {
      y: -10,
      duration: 0.55,
      staggerStep: 0.055,
      startDelay: 0.05,
    });
  }

  // 3. Footer scroll reveal (once per page load)
  const footer = document.getElementById("site-footer");
  if (footer) {
    const cols = qAll(footer, ".footer-grid > *");
    const base = qOne(footer, ".footer-base");
    const targets = base ? [...cols, base] : cols;
    if (targets.length) {
      hideElements(targets, 22);
      let footerDone = false;
      inView(
        footer,
        () => {
          if (footerDone) return;
          footerDone = true;
          animateInElements(targets, {
            y: 22,
            duration: 0.72,
            staggerStep: 0.09,
          });
        },
        { margin: "0px 0px -30px 0px" as never, amount: "some" }
      );
    }
  }
}

/* ---------- Per-Section Choreography Helpers ---------- */

function choreographEditorialSec(sec: HTMLElement): void {
  const byline = qOne(sec, ".editorial-byline-name");
  const intro = qOne(sec, ".editorial-intro");
  const credits = qAll(sec, ".editorial-credit");
  const topTargets = [byline, intro, ...credits].filter(
    (el): el is HTMLElement => Boolean(el)
  );
  revealOnScroll(qOne(sec, ".editorial-top") || sec, topTargets, {
    y: 22,
    duration: 0.68,
    staggerStep: 0.065,
  });

  const cols = qAll(sec, ".editorial-col");
  const folio = qOne(sec, ".editorial-folio");
  const colTargets = folio ? [...cols, folio] : cols;
  revealOnScroll(qOne(sec, ".editorial-cols") || sec, colTargets, {
    y: 28,
    duration: 0.76,
    staggerStep: 0.1,
  });
}

function choreographDiptychSec(sec: HTMLElement): void {
  const frame = qOne(sec, ".diptych-frame");
  if (!frame) return;
  const copyItems = qAll(frame, ".ritual-title, .ritual-body");
  const photo = qOne(frame, ".ritual-photo");
  revealOnScroll(frame, copyItems, {
    y: 26,
    duration: 0.78,
    staggerStep: 0.11,
  });
  if (photo) {
    revealOnScroll(frame, [photo], {
      y: 22,
      duration: 0.85,
      startDelay: 0.08,
      scaleImages: false,
    });
    attachSubtleParallax(photo);
  }
}

function choreographDialogue(sec: HTMLElement): void {
  const dialogue = qOne(sec, ".collage-dialogue");
  if (!dialogue) return;
  const turns = qAll(dialogue, ".dialogue-col p");
  revealOnScroll(dialogue, turns, {
    y: 20,
    duration: 0.68,
    staggerStep: 0.065,
  });
}

function choreographRouteHead(page: HTMLElement): void {
  const headItems = qAll(page, ".route-head-inner > *");
  if (!headItems.length) return;
  hideElements(headItems, 20);
  animateInElements(headItems, {
    y: 20,
    duration: 0.68,
    staggerStep: 0.075,
    startDelay: 0.04,
  });
}

/* ---------- Route-Specific Orchestrators ---------- */

function choreographHome(page: HTMLElement): void {
  // 1. Hero immediate orchestrated arrival
  const hero = qOne(page, "#hero-sec");
  if (hero) {
    const lead = qOne(hero, ".hero-lead-note");
    const stripPhotos = qAll(hero, ".hero-card .photo-fallback");
    const title = qOne(hero, ".hero-hl");
    const cta = qOne(hero, ".hero-cta-row");

    if (lead) {
      hideElements([lead], 16);
      animateInElements([lead], { y: 16, duration: 0.64, startDelay: 0.04 });
    }
    if (stripPhotos.length) {
      hideElements(stripPhotos, 28, 0.97);
      animateInElements(stripPhotos, {
        y: 28,
        scale: 0.97,
        duration: 0.78,
        staggerStep: 0.065,
        startDelay: 0.1,
        scaleImages: true,
      });
    }
    const lowerTargets = [title, cta].filter((el): el is HTMLElement =>
      Boolean(el)
    );
    if (lowerTargets.length) {
      hideElements(lowerTargets, 24);
      animateInElements(lowerTargets, {
        y: 24,
        duration: 0.76,
        staggerStep: 0.1,
        startDelay: 0.34,
      });
    }
  }

  // 2. Poster Triptych
  const posterBand = qOne(page, ".poster-band");
  if (posterBand) {
    const cards = qAll(posterBand, ".poster-card");
    revealOnScroll(posterBand, cards, {
      y: 36,
      duration: 0.82,
      staggerStep: 0.11,
      scaleImages: true,
    });
    const textLines = qAll(posterBand, ".poster-text-line");
    revealOnScroll(posterBand, textLines, {
      y: 16,
      duration: 0.56,
      staggerStep: 0.04,
      startDelay: 0.12,
    });
  }

  // 3. Editorial Profile Spread
  qAll(page, ".editorial-sec").forEach(choreographEditorialSec);

  // 4. Ritual Diptych Card
  qAll(page, ".diptych-sec").forEach(choreographDiptychSec);

  // 5. From the Pass (Kitchen Menu Grid)
  const kitchen = qOne(page, ".kitchen-sec");
  if (kitchen) {
    const head = qAll(kitchen, ".sec-head-split > *");
    const filters = qAll(kitchen, ".filter-bar .filter-btn");
    const cards = qAll(kitchen, ".dish-grid .dish-card");
    revealOnScroll(kitchen, head, {
      y: 22,
      duration: 0.68,
      staggerStep: 0.09,
    });
    revealOnScroll(kitchen, filters, {
      y: 14,
      duration: 0.52,
      staggerStep: 0.05,
      startDelay: 0.08,
    });
    revealOnScroll(qOne(kitchen, ".dish-grid") || kitchen, cards, {
      y: 32,
      duration: 0.76,
      staggerStep: 0.085,
      scaleImages: true,
    });
  }

  // 6. Late-Sun Counter Room
  const room = qOne(page, ".room-sec");
  if (room) {
    const photo = qOne(room, ".room-photo");
    const panelHead = qAll(room, ".room-panel > div:first-child > *");
    const rows = qAll(room, ".info-dl-row");
    const actions = qAll(room, ".room-panel > div:last-child");
    if (photo) {
      revealOnScroll(room, [photo], {
        y: 28,
        duration: 0.84,
        scaleImages: false,
      });
      attachSubtleParallax(photo);
    }
    revealOnScroll(room, [...panelHead, ...rows, ...actions], {
      y: 22,
      duration: 0.68,
      staggerStep: 0.065,
      startDelay: 0.08,
    });
  }

  // 7. Dialogue + 18px Food Collage Mosaic
  const collage = qOne(page, ".collage-sec");
  if (collage) {
    choreographDialogue(collage);
    const stage = qOne(collage, ".collage-stage");
    const tiles = qAll(collage, ".collage-stage .col-tile");
    revealOnScroll(stage || collage, tiles, {
      y: 30,
      scale: 0.97,
      duration: 0.76,
      staggerStep: 0.07,
      scaleImages: true,
    });
  }
}

function choreographMenu(page: HTMLElement): void {
  choreographRouteHead(page);

  const menuSec = qOne(page, ".menu-page-sec");
  if (menuSec) {
    const controls = qAll(menuSec, ".filter-btn, input[type='search']");
    if (controls.length) {
      hideElements(controls, 14);
      animateInElements(controls, {
        y: 14,
        duration: 0.55,
        staggerStep: 0.045,
        startDelay: 0.14,
      });
    }

    const cards = qAll(menuSec, ".dish-grid .dish-card");
    if (cards.length) {
      hideElements(cards, 28);
      animateInElements(cards, {
        y: 28,
        duration: 0.72,
        staggerStep: 0.075,
        startDelay: 0.22,
        scaleImages: true,
      });
    }

    const notes = qOne(menuSec, ".menu-notes-wrap");
    if (notes) {
      const left = qAll(notes, "> div:first-child > *");
      const rows = qAll(notes, ".editorial-credit");
      revealOnScroll(notes, [...left, ...rows], {
        y: 22,
        duration: 0.68,
        staggerStep: 0.07,
      });
    }
  }
}

function choreographDish(page: HTMLElement): void {
  const photo = qOne(page, ".dish-pdp-photo");
  const panelItems = qAll(
    page,
    ".dish-pdp-panel > div:first-child > *, .dish-pdp-panel li, .dish-pdp-panel > div:last-child > p, .dish-pdp-panel > div:last-child > div"
  );

  if (photo) {
    hideElements([photo], 22);
    animateInElements([photo], {
      y: 22,
      duration: 0.82,
      startDelay: 0.04,
      scaleImages: true,
    });
  }
  if (panelItems.length) {
    hideElements(panelItems, 18);
    animateInElements(panelItems, {
      y: 18,
      duration: 0.66,
      staggerStep: 0.06,
      startDelay: 0.1,
    });
  }
}

function choreographCellar(page: HTMLElement): void {
  choreographRouteHead(page);

  qAll(page, ".diptych-sec").forEach(choreographDiptychSec);

  const catalogue = qOne(page, ".cellar-grid");
  if (catalogue) {
    const photo = qOne(catalogue, ".cellar-photo");
    const rows = qAll(catalogue, "> div:last-child > div");
    if (photo) {
      revealOnScroll(catalogue, [photo], {
        y: 28,
        duration: 0.84,
        scaleImages: false,
      });
      attachSubtleParallax(photo);
    }
    revealOnScroll(catalogue, rows, {
      y: 22,
      duration: 0.68,
      staggerStep: 0.085,
      startDelay: 0.06,
    });
  }

  qAll(page, ".story-band").forEach(choreographDialogue);
}

function choreographStory(page: HTMLElement): void {
  choreographRouteHead(page);

  // 1. Opening 3-photo triptych (near top, animate quickly on load)
  const triptych = qOne(page, ".story-triptych-sec");
  if (triptych) {
    const items = qAll(triptych, ".story-triptych-item");
    hideElements(items, 28);
    animateInElements(items, {
      y: 28,
      duration: 0.8,
      staggerStep: 0.1,
      startDelay: 0.18,
      scaleImages: true,
    });
  }

  // 2. Origin magazine spread
  qAll(page, ".editorial-sec").forEach(choreographEditorialSec);

  // 3. Afternoon prep diptych
  qAll(page, ".diptych-sec").forEach(choreographDiptychSec);

  // 4. Grain & 2x2 statement spread
  const essay = qOne(page, ".story-essay-grid");
  if (essay) {
    const fig = qOne(essay, ".story-photo-figure");
    const lead = qOne(essay, ".story-quad-lead");
    const items = qAll(essay, ".story-quad-item");
    if (fig) {
      revealOnScroll(essay, [fig], {
        y: 28,
        duration: 0.82,
        scaleImages: false,
      });
      attachSubtleParallax(qOne(fig, ".story-photo-frame"));
    }
    const rightTargets = [lead, ...items].filter((el): el is HTMLElement =>
      Boolean(el)
    );
    revealOnScroll(essay, rightTargets, {
      y: 24,
      duration: 0.72,
      staggerStep: 0.085,
      startDelay: 0.08,
    });
  }

  // 5. Three-column poster spread & stacked names
  const poster = qOne(page, ".story-poster-spread");
  if (poster) {
    const cols = qAll(poster, ".story-poster-cols p");
    const vert = qOne(poster, ".story-poster-vert");
    const names = qOne(poster, ".story-poster-names");
    const lowerTrigger = qOne(poster, ".story-poster-lower") || poster;
    revealOnScroll(poster, cols, {
      y: 22,
      duration: 0.72,
      staggerStep: 0.09,
    });
    if (vert) {
      vert.style.opacity = "0";
      let vertDone = false;
      const stopVert = inView(
        lowerTrigger,
        () => {
          if (vertDone) return;
          vertDone = true;
          animate(
            vert,
            { opacity: [0, 1] },
            { duration: 0.76, delay: 0.14, ease: EASE_EDITORIAL }
          );
        },
        { margin: "0px 0px -48px 0px" as never, amount: "some" }
      );
      routeCleanups.push(stopVert);
    }
    if (names) {
      revealOnScroll(lowerTrigger, [names], {
        y: 34,
        duration: 0.88,
        startDelay: 0.12,
      });
    }
  }

  // 6. Staggered cellar quote + stacked photo pair
  const cellarPair = qOne(page, ".story-cellar-pair");
  if (cellarPair) {
    const quote = qOne(cellarPair, ".story-stagger-quote");
    const lead = qOne(cellarPair, ".story-stagger-lead");
    const bodyCols = qAll(cellarPair, ".story-stagger-cols p");
    const leftTargets = [quote, lead, ...bodyCols].filter(
      (el): el is HTMLElement => Boolean(el)
    );
    revealOnScroll(cellarPair, leftTargets, {
      y: 26,
      duration: 0.76,
      staggerStep: 0.09,
    });

    const figs = qAll(cellarPair, ".story-photo-stack .story-photo-figure");
    revealOnScroll(cellarPair, figs, {
      y: 30,
      duration: 0.82,
      staggerStep: 0.14,
      startDelay: 0.08,
      scaleImages: true,
    });
  }

  // 7. Three station cards
  const storyGrid = qOne(page, ".story-grid");
  if (storyGrid) {
    const cards = qAll(storyGrid, ".story-card");
    revealOnScroll(storyGrid, cards, {
      y: 32,
      duration: 0.78,
      staggerStep: 0.1,
      scaleImages: true,
    });
  }

  // 8. Closing dialogue
  qAll(page, ".collage-sec").forEach(choreographDialogue);
}

function choreographReserve(page: HTMLElement): void {
  choreographRouteHead(page);

  const grid = qOne(page, ".reserve-grid");
  if (!grid) return;

  const formBox = qOne(grid, ".form-box");
  if (formBox) {
    hideElements([formBox], 24);
    animateInElements([formBox], {
      y: 24,
      duration: 0.72,
      startDelay: 0.16,
    });
    const fields = qAll(formBox, "form > *");
    hideElements(fields, 14);
    animateInElements(fields, {
      y: 14,
      duration: 0.54,
      staggerStep: 0.045,
      startDelay: 0.24,
    });
  }

  const photo = qOne(grid, ".room-photo");
  const panel = qOne(grid, ".room-panel");
  const sideTargets = [photo, panel].filter((el): el is HTMLElement =>
    Boolean(el)
  );
  if (sideTargets.length) {
    hideElements(sideTargets, 26);
    animateInElements(sideTargets, {
      y: 26,
      duration: 0.78,
      staggerStep: 0.11,
      startDelay: 0.22,
      scaleImages: true,
    });
  }
}

export function choreographRoute(page: HTMLElement, routeKey: string): void {
  resetRouteMotion();
  if (prefersReducedMotion()) return;

  // Soft page cross-fade on route change
  animate(page, { opacity: [0, 1] }, { duration: 0.34, ease: EASE_UI });

  if (routeKey === "home") choreographHome(page);
  else if (routeKey === "menu") choreographMenu(page);
  else if (routeKey === "dish") choreographDish(page);
  else if (routeKey === "cellar") choreographCellar(page);
  else if (routeKey === "story") choreographStory(page);
  else if (routeKey === "reserve") choreographReserve(page);
}

/* ---------- Interactive Micro-Choreography ---------- */

export function animateDishFilterCards(container: HTMLElement): void {
  if (prefersReducedMotion()) return;
  const cards = qAll(container, ".dish-card");
  if (!cards.length) return;
  hideElements(cards, 20, 0.98);
  animateInElements(cards, {
    y: 20,
    scale: 0.98,
    duration: 0.48,
    staggerStep: 0.055,
    scaleImages: true,
  });
}

export function animateDrawerOpen(
  backdrop: HTMLElement,
  drawer: HTMLElement
): void {
  if (prefersReducedMotion()) return;
  animate(backdrop, { opacity: [0, 1] }, { duration: 0.24, ease: EASE_UI });
  const slide = animate(
    drawer,
    { x: ["100%", "0%"] },
    { duration: 0.44, ease: EASE_EDITORIAL }
  );
  clearAfterFinish(slide, [drawer], true);

  const items = qAll(drawer, ".bag-item");
  if (items.length) {
    hideElements(items, 14);
    animateInElements(items, {
      y: 14,
      duration: 0.42,
      staggerStep: 0.05,
      startDelay: 0.14,
    });
  }
}

export function animateDrawerClose(
  backdrop: HTMLElement,
  drawer: HTMLElement,
  onDone: () => void
): void {
  if (prefersReducedMotion()) {
    onDone();
    return;
  }
  animate(backdrop, { opacity: [1, 0] }, { duration: 0.22, ease: EASE_UI });
  const slide = animate(
    drawer,
    { x: ["0%", "100%"] },
    { duration: 0.26, ease: EASE_UI }
  );
  slide.finished
    .then(() => {
      backdrop.style.opacity = "";
      drawer.style.transform = "";
      onDone();
    })
    .catch(() => onDone());
}

export function animateMenuSheetOpen(sheet: HTMLElement): void {
  if (prefersReducedMotion()) return;
  animate(sheet, { opacity: [0, 1] }, { duration: 0.26, ease: EASE_UI });
  const links = qAll(sheet, ".menu-sheet-links a");
  if (links.length) {
    hideElements(links, 22);
    animateInElements(links, {
      y: 22,
      duration: 0.56,
      staggerStep: 0.06,
      startDelay: 0.08,
    });
  }
}

export function animateMenuSheetClose(
  sheet: HTMLElement,
  onDone: () => void
): void {
  if (prefersReducedMotion()) {
    onDone();
    return;
  }
  const fade = animate(
    sheet,
    { opacity: [1, 0] },
    { duration: 0.2, ease: EASE_UI }
  );
  fade.finished
    .then(() => {
      sheet.style.opacity = "";
      onDone();
    })
    .catch(() => onDone());
}

export function animateConfirmCard(card: HTMLElement): void {
  if (prefersReducedMotion()) return;
  hideElements([card], 18, 0.98);
  animateInElements([card], {
    y: 18,
    scale: 0.98,
    duration: 0.56,
    clearTransform: true,
  });
}
