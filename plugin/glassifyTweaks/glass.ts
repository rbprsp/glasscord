/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const MENU = "menu_M3qk4j";
const COMPOSER = ".form_z_gUBg .channelTextArea_2x8-Qn";
const SCROLLER = ".scroller_8AE1Qq";
const LIT = [
    COMPOSER, `.${MENU}`, ".contentWrapper_58b0l2", ".secondary_F7qvhY", ".attachButton_2x8-Qn",
    ".toolbar_ybUK7Z .clickable_ybUK7Z", ".buttons_g6VwXp .button_Y-8oZW"
].join();

const SVG = "http://www.w3.org/2000/svg";
const MORPH_TIME = 420;
const SETTLE = "cubic-bezier(0.22, 1, 0.36, 1)";
const root = () => document.documentElement;
const menus = document.getElementsByClassName(MENU) as HTMLCollectionOf<HTMLElement>;

let filters: SVGSVGElement | undefined;
let stopping: AbortController | undefined;
let composer: HTMLElement | null = null;

const motionAllowed = () => root().classList.contains("full-motion") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const transparencyAllowed = () => !matchMedia("(prefers-reduced-transparency: reduce)").matches;

const LENS_CACHE = 8;
const dataUri = (width: number, height: number, body: string) =>
    "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="${SVG}" width="${width}" height="${height}">${body}</svg>`);

function edgeMap(width: number, height: number, bezel: number) {
    const gradient = (id: string, size: number, vertical: boolean, color: (v: number) => string) => {
        const at = bezel / size;
        const stops = [[0, 255], [at * 0.35, 190], [at * 0.7, 143], [at, 128], [1 - at, 128], [1 - at * 0.7, 113], [1 - at * 0.35, 66], [1, 0]];
        return `<linearGradient id="${id}" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops.map(([o, v]) => `<stop offset="${o}" stop-color="${color(v)}"/>`).join("")}</linearGradient>`;
    };
    const rect = `width="${width}" height="${height}"`;
    return dataUri(width, height,
        `<defs>${gradient("x", width, false, v => `rgb(${v},0,0)`)}${gradient("y", height, true, v => `rgb(0,0,${v})`)}</defs>` +
        `<rect ${rect} fill="url(#x)"/><rect ${rect} fill="url(#y)" style="mix-blend-mode:screen"/>`);
}

const centerMask = (width: number, height: number, radius: number, bezel: number) => dataUri(width, height,
    `<filter id="b" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="${bezel / 3}"/></filter>` +
    `<rect x="${bezel * 0.7}" y="${bezel * 0.7}" width="${width - bezel * 1.4}" height="${height - bezel * 1.4}" rx="${Math.max(radius - bezel * 0.7, 2)}" filter="url(#b)"/>`);

async function toBitmap(src: string, width: number, height: number) {
    const image = Object.assign(new Image(), { src });
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return canvas.toDataURL();
}

const lensId = (width: number, height: number) => `gc-lens-${width}-${height}`;

function applyLens(element: HTMLElement, width: number, height: number) {
    const filter = filters?.querySelector(`#${lensId(width, height)}`);
    if (!filter || !transparencyAllowed()) return false;

    element.style.setProperty("--gc-lens", `url("#${filter.id}")`);
    element.dataset.gcLens = "";
    return true;
}

