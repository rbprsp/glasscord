import { timingSafeEqual } from "node:crypto";

interface Session { id?: string; share?: boolean; beats?: boolean; lastBeat?: number; timer?: Timer; }

const keys = new Map(process.env.PEOPLE!.split(",").map(entry => entry.trim().split(":") as [string, string]));
if (keys.size !== 2 || [...keys.values()].some(key => !key || key.length < 32)) throw new Error("PEOPLE needs two id:key pairs with keys of 32 characters or more");

const sessions = new Set<Bun.ServerWebSocket<Session>>();
const shown = new Map<string, boolean>();
const LEAVE_DELAY = 6_000;

const present = (id: string) => [...sessions].some(({ data }) => data.id === id && data.share);

function announce(id: string) {
    const here = present(id);
    if (shown.get(id) === here) return;
    shown.set(id, here);
    for (const other of sessions) if (other.data.id !== id) other.send(here ? "here" : "away");
}

const matches = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

Bun.serve<Session>({
    port: 3069,
    fetch(request, server) {
        if (server.upgrade(request, { data: {} })) return;
        return new Response("ok");
    },
    websocket: {
        maxPayloadLength: 512,
        idleTimeout: 40,
        sendPings: false,
        open(socket) {
            socket.data.timer = setTimeout(() => socket.close(4001, "no key"), 5_000);
        },
        message(socket, message) {
            if (socket.data.id) {
                if (message !== "beat" || Date.now() - (socket.data.lastBeat ?? 0) < 900) return;
                socket.data.lastBeat = Date.now();
                for (const other of sessions) if (other.data.id !== socket.data.id && other.data.beats) other.send("beat");
                return;
            }
            try {
                const { id, key, share, beats } = JSON.parse(String(message));
                const expected = keys.get(id);
                if (!expected || typeof key !== "string" || !matches(key, expected)) throw 0;
                Object.assign(socket.data, { id, share: share === true, beats: beats === true });
            } catch {
                socket.close(4003, "wrong key");
                return;
            }
            clearTimeout(socket.data.timer);
            sessions.add(socket);
            const other = [...keys.keys()].find(id => id !== socket.data.id)!;
            socket.send(shown.get(other) ? "here" : "away");
            announce(socket.data.id!);
        },
        close(socket) {
            clearTimeout(socket.data.timer);
            const { id } = socket.data;
            if (sessions.delete(socket) && id) setTimeout(announce, LEAVE_DELAY, id);
        }
    }
});

setInterval(() => sessions.forEach(socket => socket.send("ping")), 15_000);
