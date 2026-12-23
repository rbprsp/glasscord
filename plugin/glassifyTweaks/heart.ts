/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PresenceStore, UserStore, VoiceStateStore } from "@webpack/common";

import { HEART } from "./config";
import { glow, stop as stopGlow } from "./glow";
import * as relay from "./relay";

const ACTIVE_TIME = 10 * 60_000;

let activeUntil = 0;
let wasOnline = false;
let relayed = false;
let relayTimer = 0;
let timer = 0;
let lastBeat = 0;
let tipStyle: HTMLStyleElement | undefined;

function partner() {
    const me = UserStore.getCurrentUser()?.id;
    return HEART.people.includes(me) ? HEART.people.find(id => id !== me) : undefined;
}

function update() {
    const other = partner();
    const online = !!other && PresenceStore.getStatus(other) !== "offline";
    if (wasOnline && !online) activeUntil = 0;
    wasOnline = online;

    const inCall = !!other && !!VoiceStateStore.getVoiceStateForUser(other)?.channelId;
    const there = online || inCall || relayed || !!other && Date.now() < activeUntil;
    const root = document.documentElement;
    root.toggleAttribute("data-gc-together", there);
    if (!there) return;

    const user = UserStore.getUser(other!);
    const tip = `${user?.globalName ?? user?.username ?? "Your partner"} ${inCall ? "is in a call" : online ? "is online" : relayed ? "is here, but Invisible" : "was just here"}`;
    const text = tip.replace(/[^\p{L}\p{N} ]/gu, char => `\\${char.codePointAt(0)!.toString(16)} `);
    const css = `:root { --gc-heart-tip: "${text}"; }`;
    if (tipStyle && tipStyle.textContent !== css) tipStyle.textContent = css;
}

export function active(userId: string | undefined) {
    if (!userId || userId !== partner()) return;
    activeUntil = Date.now() + ACTIVE_TIME;
    clearTimeout(timer);
    timer = window.setTimeout(update, ACTIVE_TIME + 100);
    update();
}

export function connectRelay(key: string, share: boolean) {
    clearTimeout(relayTimer);
    relay.disconnect();
    relayed = false;
    update();
    if (!HEART.relay || !key.trim()) return;

    relayTimer = window.setTimeout(() => {
        if (!partner()) return;
        relay.connect({ id: UserStore.getCurrentUser().id, key: key.trim(), share }, {
            changed(here) {
                relayed = here;
                update();
            },
            beat: glow
        });
    }, 1000);
}

function onClick({ target }: MouseEvent) {
    if (!document.documentElement.hasAttribute("data-gc-together") || !(target as Element | null)?.matches?.(".leading_3zSH5d")) return;
    if (Date.now() - lastBeat < 1000) return;
    lastBeat = Date.now();
    glow();
    relay.sendBeat();
}

export function start() {
    document.addEventListener("click", onClick, true);
    tipStyle = document.createElement("style");
    document.head.append(tipStyle);
    PresenceStore.addChangeListener(update);
    VoiceStateStore.addChangeListener(update);
    update();
}

export function stop() {
    document.removeEventListener("click", onClick, true);
    stopGlow();
    PresenceStore.removeChangeListener(update);
    VoiceStateStore.removeChangeListener(update);
    clearTimeout(timer);
    clearTimeout(relayTimer);
    relay.disconnect();
    relayed = false;
    activeUntil = 0;
    wasOnline = false;
    document.documentElement.removeAttribute("data-gc-together");
    tipStyle?.remove();
    tipStyle = undefined;
}