async function buildLens(element: HTMLElement) {
    if (!filters || !transparencyAllowed()) return;

    const width = element.offsetWidth;
    const height = element.offsetHeight;
    if (!width || !height || applyLens(element, width, height)) return;

    const radius = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, height / 2);
    const bezel = Math.min(18, height / 3);
    const map = edgeMap(width, height, bezel);
    const mask = centerMask(width, height, radius, bezel);

    const [mapImage, maskImage] = await Promise.all([map, mask].map(src => toBitmap(src, width, height)));
    if (!filters || !element.isConnected) return;

    const area = `x="0" y="0" width="${width}" height="${height}"`;
    const filter = document.createElementNS(SVG, "filter");
    filter.id = lensId(width, height);
    for (const [name, value] of Object.entries({ x: 0, y: 0, width, height, filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" }))
        filter.setAttribute(name, String(value));
    filter.innerHTML = `
        <feImage href="${mapImage}" ${area} preserveAspectRatio="none" result="map"/>
        <feImage href="${maskImage}" ${area} preserveAspectRatio="none" result="mask"/>
        <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="clear"/>
        <feDisplacementMap in="clear" in2="map" scale="${bezel * 3}" xChannelSelector="R" yChannelSelector="B" result="bent"/>
        <feGaussianBlur in="SourceGraphic" stdDeviation="20" result="frost"/>
        <feColorMatrix in="frost" type="saturate" values="1.7" result="rich"/>
        <feFlood style="flood-color: light-dark(#fff, #000); flood-opacity: 0.64" result="tint"/>
        <feMerge result="dim"><feMergeNode in="rich"/><feMergeNode in="tint"/></feMerge>
        <feComposite in="dim" in2="mask" operator="in" result="center"/>
        <feMerge><feMergeNode in="bent"/><feMergeNode in="center"/></feMerge>`;
    filters.append(filter);
    if (filters.childElementCount > LENS_CACHE)
        [...filters.children].find(f => !composer?.style.getPropertyValue("--gc-lens").includes(`#${f.id}"`))?.remove();
    applyLens(element, width, height);
}

function dropLens(element: HTMLElement) {
    element.style.removeProperty("--gc-lens");
    delete element.dataset.gcLens;
}

let resizeTimer = 0;
const composerSize = new ResizeObserver(([{ borderBoxSize: [size] }]) => {
    if (!composer) return;
    clearTimeout(resizeTimer);
    if (applyLens(composer, Math.round(size.inlineSize), Math.round(size.blockSize))) return;

    dropLens(composer);
    resizeTimer = window.setTimeout(() => composer && buildLens(composer), 120);
});

export function watchComposer() {
    const next = document.querySelector<HTMLElement>(COMPOSER);
    if (next === composer) return;
    composerSize.disconnect();
    composer = next;
    if (composer) composerSize.observe(composer);
}

let lit: HTMLElement | null = null;
let pointer: PointerEvent | undefined;
let frame = 0;

function dimLight(element: HTMLElement) {
    element.dataset.gcLit = "off";
    setTimeout(() => {
        if (element.dataset.gcLit !== "off") return;
        delete element.dataset.gcLit;
        element.style.removeProperty("--gc-px");
        element.style.removeProperty("--gc-py");
    }, 320);
}

function followPointer() {
    frame = 0;
    if (menus.length && !(origin && performance.now() < origin.until)) checkMenus(false);

    const next = (pointer!.target as Element | null)?.closest?.<HTMLElement>(LIT) ?? null;
    if (next !== lit) {
        if (lit) dimLight(lit);
        lit = next;
    }
    if (!lit) return;

    const box = lit.getBoundingClientRect();
    lit.style.setProperty("--gc-px", `${Math.round(pointer!.clientX - box.x)}px`);
    lit.style.setProperty("--gc-py", `${Math.round(pointer!.clientY - box.y)}px`);
    if (lit.dataset.gcLit !== "on") lit.dataset.gcLit = "on";
}

function onPointerMove(event: PointerEvent) {
    pointer = event;
    frame ||= requestAnimationFrame(followPointer);
}

type Box = Pick<DOMRect, "x" | "y" | "width" | "height">;
const seen = new WeakSet<Element>();
let origin: { box: Box; radius: number; until: number; } | undefined;

function morph(menu: HTMLElement, from: NonNullable<typeof origin>) {
    const wrapper = menu.closest<HTMLElement>(".scale_98D4cN");
    if (wrapper) wrapper.dataset.gcMorph = "";
    menu.dataset.gcMorph = "";

    const to = menu.getBoundingClientRect();
    const radius = getComputedStyle(menu).borderTopLeftRadius;
    const width = Math.min(from.box.width, to.width);
    const height = Math.min(from.box.height, to.height);

    const centerX = from.box.x + from.box.width / 2;
    const centerY = from.box.y + from.box.height / 2;
    const left = Math.min(Math.max(centerX - to.x - width / 2, 0), to.width - width);
    const top = Math.min(Math.max(centerY - to.y - height / 2, 0), to.height - height);
    const x = centerX - (to.x + left + width / 2);
    const y = centerY - (to.y + top + height / 2);

    menu.animate([
        {
            translate: `${x}px ${y}px`,
            clipPath: `inset(${top}px ${to.width - left - width}px ${to.height - top - height}px ${left}px round ${from.radius}px)`
        },
        { translate: "0 0", clipPath: `inset(0px 0px 0px 0px round ${radius})` }
    ], { duration: MORPH_TIME, easing: SETTLE });

    for (const child of menu.children)
        child.animate({ opacity: [0, 1] }, { duration: 200, delay: 50, easing: "ease-out", fill: "backwards" });
}

function checkMenus(opened: boolean) {
    let found: HTMLElement | undefined;
    for (const menu of menus) {
        if (seen.has(menu)) continue;
        seen.add(menu);
        found = menu;
        if (opened && origin && motionAllowed()) morph(menu, origin);
    }
    return found;
}

function waitForMenu(lifted?: HTMLElement) {
    const look = () => {
        if (!origin) return;
        const menu = checkMenus(true);
        if (menu) {
            origin = undefined;
            if (lifted) lift(lifted, menu);
        } else if (performance.now() < origin.until) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
}

function onClick(event: MouseEvent) {
    const button = (event.target as Element | null)?.closest?.("button, [role=button], [aria-haspopup]");
    if (!button || !event.detail) return;
    const box = button.getBoundingClientRect();
    const radius = Math.min(parseFloat(getComputedStyle(button).borderTopLeftRadius) || 8, box.height / 2);
    origin = { box, radius, until: performance.now() + 400 };
    waitForMenu();
}

function onContextMenu(event: MouseEvent) {
    origin = { box: { x: event.clientX - 12, y: event.clientY - 12, width: 24, height: 24 }, radius: 12, until: performance.now() + 600 };
    waitForMenu((event.target as Element | null)?.closest?.<HTMLElement>("li[id^=chat-messages]") ?? undefined);
}

let lower: (() => void) | undefined;

function lift(message: HTMLElement, menu: HTMLElement) {
    lower?.();
    const wrapper = message.closest<HTMLElement>(".messagesWrapper_8AE1Qq");
    if (!wrapper) return;

    message.dataset.gcLifted = "on";
    wrapper.dataset.gcDim = "";

    const closed = new MutationObserver(() => menu.isConnected || lower?.());
    for (let parent = menu.parentNode; parent; parent = parent.parentNode)
        closed.observe(parent, { childList: true });

    lower = () => {
        lower = undefined;
        closed.disconnect();
        delete wrapper.dataset.gcDim;
        message.dataset.gcLifted = "off";
        setTimeout(() => message.dataset.gcLifted === "off" && delete message.dataset.gcLifted, 260);
    };
}

let travelled = 0;

function onWheel(event: WheelEvent) {
    if (event.ctrlKey || !event.deltaY) return;
    const scroller = (event.target as Element | null)?.closest?.(SCROLLER);
    if (!scroller) return;

    travelled = Math.sign(travelled) === Math.sign(event.deltaY) ? travelled + event.deltaY : event.deltaY;
    const compact = "gcCompact" in root().dataset;
    if (!compact && travelled < -80 && scroller.scrollTop > 0) root().dataset.gcCompact = "";
    else if (compact && travelled > 80) expandHeader();
}

export function expandHeader() {
    travelled = 0;
    delete root().dataset.gcCompact;
}

export function popReaction(messageId: string, emoji: { id?: string | null; name: string; }) {
    if (!motionAllowed()) return;
    const row = document.getElementById(`message-reactions-${messageId}`);
    const image = row && [...row.querySelectorAll<HTMLElement>("img")].find(e =>
        emoji.id ? e.dataset.id === emoji.id || (e as HTMLImageElement).src.includes(emoji.id) : e.dataset.name === emoji.name || (e as HTMLImageElement).alt === emoji.name);
    const pill = image?.closest<HTMLElement>(".reaction_MmKct8, .reaction_UNkajC");
    if (!image || !pill) return;

    const spring = getComputedStyle(root()).getPropertyValue("--gc-spring").trim() || SETTLE;
    pill.animate({ scale: [0.7, 1] }, { duration: 420, easing: spring });
    image.animate([{ scale: 0.4, rotate: "-18deg" }, { scale: 1, rotate: "0deg" }], { duration: 560, easing: spring });
}

export function start() {
    filters = document.createElementNS(SVG, "svg");
    filters.setAttribute("aria-hidden", "true");
    filters.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
    document.body.append(filters);

    stopping = new AbortController();
    const options = { capture: true, passive: true, signal: stopping.signal };
    document.addEventListener("pointermove", onPointerMove, options);
    document.addEventListener("click", onClick, options);
    document.addEventListener("contextmenu", onContextMenu, options);
    document.addEventListener("wheel", onWheel, options);
    watchComposer();
}

export function stop() {
    stopping?.abort();
    cancelAnimationFrame(frame);
    clearTimeout(resizeTimer);
    frame = 0;
    lower?.();
    expandHeader();
    composerSize.disconnect();
    composer = lit = null;
    origin = undefined;
    document.querySelectorAll<HTMLElement>("[data-gc-lens]").forEach(dropLens);
    document.querySelectorAll<HTMLElement>("[data-gc-lit]").forEach(dimLight);
    filters?.remove();
    filters = undefined;
}
