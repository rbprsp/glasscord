/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const GLASS = [
    ".sidebarList_pog62O", ".page_pog62O", ".panels_pog62O", ".membersWrap_86es0b",
    ".channelTextArea_2x8-Qn", ".searchBar_uNafB1", ".container_0PLWhS", ".content_tqapBM .interactiveSelected_zln_tS", ".folderGroupBackground_RTMSuZ",
    ".secondary_F7qvhY", ".icon-only_F7qvhY", ".active_xyJHva.item_xyJHva", ".topPill_6zZYhF .selected_6zZYhF.item_6zZYhF",
    ".toolbar_ybUK7Z .clickable_ybUK7Z", ".attachButton_2x8-Qn", ".buttons_2x8-Qn",
    ".reaction_MmKct8", ".reaction_UNkajC", ".embedFull_XyW1ZT", ".wrapper_hqZPsU",
    ".menu_M3qk4j", ".contentWrapper_58b0l2", ".user-profile-popout", ".root__KoJTP", ".modal__F9ieB"
].join(",");

const HEADER = 49;
const SWEEP_TIME = 3500;
const FADE_TIME = 3000;

let layer: HTMLElement | undefined;

function roundness(element: Element) {
    const list = element.matches(".interactiveSelected_zln_tS") && element.closest(".content_tqapBM");
    const own = list ? getComputedStyle(list, "::before") : getComputedStyle(element);
    return own.borderRadius !== "0px" ? own.borderRadius : getComputedStyle(element, "::after").borderRadius;
}

function visible(element: Element, { x, y, width, height }: DOMRect) {
    if (width < 8 || height < 8) return false;
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    return !!top && (element.contains(top) || top.contains(element));
}

function copyEdges() {
    const edges = document.createElement("div");
    edges.className = "gc-glow-edges";
    for (const element of document.querySelectorAll(GLASS)) {
        const box = element.getBoundingClientRect();
        if (!visible(element, box) || element.matches(".wrapper_hqZPsU .wrapper_hqZPsU")) continue;
        const edge = document.createElement("div");
        edge.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`;
        edge.style.borderRadius = roundness(element);
        const messages = element.closest(".messagesWrapper_8AE1Qq")?.getBoundingClientRect();
        if (messages) edge.style.clipPath = `inset(${Math.max(messages.top + HEADER - box.top, -8)}px -8px -8px)`;
        edges.append(edge);
    }
    return edges;
}

export function glow() {
    stop();
    const next = layer = document.createElement("div");
    next.className = "gc-glow";
    const edges = copyEdges();
    document.documentElement.setAttribute("data-gc-beat", "");

    let animation: Animation;
    if (document.documentElement.classList.contains("full-motion") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const line = document.createElement("div");
        line.className = "gc-glow-line";
        line.append(edges);
        next.append(line);
        document.body.append(next);

        const { innerWidth: width, innerHeight: height } = window;
        const at = (place: number) => `translate(${place * width}px, ${place * height}px)`;
        const options = { duration: SWEEP_TIME, easing: "cubic-bezier(0.4, 0.15, 0.7, 0.9)" };
        animation = line.animate({ transform: [at(-1.06), at(0.3)] }, options);
        edges.animate({ transform: [at(1.06), at(-0.3)] }, options);
    } else {
        next.append(edges);
        document.body.append(next);
        animation = next.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.2, 0.6, 1] }, FADE_TIME);
    }
    animation.onfinish = () => next === layer && stop();
}

export function stop() {
    layer?.remove();
    layer = undefined;
    document.documentElement.removeAttribute("data-gc-beat");
}
