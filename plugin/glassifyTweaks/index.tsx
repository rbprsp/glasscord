/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings, migratePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import definePlugin, { OptionType } from "@utils/types";
import { chooseFile } from "@utils/web";
import { SelectedChannelStore, UserStore, useState } from "@webpack/common";

import * as background from "./background";
import { HEART } from "./config";
import * as glass from "./glass";
import * as heart from "./heart";
import * as members from "./members";
import * as player from "./player";
import managedStyle from "./style.css?managed";
import * as switching from "./switching";

migratePluginSettings("GlassifyTweaks", "SmoothSwitch", "LiquidGlass");

const THEME_LOOK: background.Look = { paneDarkness: 75, pictureDarkness: 10 };

const view = (): background.View => ({
    stretch: settings.store.pictureSize === "stretch",
    paneDarkness: settings.store.paneDarkness,
    pictureDarkness: settings.store.pictureDarkness
});
const refresh = () => background.show(view());

let running = false;

function setLowEnd(lowEnd: boolean) {
    if (!running) return;
    document.documentElement.toggleAttribute("data-gc-low-end", lowEnd);
    glass.stop();
    if (!lowEnd) glass.start();
}

function connectRelay() {
    if (running) heart.connectRelay(settings.store.relayKey, settings.store.shareInvisible);
}

const showScrollbars = (show: boolean) => document.documentElement.toggleAttribute("data-gc-hide-scrollbars", !show);

const membersSize = (): members.Size => ({ width: settings.store.membersWidth, compact: settings.store.membersCompact });

function showMembers() {
    if (running) members.show(membersSize());
}

function BackgroundSetting() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [custom, setCustom] = useState(background.hasPicture);

    async function change(action: () => Promise<background.Look>) {
        setBusy(true);
        setError("");
        try {
            Object.assign(settings.store, await action());
            refresh();
        } catch {
            setError("Can't open this file. Try PNG, JPEG or WebP.");
        } finally {
            setCustom(background.hasPicture());
            setBusy(false);
        }
    }

    async function choose() {
        const file = await chooseFile("image/png,image/jpeg,image/webp,image/avif,image/gif");
        if (file) await change(() => background.setPicture(file, settings.store.blur));
    }

    return (
        <section>
            <Heading tag="h3">Background picture</Heading>
            <div className="gc-background-preview" role="img" aria-label="Current background picture" />
            <div className="gc-background-buttons">
                <Button onClick={choose} disabled={busy}>{busy ? "Loading…" : "Choose"}</Button>
                {custom && (
                    <Button variant="secondary" disabled={busy} onClick={() => change(async () => (await background.removePicture(), THEME_LOOK))}>
                        Reset
                    </Button>
                )}
            </div>
            {error && <Paragraph role="alert" style={{ color: "var(--text-feedback-critical)", marginTop: 8 }}>{error}</Paragraph>}
        </section>
    );
}

