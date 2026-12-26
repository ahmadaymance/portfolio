import { createCampus } from "./campus";
import { createCable } from "./cable";
import { mountEncapsulation } from "./encapsulation";
import { createDive } from "./dive";
// All scenes scrub in both directions against the same document scroll position.
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => {
  const f = clamp(n);
  return f * f * (3 - 2 * f);
};
const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];

// Use layout coordinates so transforms from the previous frame don't feed back into progress.
function box(node: HTMLElement) {
  let left = 0,
    top = 0;
  for (
    let p: HTMLElement | null = node;
    p;
    p = p.offsetParent as HTMLElement | null
  ) {
    top += p.offsetTop;
    left += p.offsetLeft;
  }
  return { top, left, width: node.offsetWidth, height: node.offsetHeight };
}

// The tile is a screenshot. The live site exists only while its dialog is open:
// embedded sites halved the scrolling speed of the whole page.
function createPreview(shot: HTMLAnchorElement) {
  const poster = shot.querySelector("img")!;
  const name = shot.closest("article")!.querySelector("h3")!.textContent!;
  const url = new URL(shot.href);
  url.hash = "";

  const dialog = document.createElement("dialog");
  dialog.className = "preview-dialog";
  dialog.setAttribute("aria-label", name);
  dialog.setAttribute("data-lenis-prevent", "");
  const toolbar = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = name;
  const external = document.createElement("a");
  external.href = shot.href;
  external.target = "_blank";
  external.rel = "noopener noreferrer";
  const close = document.createElement("button");
  close.textContent = "×";
  toolbar.append(title, external, close);
  const panel = document.createElement("div");
  panel.className = "preview-panel";
  panel.style.setProperty("--preview-poster", `url("${poster.src}")`);
  const loading = document.createElement("span");
  loading.className = "preview-loading";
  loading.setAttribute("role", "status");
  panel.append(loading);
  dialog.append(toolbar, panel);

  let frame: HTMLIFrameElement | undefined;
  let flight: Animation | undefined;
  let closing = false;
  function load() {
    const site = document.createElement("iframe");
    site.title = name;
    site.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups");
    site.addEventListener("load", () => {
      site.classList.add("loaded");
      loading.textContent = "";
    });
    site.src = url.href;
    panel.append(site);
    frame = site;
  }
  function transition(back: boolean) {
    const from = shot.getBoundingClientRect();
    const to = panel.getBoundingClientRect();
    const small = {
      transform: `translate3d(${from.x - to.x}px, ${from.y - to.y}px, 0) scale(${from.width / to.width}, ${from.height / to.height})`,
    };
    const large = { transform: "none" };
    if (back && flight?.playState === "running") {
      flight.reverse();
      return flight;
    }
    flight?.cancel();
    flight = panel.animate(back ? [large, small] : [small, large], {
      duration: back ? 280 : 380,
      easing: "cubic-bezier(.22,1,.36,1)",
    });
    return flight;
  }
  function leavePreview() {
    if (!dialog.open || closing) return;
    closing = true;
    frame?.remove();
    frame = undefined;
    dialog.classList.add("closing");
    transition(true).onfinish = () => {
      dialog.close();
      dialog.remove();
      shot.focus({ preventScroll: true });
      dialog.classList.remove("closing");
      flight = undefined;
      closing = false;
    };
  }
  close.onclick = leavePreview;
  dialog.onclick = (event) => {
    if (event.target === dialog) leavePreview();
  };
  dialog.oncancel = (event) => {
    event.preventDefault();
    leavePreview();
  };

  shot.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (dialog.open) return;
    const ar = document.documentElement.lang === "ar";
    close.setAttribute("aria-label", ar ? "إغلاق" : "Close preview");
    external.textContent = ar ? "افتح الموقع" : "Open live site";
    document.body.append(dialog);
    dialog.showModal();
    // Screen readers announce a status only when it changes while on screen.
    loading.textContent = ar ? "جارٍ تحميل الموقع" : "Loading live site";
    close.focus({ preventScroll: true });
    // Load after the transition so the site's first layout can't stall the first tap.
    transition(false).onfinish = load;
  });
}

