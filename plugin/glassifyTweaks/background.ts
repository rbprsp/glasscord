/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { managedStyleRootNode } from "@api/Styles";

const LONGEST = 2560;
const FROST = { longest: 640, zoom: 1.05 };
const KEY = "GlassifyTweaks_background";

export interface Look {
    paneDarkness: number;
    pictureDarkness: number;
}

export interface View extends Look {
    stretch: boolean;
}

interface Background {
    image: Blob;
    frost: Blob;
    ratio?: number;
}

let style: HTMLStyleElement | undefined;
let urls: string[] = [];
let current: Background | undefined;

function canvas(width: number, height: number) {
    const element = Object.assign(document.createElement("canvas"), { width, height });
    const context = element.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    return { element, context };
}

const toBlob = (element: HTMLCanvasElement, quality: number) => new Promise<Blob>((resolve, reject) =>
    element.toBlob(blob => blob ? resolve(blob) : reject(new Error("The picture could not be saved")), "image/webp", quality));

function canvasFor({ width, height }: { width: number; height: number; }, longest: number) {
    const scale = Math.min(1, longest / Math.max(width, height));
    return canvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
}

function shrink(source: ImageBitmap) {
    const { element, context } = canvasFor(source, LONGEST);
    context.fillRect(0, 0, element.width, element.height);
    context.drawImage(source, 0, 0, element.width, element.height);
    return element;
}

function frosted(image: HTMLCanvasElement | ImageBitmap, blur: number) {
    const { longest, zoom } = FROST;
    const { element, context } = canvasFor(image, longest);
    const { width, height } = element;
    const area = [-width * (zoom - 1) / 2, -height * (zoom - 1) / 2, width * zoom, height * zoom] as const;
    context.drawImage(image, ...area);
    context.filter = `blur(${blur}px) saturate(1.15)`;
    context.drawImage(image, ...area);
    return element;
}

function suggestLook(frost: HTMLCanvasElement): Look {
    const { data } = frost.getContext("2d")!.getImageData(0, 0, frost.width, frost.height);
    const levels: number[] = [];
    for (let i = 0; i < data.length; i += 16) levels.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    levels.sort((a, b) => a - b);
    const bright = Math.max(levels[Math.floor(levels.length * 0.95)], 1);

    const needed = (limit: number, least: number, most: number) => Math.round(Math.min(Math.max(1 - limit / bright, least), most) * 100);
    return { paneDarkness: needed(41, 0.35, 0.84), pictureDarkness: needed(140, 0.1, 0.45) };
}

export function show(view: View) {
    if (!style) return;
    let picture = "";
    if (current) {
        const ratio = current.ratio ?? 16 / 10;
        const size = view.stretch
            ? "--gc-wall-w: 100vw; --gc-wall-h: 100vh; --gc-preview-size: 100% 100%;"
            : `--gc-wall-w: min(100vw, ${100 * ratio}vh); --gc-wall-h: min(100vh, ${100 / ratio}vw); --gc-preview-size: contain;`;
        picture = `--gc-image: url("${urls[0]}"); --gc-frost: url("${urls[1]}"); ${size}`;
    }
    style.textContent = `
:root:root { --gc-dim: ${view.paneDarkness / 100}; --gc-wallpaper-dim: ${view.pictureDarkness / 100}; }
@media not (prefers-reduced-transparency: reduce) { :root:root { ${picture} } }`;
}

function use(background: Background | undefined) {
    urls.forEach(url => URL.revokeObjectURL(url));
    current = background;
    urls = background ? [background.image, background.frost].map(blob => URL.createObjectURL(blob)) : [];
}

export const hasPicture = () => !!current;

export async function setPicture(file: Blob, blur: number) {
    const source = await createImageBitmap(file);
    const image = shrink(source);
    source.close();
    const frost = frosted(image, blur);
    const background = { image: await toBlob(image, 0.85), frost: await toBlob(frost, 0.9), ratio: image.width / image.height };

    await DataStore.set(KEY, background);
    use(background);
    return suggestLook(frost);
}

export async function setBlur(blur: number) {
    if (!current) return;
    const { image, ratio } = current;
    const source = await createImageBitmap(image);
    const frost = await toBlob(frosted(source, blur), 0.9);
    source.close();
    if (current?.image !== image) return;

    const background = { image, frost, ratio };
    await DataStore.set(KEY, background);
    use(background);
}

export async function removePicture() {
    await DataStore.del(KEY);
    use(undefined);
}

export async function start(view: () => View) {
    const element = style = document.createElement("style");
    managedStyleRootNode.append(element);
    show(view());

    const saved = await DataStore.get<Background>(KEY);
    if (!saved || style !== element || current) return;
    use(saved);
    show(view());
}

export function stop() {
    style?.remove();
    style = undefined;
    use(undefined);
}
