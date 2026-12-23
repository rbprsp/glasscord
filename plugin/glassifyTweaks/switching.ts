/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { findStoreLazy } from "@webpack";
import { ChannelStore, GuildStore, MessageActions, MessageStore, PermissionsBits, PermissionStore, SelectedChannelStore, SelectedGuildStore } from "@webpack/common";

const SortedGuildStore = findStoreLazy("SortedGuildStore");

const MESSAGES = ".messagesWrapper_8AE1Qq";
const SERVER_LIST = ".container_H5ozaj";
const DM_LIST = ".privateChannels_u88IQl";
const FRIENDS = ".container_zrUwGA";

let lastGuild: string | null = null;
let lastChannel: string | null = null;
let loadingChannel: string | null = null;
let arrival: MutationObserver | undefined;
let holdFrame = 0;

const BUSY_FRAME = 50;
const CALM_FRAMES = 2;
const LONGEST_HOLD = 700;
const LONG_WAIT = 400;
const SWITCH_TIMEOUT = 250;

const motionAllowed = () => document.documentElement.classList.contains("full-motion");

const guildIndex = (id: string | null) => id ? SortedGuildStore.getFlattenedGuildIds().indexOf(id) : -1;

const channelRow = (id: string | null) => id && document.querySelector(
    `[data-list-item-id="channels___${id}"], [data-list-item-id^="private-channels"][data-list-item-id$="___${id}"]`
);

function movesUp(guild: string | null, channel: string | null) {
    if (guild !== lastGuild) return guildIndex(guild) < guildIndex(lastGuild);

    if (!channel || !lastChannel) return !channel;

    const from = channelRow(lastChannel);
    const to = channelRow(channel);
    return !!from && !!to && !!(from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_PRECEDING);
}

let leaving: Animation[] = [];
let returnTimer = 0;

function leave(selector: string, distance: number) {
    const animation = document.querySelector(selector)?.animate([
        { opacity: 1, translate: "0 0" },
        { opacity: 0.3, translate: `0 ${distance}px` }
    ], { duration: 140, easing: "ease-in-out", fill: "forwards" });
    if (animation) leaving.push(animation);
}

function comeBack() {
    clearTimeout(returnTimer);
    for (const animation of leaving) {
        if ((animation.effect as KeyframeEffect).target?.isConnected) animation.reverse();
        else animation.cancel();
    }
    leaving = [];
}

function onPointerEnd() {
    if (!leaving.length) return;
    clearTimeout(returnTimer);
    returnTimer = window.setTimeout(comeBack, SWITCH_TIMEOUT);
}

function destination(target: EventTarget | null) {
    const id = (target as Element | null)?.closest?.<HTMLElement>("[data-list-item-id]")?.dataset.listItemId;
    if (!id) return null;

    const key = id.slice(id.lastIndexOf("___") + 3);
    if (id.startsWith("guildsnav___")) {
        const guild = key === "home" ? null : key;
        if (guild === lastGuild || (guild && !GuildStore.getGuild(guild))) return null;
        return { guild, channel: null };
    }

    if (!id.startsWith("channels___") && !id.startsWith("private-channels")) return null;

    const channel = ChannelStore.getChannel(key);
    if (!channel || channel.id === lastChannel || channel.isGuildVocal() || channel.isCategory()) return null;
    return { guild: lastGuild, channel: channel.id };
}

function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;

    const to = destination(event.target);
    if (!to) return;

    preload(to);
    if (!motionAllowed()) return;

    comeBack();
    const distance = movesUp(to.guild, to.channel) ? 8 : -8;
    leave(MESSAGES, distance);
    leave(FRIENDS, distance);
    if (to.guild !== lastGuild) {
        leave(SERVER_LIST, distance);
        leave(DM_LIST, distance);
    }
}

function stopWaiting() {
    arrival?.disconnect();
    arrival = undefined;
    loadingChannel = null;
}

const REST_TIME = 70;
const RETRY_AFTER = 60_000;
const preloaded = new Map<string, number>();
let restTimer = 0;
let restingOn: Element | null = null;
let preloading = false;

