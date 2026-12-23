/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { HEART } from "./config";

const FIRST_RETRY = 5_000;
const LAST_RETRY = 60_000;

export interface Login {
    id: string;
    key: string;
    share: boolean;
}

let socket: WebSocket | undefined;
let timer = 0;
let retry = FIRST_RETRY;

export interface Events {
    changed(here: boolean): void;
    beat(): void;
}

export function connect(login: Login, events: Events) {
    disconnect();
    const current = socket = new WebSocket(HEART.relay);
    current.onopen = () => current.send(JSON.stringify({ ...login, beats: true }));
    current.onmessage = ({ data }) => {
        if (current !== socket) return;
        retry = FIRST_RETRY;
        if (data === "ping") current.send("pong");
        else if (data === "beat") events.beat();
        else events.changed(data === "here");
    };
    current.onclose = ({ code }) => {
        if (current !== socket) return;
        events.changed(false);
        if (code === 4003) return;
        timer = window.setTimeout(connect, retry, login, events);
        retry = Math.min(retry * 2, LAST_RETRY);
    };
}

export function sendBeat() {
    if (socket?.readyState === WebSocket.OPEN) socket.send("beat");
}

export function disconnect() {
    clearTimeout(timer);
    const old = socket;
    socket = undefined;
    old?.close();
}