const settings = definePluginSettings({
    background: {
        type: OptionType.COMPONENT,
        component: BackgroundSetting
    },
    pictureSize: {
        type: OptionType.SELECT,
        description: "Your picture only",
        options: [
            { label: "Stretch", value: "stretch", default: true },
            { label: "Fit", value: "fit" }
        ],
        onChange: refresh
    },
    paneDarkness: {
        type: OptionType.SLIDER,
        description: "Lower shows more picture, but text is harder to read",
        markers: [0, 20, 40, 60, 80, 100],
        stickToMarkers: false,
        default: THEME_LOOK.paneDarkness,
        onChange: refresh
    },
    pictureDarkness: {
        type: OptionType.SLIDER,
        description: "Around the panels",
        markers: [0, 20, 40, 60, 80, 100],
        stickToMarkers: false,
        default: THEME_LOOK.pictureDarkness,
        onChange: refresh
    },
    blur: {
        type: OptionType.SLIDER,
        description: "Behind the panels, your picture only",
        markers: [0, 3, 6, 9, 12],
        stickToMarkers: false,
        default: 3,
        onChange: async (blur: number) => {
            await background.setBlur(blur);
            refresh();
        }
    },
    lowEnd: {
        type: OptionType.BOOLEAN,
        description: "For slow PCs. Turns off blur and glass effects",
        default: false,
        onChange: setLowEnd
    },
    hideScrollbars: {
        type: OptionType.BOOLEAN,
        description: "Scrolling still works",
        default: false,
        onChange: (hide: boolean) => showScrollbars(!running || !hide)
    },
    membersCompact: {
        type: OptionType.BOOLEAN,
        description: "Show only avatars in the member list. You can also drag its left edge, or double-click it",
        default: false,
        onChange: showMembers
    },
    membersWidth: {
        type: OptionType.NUMBER,
        description: "Member list width",
        default: members.DEFAULT_WIDTH,
        hidden: true,
        onChange: showMembers
    },
    playerCompact: {
        type: OptionType.BOOLEAN,
        description: "Spotify player takes one row",
        default: false,
        hidden: true
    },
    shareInvisible: {
        type: OptionType.BOOLEAN,
        description: "Your partner sees you even while you're Invisible. Needs the key",
        default: true,
        hidden: !HEART.relay,
        onChange: () => connectRelay()
    },
    relayKey: {
        type: OptionType.STRING,
        description: "Your private key for the heart",
        default: HEART.key,
        hidden: !HEART.relay,
        onChange: () => connectRelay()
    }
});

const afterRender = (action: () => void) => requestAnimationFrame(() => requestAnimationFrame(action));

export default definePlugin({
    name: "GlassifyTweaks",
    description: "Custom background, smooth switching and glass effects for Glasscord",
    authors: [{ name: "relony", id: 377696457890988033n }],
    settings,
    managedStyle,

    patches: [{
        find: "updateMaxContentFeedRowSeen:",
        replacement: {
            match: /sectionHeight:(18\+\i),rowHeight:42/,
            replace: "sectionHeight:$self.useHeadingHeight($1),rowHeight:42"
        }
    }],

    useHeadingHeight(height: number) {
        const { membersCompact } = settings.use(["membersCompact"]);
        return running && membersCompact ? members.COMPACT_HEADING : height;
    },

    start() {
        running = true;
        background.start(view);
        showScrollbars(!settings.store.hideScrollbars);
        members.start(membersSize, ({ width, compact }) => {
            settings.store.membersWidth = width;
            settings.store.membersCompact = compact;
            showMembers();
        });
        player.start(settings.store.playerCompact, compact => settings.store.playerCompact = compact);
        switching.start();
        heart.start();
        connectRelay();
        setLowEnd(settings.store.lowEnd);
    },

    stop() {
        running = false;
        glass.stop();
        document.documentElement.removeAttribute("data-gc-low-end");
        members.stop();
        player.stop();
        switching.stop();
        heart.stop();
        background.stop();
        showScrollbars(true);
    },

    flux: {
        CHANNEL_SELECT({ guildId, channelId }) {
            switching.channelSelected(guildId, channelId);
            glass.expandHeader();
            if (!settings.store.lowEnd) afterRender(glass.watchComposer);
        },

        LOAD_MESSAGES_SUCCESS({ channelId }) {
            switching.messagesLoaded(channelId);
        },

        CONNECTION_OPEN() {
            connectRelay();
        },

        TYPING_START({ userId }) {
            heart.active(userId);
        },

        MESSAGE_CREATE({ message }) {
            heart.active(message?.author?.id);
        },

        MESSAGE_REACTION_ADD({ channelId, messageId, userId, emoji, optimistic }) {
            heart.active(userId);
            if (channelId !== SelectedChannelStore.getChannelId()) return;
            if (userId === UserStore.getCurrentUser()?.id && !optimistic) return;
            afterRender(() => glass.popReaction(messageId, emoji));
        }
    }
});