export function createStory() {
  document.querySelectorAll<HTMLAnchorElement>(".shot").forEach(createPreview);
  const projects = el("#projects");
  const strip = el(".track");
  const chapters = all(".project");
  const grounds = all(".ground");
  const anchors = all(".chapter-anchor");
  const wide = matchMedia("(min-width: 900px) and (min-aspect-ratio: 11/10) and (min-height: 560px)");
  const [previous, following] = [...document.querySelectorAll<HTMLButtonElement>(".pager button")];
  const count = el(".pager span");
  // Where each project rests, in page scroll. Empty while they are stacked.
  let stops: number[] = [];
  // Keyboard focus can land on a link that is still beyond the edge of the gallery.
  strip.addEventListener("focusin", (event) => {
    const target = event.target as HTMLElement;
    const stop = stops[chapters.indexOf(target.closest<HTMLElement>(".project")!)];
    if (stop === undefined || !target.matches(":focus-visible")) return;
    if (Math.abs(scrollY - stop) > 1) window.scrollTo({ top: stop, behavior: "instant" });
  });
  const cable = createCable();
  const dive = createDive();
  const credits = el("#contact");
  const sheets = all(".cover > .sheet");
  const statement = el(".statement");
  let spoken: HTMLElement[] = [];
  // One span per word, so the sentence can light up as it is read.
  function split() {
    if (statement.querySelector(".w")) return;
    spoken = [];
    const texts = document.createTreeWalker(statement, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (texts.nextNode()) nodes.push(texts.currentNode as Text);
    for (const node of nodes) {
      node.replaceWith(
        ...node.data.split(/(\s+)/).filter(Boolean).map((part) => {
          if (!part.trim()) return " ";
          const word = document.createElement("span");
          word.className = "w";
          word.textContent = part;
          spoken.push(word);
          return word;
        }),
      );
    }
  }
  // Each heading is uncovered once, the first time it is reached.
  const covered = new Set(["#work-title", "#experience h2", "#skills h2"].map(el));
  function wipes(track: (from: number, to: number, render: (y: number) => void) => void, vh: number) {
    for (const heading of covered) {
      heading.querySelectorAll(".wipe").forEach((block) => block.remove());
      const range = document.createRange();
      const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      const rows: { left: number; right: number; middle: number; height: number }[] = [];
      while (texts.nextNode()) {
        // Tight tracking leaves the last letter outside its box, and the box is
        // taller than its letters. The block sits low to reach the descenders.
        const size = parseFloat(getComputedStyle(texts.currentNode.parentElement!).fontSize);
        range.selectNodeContents(texts.currentNode);
        for (const rect of range.getClientRects()) {
          const left = rect.left - size * 0.05;
          const right = rect.right + size * 0.05;
          const middle = rect.top + rect.height / 2 + size * 0.05;
          const height = Math.min(rect.height, size * 1.28);
          // Words of one line can arrive as several boxes.
          const row = rows.find((row) => Math.abs(row.middle - middle) < height / 2);
          if (row) Object.assign(row, { left: Math.min(row.left, left), right: Math.max(row.right, right) });
          else rows.push({ left, right, middle, height });
        }
      }
      const origin = heading.getBoundingClientRect();
      const blocks = rows.map(({ left, right, middle, height }) => {
        const block = document.createElement("i");
        block.className = "wipe";
        block.setAttribute("aria-hidden", "true");
        block.style.cssText = `left:${left - origin.left}px;top:${middle - height / 2 - origin.top}px;width:${right - left}px;height:${height}px`;
        return block;
      });
      heading.append(...blocks);
      const due = naturalBox(heading).top - vh * 0.85;
      track(due - 1, due, (scroll) => {
        if (scroll < due || !covered.delete(heading)) return;
        blocks.forEach((block, i) => {
          block.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
            duration: 600,
            delay: i * 150,
            easing: "cubic-bezier(.65,0,.35,1)",
          }).onfinish = () => block.remove();
        });
      });
    }
  }
  const trip = el("#packet");
  const sign = el(".route span");
  const names = all(".stops h3").map((name) => name.textContent!);
  const campus = createCampus(el(".campus"));
  // Scroll shares: a wait at each stop, the router's longest, and one share per crossing.
  const waits = [0.7, 0.6, 1.8, 0.6, 0.7];
  const shares = waits.reduce((sum, wait) => sum + wait, 4);
  const shells = el(".shells");
  let figure: ReturnType<typeof mountEncapsulation> | undefined;
  const layers = {
    ethernet: ["Ethernet", "Ethernet"],
    ip: ["IP", "IP"],
    data: ["Data", "البيانات"],
  };
  const specimens = all(".specimen");
  const wires = document.querySelectorAll<SVGPathElement>(".pairs path");
  const pairs = all(".pair");
  const bundle = el(".pairs");
  const index = el(".skill-index");
  const skills = el("#skills");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const roomy = matchMedia(
    "(min-width: 1180px) and (min-aspect-ratio: 1/1) and (min-height: 620px), (min-width: 900px) and (min-aspect-ratio: 1/1) and (min-height: 740px), (max-aspect-ratio: 5/6)",
  );
  const touch = matchMedia("(pointer: coarse)");
  let fan = false;
  let decided = "";
  // Scroll shares again: a hold on each skill, and one equal crossing between them.
  const holds = [42, 32, 24, 30];
  const crossing = 18;
  const length = holds.reduce((sum, hold) => sum + hold, crossing * 3);
  // Tips of the pairs in the 1200px picture, measured from where they leave the foil.
  const tipX = 497;
  const tipY = [-225, -75, 75, 225];
  let featured = -1;
  // Light travels from the jacket to the skill being read, along its own pair.
  function send(index: number) {
    if (!skills.classList.contains("fan")) return;
    wires[index]!.animate(
      [
        { strokeDashoffset: 0.12, opacity: 1 },
        { strokeDashoffset: -0.9, opacity: 1, offset: 0.92 },
        { strokeDashoffset: -1, opacity: 0 },
      ],
      { duration: 700, easing: "cubic-bezier(.4,0,.4,1)" },
    );
  }
  specimens.forEach((skill, i) => {
    skill.onpointerenter = () => send(i);
  });
  const historyRows = all("#experience .row");
  // Pinned elements report the current stick position in offsetTop. Measure
  // their descendants against the wrapper so resizing mid-scroll is stable.
  function naturalBox(node: HTMLElement) {
    const rect = box(node);
    const sheet = node.closest<HTMLElement>(".sheet");
    if (sheet) rect.top += box(sheet.parentElement!).top - box(sheet).top;
    return rect;
  }
  // Tabbing backwards can focus a link in a pinned panel that the next one covers.
  // The browser thinks it is in view, so bring it out.
  sheets.forEach((sheet) =>
    sheet.addEventListener("focusin", (event) => {
      const target = event.target as HTMLElement;
      if (!enabled || !target.matches(":focus-visible")) return;
      const row = specimens.indexOf(target);
      if (row >= 0 && skills.classList.contains("fan")) {
        const top = box(skills).top;
        const before = holds.slice(0, row).reduce((sum, hold) => sum + hold + crossing, holds[row]! / 2);
        window.scrollTo({ top: top + (before / length) * (box(credits).top - innerHeight - top), behavior: "instant" });
        return;
      }
      const next = sheet.parentElement!.nextElementSibling!.getBoundingClientRect().top;
      if (target.getBoundingClientRect().bottom <= next) return;
      window.scrollTo({ top: naturalBox(target).top - innerHeight / 2, behavior: "instant" });
    }),
  );
  let enabled = false;
  let scenes: ((scroll: number) => void)[] = [];
  const reset = new Set<HTMLElement>();

  function layout() {
    figure?.relabel();
    split();
    // Flying through a cable is the kind of movement that setting is there to prevent.
    const diving = enabled && !calm.matches;
    dive.enable(diving);
    const vh = window.innerHeight;
    const vw = document.documentElement.clientWidth;
    const rtl = document.dir === "rtl" ? -1 : 1;
    // Desktop turns downward scrolling into sideways travel, one pixel for one pixel.
    const across = enabled && wide.matches;
    projects.classList.toggle("across", across);
    // A phone's toolbar changes the height mid-scroll, and swapping layouts then would jump.
    // The panel is one small viewport tall, so that is the height that has to be enough.
    const small = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--small-height"));
    const setting = [vw, enabled, calm.matches].join();
    if (!touch.matches || setting !== decided)
      fan = enabled && roomy.matches && (vw > small || small >= 640) && !calm.matches;
    decided = setting;
    skills.classList.toggle("fan", fan);
    if (!fan) {
      skills.dataset.ground = "pair-1";
      featured = -1;
    }
    const run = across ? strip.scrollWidth - vw : 0;
    projects.style.height = across ? run + vh + "px" : "";
    const start = box(projects).top;
    stops = across ? chapters.map((_, i) => start + i * vw) : [];
    anchors.forEach((anchor, i) => {
      anchor.style.top = (stops[i] ?? box(chapters[i]!).top) - start + "px";
    });
    if (!enabled) return;
    // Rotating or narrowing the window can leave the sideways gallery mid-slide.
    if (!across)
      strip.style.removeProperty("transform");
    scenes = [];
    const foot = box(credits);
    const pageHeight = document.documentElement.scrollHeight;
    const last = Math.max(1, pageHeight - foot.top);
    // Clamp to scene boundaries so large scroll jumps still resolve the final frame.
    function track(from: number, to: number, render: (y: number) => void) {
      let previous = NaN;
      scenes.push((scroll) => {
        const y = Math.max(from, Math.min(to, scroll));
        if (previous !== y) render(y);
        previous = y;
      });
    }

    const way = diving ? dive.measure(vw, vh) : undefined;
    const drawCable = cable.measure(vw, vh, foot.top, pageHeight, way?.entered);
    track(0, pageHeight, drawCable);
    if (way) track(0, way.end, way.render);

    // Only a change of ground gets a curve. It flattens as the panel arrives,
    // while the page underneath drifts up and dims.
    const curve = (enter: number) => `50% 50% 0 0 / ${9 * enter}vw ${9 * enter}vw 0 0`;
    sheets.forEach((sheet) => {
      const origin = box(sheet.parentElement!).top;
      const exit = box(sheet.parentElement!.nextElementSibling as HTMLElement).top;
      reset.add(sheet);
      sheet.style.setProperty("--hold", Math.min(0, vh - sheet.offsetHeight) + "px");
      track(origin - vh, exit, (scroll) => {
        const leave = ease((scroll + vh - exit) / vh);
        sheet.style.translate = "0 " + -7 * leave + "svh";
        sheet.style.setProperty("--shade", String(0.52 * leave));
        sheet.style.borderRadius = curve(1 - ease((scroll + vh - origin) / vh));
      });
    });
    reset.add(credits);

    const sentence = naturalBox(statement);
    if (way) {
      // A section taller than the window waits where its sentence has the middle.
      const about = statement.closest<HTMLElement>(".sheet")!;
      const bar = el("header").offsetHeight;
      const lift = sentence.top - way.end - bar - (vh - bar - sentence.height) / 2;
      reset.add(about);
      about.style.setProperty("--hold", -Math.max(0, Math.min(about.offsetHeight - vh, lift)) + "px");
    }
    track(sentence.top - vh, way ? way.end + vh : sentence.top + sentence.height, (scroll) => {
      const read = way
        ? (scroll - way.end + vh * 0.15) / (vh * 0.65)
        : (scroll + vh * 0.72 - sentence.top) / (sentence.height + vh * 0.12);
      spoken.forEach((word, i) => word.classList.toggle("lit", i < read * spoken.length));
    });

    // The ground turns once a project is a little past the middle of the window.
    const turns = chapters.map((chapter, i) => (across ? stops[i]! - vw * 0.55 : box(chapter).top - vh * 0.55));
    reset.add(strip);
    let shown = -1;
    let place = -1;
    track(start - vh, start + projects.offsetHeight, (scroll) => {
      const turn = turns.filter((at) => scroll >= at).length;
      if (turn !== shown) {
        shown = turn;
        projects.dataset.ground = turn % 2 ? "olive" : "moss";
        grounds.forEach((ground, i) => ground.classList.toggle("lit", i < turn));
      }
      if (!across) return;
      const x = clamp((scroll - start) / Math.max(1, run)) * run;
      strip.style.transform = `translate3d(${-rtl * x}px,0,0)`;
      const next = Math.round(x / vw);
      if (next === place) return;
      place = next;
      count.textContent = `0${next + 1}/0${chapters.length}`;
      // Not disabled, which would drop keyboard focus at either end.
      previous!.setAttribute("aria-disabled", String(next === 0));
      following!.setAttribute("aria-disabled", String(next === chapters.length - 1));
    });
    // --p counts stops, 0 to 4. The packet waits at each one, then crosses to the next.
    const tripTop = box(trip).top;
    const tripRun = trip.offsetHeight - vh;
    reset.add(trip);
    campus.layout();
    track(tripTop - vh, tripTop + tripRun, (scroll) => {
      let left = clamp((scroll - tripTop) / tripRun) * shares;
      let stop = 0;
      while (stop < 4 && left >= waits[stop]! + 1) left -= waits[stop++]! + 1;
      const p = stop === 4 ? 4 : stop + ease(left - waits[stop]!);
      const work = stop < 2 ? 0 : stop > 2 ? 1 : clamp(left / waits[2]!);
      trip.style.setProperty("--p", p.toFixed(4));
      const near = Math.round(p);
      const text = `0${near + 1}/05 ${names[near]}`;
      if (sign.textContent !== text) sign.textContent = text;
      trip.style.setProperty("--q", ease((work - 0.42) / 0.16).toFixed(4));
      campus.render(p, work);
    });
    track(foot.top - vh, pageHeight, (scroll) => {
      credits.style.borderRadius = curve(1 - ease((scroll + vh - foot.top) / Math.min(vh, last)));
    });

    wipes(track, vh);
    const dates = historyRows.map((row) => naturalBox(row).top);
    track(dates[0]! - vh, dates.at(-1)!, (y) => {
      const current = Math.max(0, dates.filter((top) => top <= y + vh * 0.5).length - 1);
      historyRows.forEach((row, i) => row.classList.toggle("current", i === current));
    });
    if (fan) {
      const top = box(skills).top;
      const end = foot.top - vh;
      const k = Number(getComputedStyle(index).getPropertyValue("--k"));
      const name = specimens[0]!.querySelector("h3")!.offsetHeight;
      // The gap keeps the focus ring off the next name.
      const tall = Math.max(...specimens.map((skill) => skill.offsetHeight)) + small * 0.025;
      const low = (index.offsetHeight - tall) / 3;
      const scale = pairs[0]!.offsetWidth / 1200;
      const drop = index.offsetTop - bundle.offsetTop - bundle.offsetHeight / 2;
      // Above the list, the pairs open only as far as the room between it and the heading.
      const room = Math.min(1, (bundle.offsetHeight * 0.42) / (tipY[3]! * scale));
      track(top - vh, end, (scroll) => {
        let left = ((scroll - top) / (end - top)) * length;
        let stop = 0;
        while (stop < 3 && left >= holds[stop]! + crossing) left -= holds[stop++]! + crossing;
        const p = stop === 3 ? 3 : stop + ease((left - holds[stop]!) / crossing);
        const open = 0.35 + 0.65 * ease((scroll - top) / vh / 0.8 + 1);
        let y = 0;
        specimens.forEach((skill, i) => {
          const a = clamp(1 - Math.abs(p - i));
          const rest = Math.atan2(tipY[i]!, tipX);
          // Beside the list, each tip points at the middle of its own name.
          const height = drop + y + (name * (k + (1 - k) * a)) / 2;
          const reach = Math.hypot(tipX, tipY[i]!) * scale;
          const aim = vw < small ? rest * room : Math.asin(Math.max(-1, Math.min(1, height / reach)));
          skill.style.setProperty("--a", a.toFixed(4));
          skill.style.setProperty("--y", y.toFixed(2) + "px");
          pairs[i]!.style.setProperty("--a", a.toFixed(4));
          pairs[i]!.style.setProperty("--r", (aim * open - rest).toFixed(5) + "rad");
          y += low + (tall - low) * a;
        });
        const next = scroll < top - vh * 0.5 ? -1 : Math.round(p);
        if (next === featured) return;
        featured = next;
        specimens.forEach((skill, i) => skill.classList.toggle("current", i === next));
        skills.dataset.ground = `pair-${Math.max(0, next) + 1}`;
        if (next >= 0) send(next);
      });
    }
    draw();
  }
  function draw() {
    if (!enabled) return;
    const scroll = window.scrollY;
    scenes.forEach((scene) => scene(scroll));
  }
  function enable(value: boolean) {
    enabled = value;
    cable.enable(value);
    if (!value) dive.enable(false);
    if (value) figure ??= mountEncapsulation(shells, (layer) => layers[layer][document.dir === "rtl" ? 1 : 0]!);
    else {
      figure?.destroy();
      figure = undefined;
    }
    document.documentElement.classList.toggle("story", value);
    if (!value) {
      historyRows.forEach((row) => row.classList.remove("current"));
      projects.dataset.ground = "moss";
      document.querySelectorAll(".wipe").forEach((block) => block.remove());
      for (const node of reset) {
        for (const prop of [
          "translate",
          "transform",
          "--p",
          "--q",
          "--hold",
          "--shade",
          "border-radius",
        ])
          node.style.removeProperty(prop);
      }
      reset.clear();
      scenes = [];
    }
    layout();
  }
  const observer = new ResizeObserver(layout);
  observer.observe(el("main"));
  [strip, ...sheets].forEach((panel) => observer.observe(panel));
  addEventListener("resize", layout);
  calm.addEventListener("change", layout);
  document.fonts.ready.then(layout);
  return { draw, enable, layout, stops: () => stops, dropCable: cable.start, surge: cable.surge, eject: cable.eject, inside: cable.inside };
}
