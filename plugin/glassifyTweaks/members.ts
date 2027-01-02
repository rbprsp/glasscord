/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface Size {
    width: number;
    compact: boolean;
}

export const DEFAULT_WIDTH = 264;
export const COMPACT_HEADING = 13;

const PANEL = ".container_86es0b";
const MIN_WIDTH = 180;
const MAX_WIDTH = 480;
const COMPACT_WIDTH = 64;
const COMPACT_BELOW = 130;
const HANDLE_REACH = 6;
const DRAG_START = 3;
const DRAG_EASE = 30;
const SNAP_EASE = 70;
const SNAP_TIME = 300;
const WIDTH = "--gc-members-width";

let read: () => Size;
let save: (size: Size) => void;
let drag: { panel: HTMLElement; pointer: number; x: number; width: number; size?: Size; } | undefined;

let target = 0;
let current = 0;
let frame = 0;
let lastFrame = 0;
let snapUntil = 0;
let widthStyle: HTMLStyleElement | undefined;

const root = () => document.documentElement;
const findPanel = () => document.querySelector<HTMLElement>(PANEL);
const motionAllowed = () => root().classList.contains("full-motion") && !matchMedia("(prefers-reduced-motion: reduce)").matches;

function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    current = target;
    if (drag) {
        drag.panel.style.setProperty(WIDTH, `${target}px`);
        return;
    }
    if (widthStyle) widthStyle.textContent = `${PANEL} { ${WIDTH}: ${target}px; }`;
    findPanel()?.style.removeProperty(WIDTH);
}

function step(now: number) {
    const panel = findPanel();
    const ease = drag && now > snapUntil ? DRAG_EASE : SNAP_EASE;
    current += (target - current) * (1 - Math.exp(-Math.min(now - lastFrame, 50) / ease));
    lastFrame = now;
    if (!panel || Math.abs(target - current) < 0.5) return settle();
    panel.style.setProperty(WIDTH, `${current.toFixed(1)}px`);
    frame = requestAnimationFrame(step);
}

export function show({ width, compact }: Size) {
    const mode = compact ? "compact" : "full";
    if (root().dataset.gcMembers !== mode) {
        root().dataset.gcMembers = mode;
        snapUntil = performance.now() + SNAP_TIME;
    }
    target = compact ? COMPACT_WIDTH : width;
    if (!current || !motionAllowed()) return settle();
    if (frame) return;
    lastFrame = performance.now();
    frame = requestAnimationFrame(step);
}

function handleAt({ target, clientX }: MouseEvent) {
    const panel = target as HTMLElement | null;
    if (!panel?.matches?.(PANEL)) return;
    return clientX <= panel.getBoundingClientRect().left + HANDLE_REACH ? panel : undefined;
}

function onDown(event: PointerEvent) {
    const panel = event.button === 0 && handleAt(event);
    if (!panel) return;
    drag = { panel, pointer: event.pointerId, x: event.clientX, width: panel.firstElementChild!.getBoundingClientRect().width };
    panel.setPointerCapture(event.pointerId);
    root().toggleAttribute("data-gc-resizing", true);
}

function onMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const moved = drag.x - event.clientX;
    if (!drag.size && Math.abs(moved) < DRAG_START) return;
    const width = drag.width + moved;
    const compact = width < COMPACT_BELOW;
    drag.size = {
        width: compact ? read().width : Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width))),
        compact
    };
    if (compact === read().compact) show(drag.size);
    else save(drag.size);
}

function onEnd(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { size } = drag;
    endDrag();
    if (size) save(size);
    if (!frame) settle();
}

function endDrag() {
    if (drag?.panel.hasPointerCapture(drag.pointer)) drag.panel.releasePointerCapture(drag.pointer);
    drag = undefined;
    root().removeAttribute("data-gc-resizing");
}

function onDoubleClick(event: MouseEvent) {
    if (!handleAt(event)) return;
    const { width, compact } = read();
    save({ width, compact: !compact });
}

export function start(readSize: () => Size, saveSize: (size: Size) => void) {
    read = readSize;
    save = saveSize;
    widthStyle = document.createElement("style");
    document.head.append(widthStyle);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerup", onEnd, true);
    document.addEventListener("pointercancel", onEnd, true);
    document.addEventListener("dblclick", onDoubleClick, true);
    show(read());
}

export function stop() {
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("pointermove", onMove, true);
    document.removeEventListener("pointerup", onEnd, true);
    document.removeEventListener("pointercancel", onEnd, true);
    document.removeEventListener("dblclick", onDoubleClick, true);
    endDrag();
    cancelAnimationFrame(frame);
    frame = current = 0;
    root().removeAttribute("data-gc-members");
    widthStyle?.remove();
    widthStyle = undefined;
    findPanel()?.style.removeProperty(WIDTH);
}
