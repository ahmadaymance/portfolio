import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { createStory } from "./story";
import { createLens } from "./lens";
import { createGround } from "./ground";

const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const root = document.documentElement;

const hero = get(".hero-scene");
const footer = get("footer");
const clock = get("time");
let arabic = false;
const updateClock = () => {
  clock.textContent = new Date().toLocaleTimeString(arabic ? "ar-SA-u-nu-latn" : "en-US", {
    timeZone: "Asia/Riyadh",
    hour: "numeric",
    minute: "2-digit",
  });
};
updateClock();
setInterval(updateClock, 15000);

const story = createStory();
const ground = createGround();
let smooth: Lenis | undefined;
const nav = get("#nav");
const menu = get("#menu");
function toggleMenu(open: boolean) {
  nav.hidden = !open;
  if (open) smooth?.stop();
  else smooth?.start();
  get("main").inert = open;
  menu.setAttribute("aria-expanded", String(open));
  root.classList.toggle("menu-open", open);
  if (open) get("#nav a").focus({ preventScroll: true });
}
menu.onclick = () => toggleMenu(nav.hidden);
// Back to the top: the plug comes out, the page rides up, and the hero's cable drops in again.
const up = get<HTMLAnchorElement>(".up");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
up.onpointerenter = up.onfocus = () => story.surge();
let riding = false;
function ride(section: HTMLElement) {
  if (riding) return;
  const land = () => {
    section.tabIndex = -1;
    section.focus({ preventScroll: true });
  };
  if (calm.matches) {
    smooth!.scrollTo(0, { immediate: true });
    return land();
  }
  const inputs = ["wheel", "touchstart", "keydown"];
  const stop = () => {
    riding = false;
    clearTimeout(departure);
    inputs.forEach((name) => removeEventListener(name, interrupt, true));
    story.eject(false);
  };
  // Lenis would add the wheel to the ride's destination, so hold it where it is first.
  const interrupt = (event: Event) => {
    // The key that started the ride may still be down.
    if ((event as KeyboardEvent).repeat) return;
    stop();
    smooth?.scrollTo(scrollY, { immediate: true });
  };
  riding = true;
  inputs.forEach((name) => addEventListener(name, interrupt, { capture: true, passive: true }));
  story.eject(true);
  const departure = setTimeout(() => {
    story.dropCable(1400, true);
    smooth?.scrollTo(0, {
      duration: 1.6,
      easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
      onComplete: () => {
        stop();
        land();
      },
    });
  }, 300);
}
document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest("a");
  if (!link) return;
  if (!nav.hidden) {
    toggleMenu(false);
    // The scrollbar is back, so the page is narrower than when it was last measured.
    story.layout();
  }
  if (
    !smooth ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    !link.getAttribute("href")?.startsWith("#")
  )
    return;
  const section = document.getElementById(link.hash.slice(1));
  if (!section) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, "", link.hash);
  if (link === up) return ride(section);
  // Pass focus to the destination without triggering a second native scroll.
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
  smooth.scrollTo(section, {
    duration: 1.18,
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !nav.hidden) {
    toggleMenu(false);
    menu.focus();
  }
});

// The strip of projects comes to rest on one of them. Lenis's own snap either pulls back a
// single notch of the wheel or, when it follows the direction, skips the first project.
const work = get("#projects");
let resting = -1;
let nudged = false;
let touching = false;
let pause = 0;
function show(index: number) {
  const stops = story.stops();
  const stop = stops[Math.max(0, Math.min(stops.length - 1, index))];
  if (stop !== undefined) smooth?.scrollTo(stop, { duration: calm.matches ? 0 : 0.7 });
}
const position = () => {
  const [first, second] = story.stops();
  return first === undefined ? -1 : (scrollY - first) / (second! - first);
};
function settle() {
  const at = position();
  const near = Math.round(at);
  if (at < -0.01 || at > story.stops().length - 0.99) resting = -1;
  else if (Math.abs(at - near) < 0.005) resting = near;
  else if (nudged && !touching && nav.hidden && !riding) {
    // From outside, take the nearest. From a project, a small push moves on by one.
    const moved = at - resting;
    show(resting < 0 ? near : resting + Math.sign(moved) * Math.max(1, Math.round(Math.abs(moved))));
  }
  nudged = false;
}
const wait = () => {
  clearTimeout(pause);
  pause = window.setTimeout(settle, 160);
};
addEventListener("scroll", wait, { passive: true });
for (const name of ["wheel", "keydown", "touchend", "touchcancel"])
  addEventListener(name, () => {
    nudged = true;
    if (name.startsWith("touch")) touching = false;
    wait();
  }, { passive: true });
