/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const PLAYER = "vc-spotify-player";
const PANELS = ".panels_pog62O";
const MOUNTED = "gc-player-mounted";
const LISTS = ".sidebarList_pog62O, .wrapper_5dqHTG, .scroller_Bce46W";
const PANELS_HEIGHT = "--custom-app-panels-height";
const FOLD_TIME = 460;
const FOLD_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
const DISCORD_CATCHES_UP = 250;

let isCompact = false;
let save: (compact: boolean) => void;
let button: HTMLButtonElement | undefined;
let folding: Animation[] = [];
let lists: Animation[] = [];
let listsTimer = 0;

const root = () => document.documentElement;
const motionAllowed = () => root().classList.contains("full-motion") && !matchMedia("(prefers-reduced-motion: reduce)").matches;

function setLayout(compact: boolean) {
    root().toggleAttribute("data-gc-player-compact", compact);
}

function releaseLists() {
    clearTimeout(listsTimer);
    for (const animation of lists) animation.cancel();
    lists = [];
}

function endFold() {
    for (const animation of folding) {
        animation.onfinish = null;
        animation.cancel();
    }
    folding = [];
    document.querySelector(PANELS)?.removeAttribute("data-gc-folding");
    setLayout(isCompact);
    clearTimeout(listsTimer);
    listsTimer = window.setTimeout(releaseLists, DISCORD_CATCHES_UP);
}

// Discord restyles the whole sidebar whenever the panel's height changes, so the height
// changes once and the movement in between is transforms, opacity and a clip. The lists above
// take their bottom edge from that height, so they follow the clip with their own margin.
function prepareFold(panels: HTMLElement, player: HTMLElement) {
    releaseLists();
    const above: Element[] = [];
    for (const sibling of panels.children) {
        if (sibling.getBoundingClientRect().top < player.getBoundingClientRect().top) above.push(sibling);
    }
    const moving = [
        ...above,
        ...player.querySelectorAll("#vc-spotify-album-image, #vc-spotify-titles, #vc-spotify-titles > :nth-child(3), #vc-spotify-progress-bar, .vc-spotify-button, .gc-player-fold")
    ];

    // The titles clip their lines, so they move as one block that follows the song title.
    const measure = (element: Element) =>
        (element.id === "vc-spotify-titles" && element.firstElementChild || element).getBoundingClientRect();

    setLayout(false);
    const fullHeight = panels.getBoundingClientRect().height;
    const full = moving.map(measure);
    setLayout(true);
    const compactHeight = panels.getBoundingClientRect().height;
    const compact = moving.map(measure);
    setLayout(false);

    const timing: KeyframeAnimationOptions = { duration: FOLD_TIME, easing: FOLD_EASE, fill: "both" };
    const { borderTopLeftRadius: radius } = getComputedStyle(panels);
    const play = (element: Element, frames: Keyframe[], pseudoElement?: string) =>
        element.animate(isCompact ? frames : frames.reverse(), { ...timing, pseudoElement });
    const clip = (top: number) => ({ clipPath: `inset(${top}px 0 0 0 round ${radius})` });

    lists = Array.from(document.querySelectorAll(LISTS), list => {
        const style = getComputedStyle(list);
        const gap = parseFloat(style.marginBottom) - parseFloat(style.getPropertyValue(PANELS_HEIGHT));
        return play(list, [fullHeight, compactHeight].map(height => ({ marginBottom: `${height + gap}px` })));
    });

    panels.toggleAttribute("data-gc-folding", true);
    folding = [
        play(panels, [clip(0), clip(fullHeight - compactHeight)]),
        play(panels, [{ top: "-1px" }, { top: `${fullHeight - compactHeight - 1}px` }], "::after"),
        ...moving.map((element, i) => {
            if (!compact[i].height) return play(element, [{ opacity: 1 }, { opacity: 0 }]);
            const x = compact[i].left - full[i].left;
            const y = compact[i].top - full[i].top;
            const scale = element.id === "vc-spotify-album-image" ? compact[i].height / full[i].height : 1;
            return play(element, [
                { transformOrigin: "0 0", transform: "none" },
                { transformOrigin: "0 0", transform: `translate(${x}px, ${y}px) scale(${scale})` }
            ]);
        })
    ];
}

function labelButton() {
    button?.setAttribute("aria-expanded", String(!isCompact));
    button?.setAttribute("aria-label", isCompact ? "Expand player" : "Collapse player");
}

function toggle() {
    isCompact = !isCompact;
    labelButton();
    save(isCompact);

    if (folding.length) {
        for (const animation of [...folding, ...lists]) animation.reverse();
        return;
    }

    const player = document.getElementById(PLAYER);
    const panels = player?.closest<HTMLElement>(PANELS);
    if (!player || !panels || !motionAllowed()) return setLayout(isCompact);

    prepareFold(panels, player);
    folding[0].onfinish = endFold;
    if (isCompact) return;

    // Expanding changes the height up front. Wait out that restyle so it can't eat the first frames.
    const starting = folding;
    for (const animation of [...folding, ...lists]) animation.pause();
    requestAnimationFrame(() => requestAnimationFrame(() => {
        if (folding === starting) for (const animation of [...folding, ...lists]) animation.play();
    }));
}

function onClick(event: MouseEvent) {
    const target = event.target as Element;
    const onCover = isCompact && target.matches("#vc-spotify-info-wrapper > #vc-spotify-album-image");
    if (!onCover && !target.closest(".gc-player-fold")) return;
    event.stopPropagation();
    toggle();
}

function attach() {
    const player = document.getElementById(PLAYER);
    if (!player || button?.parentElement === player) return;
    endFold();
    button?.remove();
    button = document.createElement("button");
    button.type = "button";
    button.className = "gc-player-fold";
    labelButton();
    player.append(button);
    player.addEventListener("click", onClick, true);
}

function onAnimationStart({ animationName }: AnimationEvent) {
    if (animationName === MOUNTED) attach();
}

export function start(compact: boolean, saveCompact: (compact: boolean) => void) {
    isCompact = compact;
    save = saveCompact;
    setLayout(compact);
    document.addEventListener("animationstart", onAnimationStart, true);
    attach();
}

export function stop() {
    document.removeEventListener("animationstart", onAnimationStart, true);
    document.getElementById(PLAYER)?.removeEventListener("click", onClick, true);
    endFold();
    releaseLists();
    setLayout(false);
    button?.remove();
    button = undefined;
}