async function preload(to: ReturnType<typeof destination>) {
    const id = to && (to.channel ?? (to.guild ? SelectedChannelStore.getChannelId(to.guild) : null));
    const channel = id ? ChannelStore.getChannel(id) : null;
    if (!id || !channel || preloading || channel.isNSFW() || channel.isForumLikeChannel() || channel.isGuildVocal()) return;
    if (Date.now() - (preloaded.get(id) ?? 0) < RETRY_AFTER) return;

    const messages = MessageStore.getMessages(id);
    if (messages?.ready || messages?.loadingMore) return;
    if (channel.guild_id && !(PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel) && PermissionStore.can(PermissionsBits.READ_MESSAGE_HISTORY, channel))) return;

    preloaded.set(id, Date.now());
    preloading = true;
    try {
        await MessageActions.fetchMessages({ channelId: id, limit: 50, isPreload: true });
    } catch {
    } finally {
        preloading = false;
    }
}

function onPointerOver({ target }: PointerEvent) {
    const row = (target as Element | null)?.closest?.("[data-list-item-id]") ?? null;
    if (row === restingOn) return;
    restingOn = row;
    clearTimeout(restTimer);
    if (row) restTimer = window.setTimeout(() => preload(destination(row)), REST_TIME);
}

function release() {
    cancelAnimationFrame(holdFrame);
    delete document.documentElement.dataset.switchHold;
    comeBack();
}

function hold() {
    cancelAnimationFrame(holdFrame);
    const { dataset } = document.documentElement;
    dataset.switchHold = "";
    delete dataset.switchLate;

    const selected = performance.now();
    let last = selected;
    let firstFrame = 0;
    let calmFrames = 0;

    const check = () => {
        const now = performance.now();
        firstFrame ||= now;
        calmFrames = loadingChannel || now - last > BUSY_FRAME ? 0 : calmFrames + 1;
        last = now;

        if (calmFrames < CALM_FRAMES && now - firstFrame < LONGEST_HOLD) {
            holdFrame = requestAnimationFrame(check);
            return;
        }
        if (now - selected > LONG_WAIT) dataset.switchLate = "";
        release();
    };
    holdFrame = requestAnimationFrame(check);
}

export function start() {
    lastGuild = SelectedGuildStore.getGuildId() ?? null;
    lastChannel = SelectedChannelStore.getChannelId() ?? null;
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    document.addEventListener("pointerup", onPointerEnd, { capture: true, passive: true });
    document.addEventListener("pointercancel", onPointerEnd, { capture: true, passive: true });
    document.addEventListener("pointerover", onPointerOver, { capture: true, passive: true });
}

export function stop() {
    document.removeEventListener("pointerdown", onPointerDown, { capture: true });
    document.removeEventListener("pointerup", onPointerEnd, { capture: true });
    document.removeEventListener("pointercancel", onPointerEnd, { capture: true });
    document.removeEventListener("pointerover", onPointerOver, { capture: true });
    clearTimeout(restTimer);
    restingOn = null;
    preloaded.clear();
    stopWaiting();
    release();
    delete document.documentElement.dataset.switch;
    delete document.documentElement.dataset.switchLate;
}

export function channelSelected(guildId: string | null | undefined, channelId: string | null | undefined) {
    const guild = guildId && guildId !== "@me" ? guildId : null;
    const channel = channelId ?? null;
    if (guild === lastGuild && channel === lastChannel) return;

    stopWaiting();
    clearTimeout(returnTimer);

    if (motionAllowed()) {
        document.documentElement.dataset.switch = movesUp(guild, channel) ? "up" : "down";
        if (channel && !MessageStore.getMessages(channel)?.ready) loadingChannel = channel;
        hold();
    }

    lastGuild = guild;
    lastChannel = channel;
}

export function messagesLoaded(channelId: string) {
    if (channelId !== loadingChannel) return;
    stopWaiting();

    const list = document.querySelector(`${MESSAGES} ol`);
    if (!list) return;

    loadingChannel = channelId;
    arrival = new MutationObserver(() => {
        stopWaiting();
        if ("switchHold" in document.documentElement.dataset) return;
        list.closest(MESSAGES)?.firstElementChild?.animate({ opacity: [0, 1] }, { duration: 180, easing: "ease-out" });
    });
    arrival.observe(list, { childList: true });
}