// A link or button names its own destination, so the last key pressed no longer counts.
addEventListener("click", () => (nudged = false), true);
addEventListener("touchstart", () => (touching = true), { passive: true });
get(".pager").onclick = (event) => {
  const button = (event.target as Element).closest("button");
  if (button) show(Math.round(position()) + (button.nextElementSibling ? -1 : 1));
};
work.addEventListener("keydown", (event) => {
  const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!way || !story.stops().length) return;
  event.preventDefault();
  show(Math.round(position()) + (arabic ? -way : way));
});

// Keep the language and motion settings independent.
const motion = get("#motion");
const mouse = matchMedia("(hover:hover) and (pointer:fine)");
const lang = get("#lang");
const motionKey = "portfolio-motion";
// Someone whose system asks for less motion starts still, until they press play here.
const motionChoice = localStorage.getItem(motionKey);
let paused = motionChoice ? motionChoice === "pause" : calm.matches;
const copy = [...document.querySelectorAll<HTMLElement>("[data-ar]")].map(
  (el) => ({ el, english: el.innerHTML }),
);
// Names and image descriptions are read aloud, so they follow the language too.
const spokenCopy = (["aria-label", "alt"] as const).flatMap((name) => {
  const source = name === "alt" ? "data-ar-alt" : "data-ar-label";
  return [...document.querySelectorAll(`[${source}]`)].map((el) => ({
    el,
    name,
    english: el.getAttribute(name)!,
    arabic: el.getAttribute(source)!,
  }));
});
function motionLabel() {
  motion.setAttribute("aria-pressed", String(paused));
  get("#motion span").textContent = arabic
    ? paused
      ? "تشغيل الحركة"
      : "إيقاف الحركة"
    : paused
      ? "Play motion"
      : "Pause motion";
}
function language(ar: boolean) {
  arabic = ar;
  root.lang = ar ? "ar" : "en";
  root.dir = ar ? "rtl" : "ltr";
  lang.lang = ar ? "en" : "ar";
  lang.textContent = ar ? "English" : "العربية";
  for (const { el, english } of copy) {
    if (ar) el.textContent = el.dataset.ar!;
    else el.innerHTML = english;
  }
  for (const text of spokenCopy) text.el.setAttribute(text.name, ar ? text.arabic : text.english);
  updateClock();
  story.layout();
  lens.layout();
  motionLabel();
  scrollScene();
}
lang.onclick = () => {
  language(!arabic);
  localStorage.setItem("portfolio-lang", root.lang);
};

const lens = createLens(hero, story.inside);
new ResizeObserver(() => {
  scrollScene();
  lens.layout();
}).observe(hero);
matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
  story.layout();
  lens.layout();
});
// The header takes the ground of whichever section is passing beneath it.
const header = get("header");
const grounds = [...document.querySelectorAll<HTMLElement>("[data-ground]")];
let scrolling = false;
function scrollScene() {
  scrolling = false;
  const below = grounds.filter((node) => node.getBoundingClientRect().top <= 36).pop();
  root.classList.toggle("past", scrollY > 36);
  // Clear while the cable hangs through it, solid once the contact text scrolls beneath.
  root.classList.toggle("deep", footer.getBoundingClientRect().top < -24);
  // The rail stands in for the cable between the hero and the last section.
  const start = get("#home").offsetHeight;
  const end = scrollY + footer.getBoundingClientRect().top - innerHeight * 0.4;
  const read = (scrollY - start) / (end - start);
  root.classList.toggle("railed", read > 0 && read < 1);
  header.style.setProperty("--read", String(Math.max(0, Math.min(1, read))));
  story.draw();
  // After draw, which decides the ground of the gallery at this position.
  header.dataset.on = below?.dataset.ground ?? "";
}
addEventListener(
  "scroll",
  () => {
    if (!scrolling) {
      scrolling = true;
      requestAnimationFrame(scrollScene);
    }
  },
  { passive: true },
);

