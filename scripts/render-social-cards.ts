#!/usr/bin/env node
// Draws the link-preview cards into public/og/ (`pnpm render:cards`, after
// `pnpm build:assets`). Each card is an HTML page built from the landing
// map's own sprites, palette and DotGothic16, screenshotted in Chromium. The
// PNGs are committed rather than drawn during `pnpm build`, so neither CI nor
// the Docker image needs a browser to build the site. Rerun after changing a
// card's text (a post title, the blog's description) or adding a post.
import { mkdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { blog } from "../src/blog/posts.ts";
import {
	CARD_HEIGHT,
	CARD_WIDTH,
	type Card,
	siteCards,
} from "./lib/socialCards.ts";

const assets = new URL("../public/assets/", import.meta.url);
const outDir = new URL("../public/og/", import.meta.url);
const MAX_BYTES = 300 * 1024;

async function dataUri(path: string, type: string): Promise<string> {
	const file = new URL(path, assets);
	const bytes = await readFile(file).catch(() => {
		throw new Error(
			`${fileURLToPath(file)} missing: run \`pnpm build:assets\` first`,
		);
	});
	return `data:${type};base64,${bytes.toString("base64")}`;
}

const sprite = (name: string): Promise<string> =>
	dataUri(`placeholders/${name}.png`, "image/png");

const art = {
	font: await dataUri("fonts/DotGothic16-Latin.woff2", "font/woff2"),
	sky: await sprite("sky_day"),
	hills: await sprite("skyline_hill_day_soft"),
	cabin: await sprite("prop_shelf_cabin_soft"),
	tree: await sprite("prop_tree_large_soft"),
	pine: await sprite("scenery_pine_soft"),
	blossom: await sprite("scenery_blossom_oak_soft"),
	flowers: await sprite("scenery_flower_patch_soft"),
	shrub: await sprite("scenery_berry_shrub_soft"),
	mushroom: await sprite("scenery_mushroom_soft"),
	well: await sprite("prop_well_soft"),
};

function escapeHtml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

// Placed as on the landing map: x is the sprite's centre in % of the world's
// width, y its feet in % of the world's height, w its width in px.
const SCENE: { src: string; x: number; y: number; w: number }[] = [
	{ src: art.tree, x: 5, y: 92, w: 136 },
	{ src: art.blossom, x: 36, y: 46, w: 96 },
	{ src: art.well, x: 66, y: 50, w: 76 },
	{ src: art.pine, x: 95.5, y: 90, w: 96 },
	{ src: art.flowers, x: 37, y: 99, w: 84 },
	{ src: art.shrub, x: 64, y: 99, w: 78 },
	{ src: art.mushroom, x: 88, y: 99, w: 28 },
	{ src: art.cabin, x: 21, y: 74, w: 150 },
	{ src: art.cabin, x: 51, y: 70, w: 150 },
	{ src: art.cabin, x: 79, y: 74, w: 150 },
];

function page(card: Card): string {
	const scene = SCENE.map(
		(s) =>
			`<img src="${s.src}" alt="" style="left:${s.x}%;top:${s.y}%;width:${s.w}px">`,
	).join("");
	return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Dot; src: url("${art.font}") format("woff2"); }
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
	width: ${CARD_WIDTH}px; height: ${CARD_HEIGHT}px; overflow: hidden;
	display: flex; flex-direction: column; gap: 22px;
	padding: 34px 44px 44px;
	background: #1f2a17; color: #edeee4; font-family: Dot, monospace;
	text-align: center;
}
.text { display: flex; flex-direction: column; align-items: center; gap: 12px; }
.kicker { margin: 0; font-size: 24px; letter-spacing: 0.08em; color: #b9b49f; }
h1 {
	margin: 0; max-width: 1060px; white-space: nowrap; font-weight: 400;
	font-size: 80px; line-height: 1.05; letter-spacing: 0.04em; color: #f2b880;
	text-shadow: 0 5px 0 #140d07, 0 0 24px rgba(242, 184, 128, 0.35);
}
.line {
	margin: 0; max-width: 1000px; font-size: 26px; line-height: 1.4; color: #b9b49f; text-wrap: balance;
	display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.frame {
	flex: 1; min-height: 240px; padding: 6px; background: #322214;
	border: 4px solid #140d07; box-shadow: inset 0 0 0 3px #8c461f, 0 8px 0 #140d07;
}
.world {
	position: relative; height: 100%; overflow: hidden;
	background-color: #6cbd47;
	background-image: radial-gradient(#5aa63c 1.2px, transparent 1.4px);
	background-size: 14px 14px;
}
.sky { position: absolute; inset: 0 0 auto; height: 34%; background: url("${art.sky}") 0 0 / 100% 100% no-repeat; }
.hills { position: absolute; inset: auto 0 0; height: 44px; background: url("${art.hills}") repeat-x bottom / auto 100%; }
svg { position: absolute; inset: 0; width: 100%; height: 100%; }
path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.world img { position: absolute; height: auto; transform: translate(-50%, -100%); filter: drop-shadow(0 5px 0 rgba(20, 13, 7, 0.3)); }
</style></head><body>
<div class="text">
	${card.kicker ? `<p class="kicker">${escapeHtml(card.kicker)}</p>` : ""}
	<h1>${escapeHtml(card.heading)}</h1>
	<p class="line">${escapeHtml(card.line)}</p>
</div>
<div class="frame"><div class="world">
	<div class="sky"><div class="hills"></div></div>
	<svg viewBox="0 0 100 100" preserveAspectRatio="none">
		<path d="M-2 74 L21 70 L51 66 L79 70 L102 66" stroke="#8a5a2b" stroke-width="20" vector-effect="non-scaling-stroke"/>
		<path d="M-2 74 L21 70 L51 66 L79 70 L102 66" stroke="#d9b878" stroke-width="13" vector-effect="non-scaling-stroke"/>
	</svg>
	${scene}
</div></div>
</body></html>`;
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch(
	process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
		? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
		: {},
);
try {
	const tab = await browser.newPage({
		viewport: { width: CARD_WIDTH, height: CARD_HEIGHT },
		deviceScaleFactor: 1,
	});
	for (const card of siteCards(blog)) {
		await tab.setContent(page(card), { waitUntil: "load" });
		await tab.evaluate(async () => {
			await document.fonts.ready;
			// A long post title steps down in the font's whole-pixel sizes
			// (multiples of 8px) until it fits on one line.
			const h1 = document.querySelector("h1");
			if (!h1) return;
			let size = 80;
			while (h1.scrollWidth > h1.clientWidth && size > 40) {
				size -= 8;
				h1.style.fontSize = `${size}px`;
			}
		});
		const file = new URL(`${card.id}.png`, outDir);
		await tab.screenshot({ path: fileURLToPath(file) });
		const { size } = await stat(file);
		if (size > MAX_BYTES) {
			throw new Error(
				`${card.id}.png is ${Math.round(size / 1024)} KB, over ${MAX_BYTES / 1024} KB`,
			);
		}
		console.log(`og/${card.id}.png ${Math.round(size / 1024)} KB`);
	}
} finally {
	await browser.close();
}