// Without clipboard access, leave the address selected so it can still be copied by hand.
const copied = get("#copied");
let notice = 0;
get("#copy").onclick = async () => {
  const address = get(".mail");
  try {
    await navigator.clipboard.writeText(address.textContent!);
    copied.textContent = arabic ? "تم نسخ البريد" : "Email copied";
  } catch {
    getSelection()?.selectAllChildren(address);
    copied.textContent = arabic ? "تعذّر النسخ. العنوان محدَّد، انسخه يدوياً." : "Couldn’t copy. The address is selected, copy it by hand.";
  }
  clearTimeout(notice);
  notice = window.setTimeout(() => (copied.textContent = ""), 5000);
};

function setPaused(stop: boolean) {
  // Changing motion mode changes sticky track heights. Preserve the reading position.
  const landmarks = [
    ...document.querySelectorAll<HTMLElement>(".scene,#packet,#projects,.chapter-anchor,footer"),
  ];
  const current = landmarks
    .filter((node) => node.getBoundingClientRect().top <= innerHeight * 0.35)
    .pop();
  // The same section can be five screens tall in one mode and one in the other, so
  // keep the share of it already read. A chapter's own anchor has no height.
  const size = () => {
    if (!current?.matches(".chapter-anchor")) return current?.offsetHeight ?? 0;
    const chapter = document.querySelectorAll<HTMLElement>(".project")[Number(current.id.slice(-1)) - 1]!;
    return get("#projects").classList.contains("across") ? chapter.offsetWidth : chapter.offsetHeight;
  };
  const previousTop = current?.getBoundingClientRect().top ?? 0;
  const previousSize = size();
  paused = stop;
  root.classList.toggle("paused", paused);
  story.enable(!stop);
  lens.enable(!stop);
  ground.still(stop);
  if (stop) {
    smooth?.destroy();
    smooth = undefined;
  } else if (!smooth) {
    smooth = new Lenis({
      autoRaf: true,
      // Keep smooth scrolling in sync with the menu's motion control.
      respectReducedMotion: false,
      smoothWheel: mouse.matches,
      syncTouch: false,
      lerp: 0.12,
      stopInertiaOnNavigate: true,
    });
  }
  if (current) {
    // A section taller than the window is read by the time its lower edge arrives.
    const travel = previousSize - innerHeight;
    let target = previousTop;
    if (previousTop < 0 && travel > 0)
      target =
        Math.max(-1, previousTop / travel) * Math.max(0, size() - innerHeight) +
        Math.min(0, previousTop + travel);
    else if (previousTop < 0 && previousSize) target = (previousTop / previousSize) * size();
    const delta = current.getBoundingClientRect().top - target;
    if (Math.abs(delta) > 1)
      window.scrollBy({ top: delta, behavior: "instant" });
  }
  motionLabel();
  scrollScene();
}
motion.onclick = () => {
  setPaused(!paused);
  localStorage.setItem(motionKey, paused ? "pause" : "play");
  if (!nav.hidden) {
    toggleMenu(false);
    menu.focus({ preventScroll: true });
  }
};
setPaused(paused);
if (localStorage.getItem("portfolio-lang") === "ar") language(true);
// The browser jumped to a linked project before the gallery had its real length.
const arrival = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
if (location.hash && arrival?.type === "navigate")
  document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
if (!calm.matches)
  get<HTMLImageElement>(".object img").decode().then(() => {
    story.dropCable(0);
    // The cable needs 800ms to come to rest.
    setTimeout(() => document.fonts.ready.then(lens.start), 900);
  }, () => {});
