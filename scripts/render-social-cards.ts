#!/usr/bin/env node
// Draws the link-preview cards into public/og/ (`pnpm render:cards`, after
// `pnpm build:assets`). Each card is an HTML page in the landing map's frame,
// palette and DotGothic16, screenshotted in Chromium. Home and blog show the
// map's own sprites; each post shows its own sprites (sceneFor). The
// PNGs are committed rather than drawn during `pnpm build`, so neither CI nor
// the Docker image needs a browser to build the site. Rerun after changing a
// card's text (a post title, the blog's description) or adding a post.
import { mkdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import {
	BATTER_SPRITE,
	batTip,
	FIELDER_SPRITE,
	PX as FIGURE_PX,
	GLOVE_POCKET,
	PAINT_ORDER,
	type Point,
	SWING_POSES,
} from "../src/blog/fan-sentiment/kit/sprites.ts";
import { paddleFollow, rally } from "../src/blog/loosy-goose/kit/pong.ts";
import {
	GOOSE_FRAMES,
	GOOSE_KEYS,
	GOOSE_OX,
	GOOSE_ROWS,
	gridPaths,
} from "../src/blog/loosy-goose/kit/sprites.ts";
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
	sign: await sprite("prop_seyn_sign_soft"),
	lamp: await sprite("prop_lamp_post_soft"),
	bench: await sprite("prop_bench_soft"),
};

const pixelFont = await readFile(
	new URL(
		"../src/blog/loosy-goose/fonts/PressStart2P-Regular.ttf",
		import.meta.url,
	),
).then((b) => `data:font/ttf;base64,${b.toString("base64")}`);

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

const MAP_SCENE = `<div class="sky"><div class="hills"></div></div>
	<svg class="road" viewBox="0 0 100 100" preserveAspectRatio="none">
		<path d="M-2 74 L21 70 L51 66 L79 70 L102 66" stroke="#8a5a2b" stroke-width="20" vector-effect="non-scaling-stroke"/>
		<path d="M-2 74 L21 70 L51 66 L79 70 L102 66" stroke="#d9b878" stroke-width="13" vector-effect="non-scaling-stroke"/>
	</svg>
	${SCENE.map(
		(s) =>
			`<img src="${s.src}" alt="" style="left:${s.x}%;top:${s.y}%;width:${s.w}px">`,
	).join("")}`;

function paths(
	d: Record<string, string>,
	order: readonly string[],
	fill: Record<string, string>,
): string {
	return order
		.filter((k) => d[k])
		.map((k) => `<path d="${d[k]}" style="fill:${fill[k]}"/>`)
		.join("");
}

const GOOSE_FILL: Record<string, string> = {
	o: "#081a21",
	w: "#fbfaf6",
	g: "#d9dcdc",
	p: "#f4b4a4",
	e: "#081a21",
	b: "#f39a3a",
	f: "#d9761b",
};

/** The post's goose, feet at the origin; honking draws its HONK bubble. */
function gooseFigure(px: number, honk: boolean): string {
	const frame = gridPaths(
		GOOSE_FRAMES[honk ? "honk" : "idle"],
		px,
		-GOOSE_OX * px,
		-GOOSE_ROWS * px,
	);
	const bubble = honk
		? `<rect x="${11 * px}" y="${-18 * px}" width="${px}" height="${3 * px}" fill="#f39a3a"/>
		<rect x="${13 * px}" y="${-19 * px}" width="${px}" height="${5 * px}" fill="#f39a3a"/>
		<text x="${15 * px}" y="${-15 * px}" font-size="${px * 4}" fill="#f39a3a" font-family="Pixel">HONK</text>`
		: "";
	return `${paths(frame, GOOSE_KEYS, GOOSE_FILL)}${bubble}`;
}

const CHALK = "#f6f3e7";
const CLAY = "#b9553a";
const DEEP = "#153f2a";
const PLAYER_COMMON: Record<string, string> = {
	o: "#0b1f15",
	e: "#0b1f15",
	s: "#edc19a",
	h: "#6b4327",
	p: CHALK,
	b: DEEP,
	k: DEEP,
	g: DEEP,
	w: "#d9b382",
	l: "#7a4e2c",
	d: "#4f2f19",
};
function team(
	cap: string,
	jersey: string,
	trim: string,
	sock: string,
): Record<string, string> {
	return {
		...PLAYER_COMMON,
		c: cap,
		j: jersey,
		t: trim,
		q: sock,
		x: `color-mix(in srgb, ${cap}, white 38%)`,
	};
}
const HOME = team(CLAY, CLAY, CHALK, DEEP);
const AWAY = team(DEEP, CHALK, CLAY, CLAY);

/** The post's red batter in one swing frame, feet at the origin, figure units. */
function batterFigure(frame: number): string {
	return `${paths(BATTER_SPRITE.body, PAINT_ORDER, HOME)}${paths(BATTER_SPRITE.frames[frame] ?? {}, PAINT_ORDER, HOME)}`;
}

/** The loosy-goose post's opener court, mid-rally, its goose honking. */
function gooseScene(w: number, h: number): string {
	const court = "#0d2630";
	const line = "#ece7da";
	const top = 22;
	const bottom = h - 22;
	const paddleW = 14;
	const half = 44;
	const ball = 18;
	const leftX = 40;
	const rightX = w - 40 - paddleW;
	const minX = leftX + paddleW;
	const maxX = rightX - ball;
	const crossings = 5;
	const at = (t: number): [number, number] => {
		const [u, v] = rally(t, crossings, 3);
		return [
			Math.round(minX + u * (maxX - minX)),
			Math.round(top + v * (bottom - top - ball)),
		];
	};
	// Third crossing, left to right, just past the net and over the goose.
	const t = 2.58 / crossings;
	const [bx, by] = at(t);
	const ghosts = Array.from({ length: 6 }, (_, i) => {
		const [gx, gy] = at(t - (i + 1) * 0.012);
		return `<rect x="${gx}" y="${gy}" width="${ball}" height="${ball}" fill="${line}" opacity="${(0.5 - i * 0.07).toFixed(2)}"/>`;
	}).join("");
	const leftY = paddleFollow(
		at(2 / crossings)[1] + ball / 2,
		half,
		top,
		bottom,
	);
	const rightY = paddleFollow(by + ball / 2, half, top, bottom);
	const px = 8;
	const gx = Math.round(w / 2 - 4 * px);
	return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges">
	<rect width="${w}" height="${h}" fill="${court}"/>
	<rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="10" fill="rgb(8 26 33 / 0.45)" stroke="rgb(236 231 218 / 0.16)" stroke-width="2" shape-rendering="auto"/>
	<line x1="${w / 2}" x2="${w / 2}" y1="${top}" y2="${bottom}" stroke="${line}" stroke-width="3" stroke-dasharray="8 10" opacity="0.45"/>
	${ghosts}
	<rect x="${leftX}" y="${Math.round(leftY - half)}" width="${paddleW}" height="${half * 2}" fill="#f39a3a"/>
	<rect x="${rightX}" y="${Math.round(rightY - half)}" width="${paddleW}" height="${half * 2}" fill="#a9d3e6"/>
	<rect x="${bx}" y="${by}" width="${ball}" height="${ball}" fill="${line}"/>
	<g transform="translate(${gx} ${bottom + 2})">${gooseFigure(px, true)}</g>
</svg>`;
}

/** The fan-sentiment post's arcade batter at contact, the ball out to a fielder. */
function batterScene(w: number, h: number): string {
	const chalk = CHALK;
	const clay = CLAY;
	const scale = 2;
	const ground = h - 44;
	const batterX = Math.round(w * 0.2);
	const fielderX = Math.round(w * 0.84);
	const contact = SWING_POSES.length - 1;
	const batter = `<g transform="translate(${batterX} ${ground}) scale(${scale})">${batterFigure(contact)}</g>`;
	const fielder = `<g transform="translate(${fielderX} ${ground}) scale(${scale})">${paths(
		FIELDER_SPRITE.body,
		PAINT_ORDER,
		AWAY,
	)}${paths(FIELDER_SPRITE.frames.catch, PAINT_ORDER, AWAY)}</g>`;
	const tip = batTip(SWING_POSES[contact] as (typeof SWING_POSES)[number]);
	const from: Point = [batterX + tip[0] * scale, ground + tip[1] * scale];
	const to: Point = [
		fielderX + GLOVE_POCKET[0] * scale,
		ground + GLOVE_POCKET[1] * scale,
	];
	const r = 7 * scale;
	const peak = Math.max(r * 2 + 16, Math.min(from[1], to[1]) - h * 0.18);
	const arc = (t: number): Point => {
		const x = from[0] + (to[0] - from[0]) * t;
		const lift = 4 * t * (1 - t);
		const y =
			from[1] +
			(to[1] - from[1]) * t -
			lift * (Math.min(from[1], to[1]) - peak);
		return [x, y];
	};
	const ballAt = 0.6;
	const ghosts = [1, 2, 3, 4]
		.map((i) => {
			const [x, y] = arc(ballAt - i * 0.06);
			return `<circle cx="${x}" cy="${y}" r="${r * (0.86 - (i - 1) * 0.14)}" fill="${chalk}" opacity="${(0.42 - i * 0.08).toFixed(2)}"/>`;
		})
		.join("");
	const [x, y] = arc(ballAt);
	const ball = `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fffdf5" stroke="rgb(21 63 42 / 0.35)" stroke-width="1"/><path d="M${-r * 0.55} ${-r * 0.8} Q${-r * 0.1} 0 ${-r * 0.55} ${r * 0.8} M${r * 0.55} ${-r * 0.8} Q${r * 0.1} 0 ${r * 0.55} ${r * 0.8}" fill="none" stroke="${clay}" stroke-width="2"/></g>`;
	const unit = FIGURE_PX * scale;
	return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
	<rect width="${w}" height="${h}" fill="#2f7d4f"/>
	${Array.from({ length: Math.ceil(w / (unit * 20)) }, (_, i) => `<rect x="${i * unit * 20}" width="${unit * 10}" height="${h}" fill="#2b764a"/>`).join("")}
	<line x1="24" x2="${w - 24}" y1="${ground + 2}" y2="${ground + 2}" stroke="${chalk}" stroke-width="3" stroke-linecap="round"/>
	<ellipse cx="${x}" cy="${ground + 2}" rx="${r * 1.4}" ry="${r * 0.4}" fill="#0b1f15" opacity="0.45"/>
	<g shape-rendering="crispEdges">${batter}${fielder}</g>
	${ghosts}${ball}
</svg>`;
}

/** Both posts side by side: the goose's court beside the batter's field. */
function splitScene(w: number, h: number): string {
	const gap = 14;
	const half = Math.floor((w - gap) / 2);
	const at = (x: number, svg: string): string =>
		svg.replace("<svg ", `<svg x="${x}" y="0" `);
	return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
	${at(0, gooseScene(half, h))}
	<rect x="${half}" width="${w - 2 * half}" height="${h}" fill="#322214"/>
	<rect x="${half + 4}" width="${w - 2 * half - 8}" height="${h}" fill="#8c461f"/>
	${at(w - half, batterScene(half, h))}
</svg>`;
}

/** The map's meadow with a signboard, the goose and the batter come to read it. */
function boardScene(w: number, h: number): string {
	const ground = Math.round(h * 0.9);
	const signW = 150;
	const signH = Math.round((signW * 512) / 384);
	const px = 5;
	const scale = 1.6;
	// [sprite, centre x as a share of the width, width, native height / width]
	const props: [string, number, number, number][] = [
		[art.lamp, 0.12, 44, 136 / 52],
		[art.bench, 0.86, 112, 76 / 112],
		[art.flowers, 0.3, 70, 1],
		[art.flowers, 0.68, 70, 1],
		[art.mushroom, 0.95, 26, 1],
	];
	const placed = props
		.map(([src, x, pw, ratio]) => {
			const ph = Math.round(pw * ratio);
			return `<image href="${src}" x="${Math.round(w * x - pw / 2)}" y="${ground - ph}" width="${pw}" height="${ph}"/>`;
		})
		.join("");
	return `<div class="sky"><div class="hills"></div></div>
	<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
	${placed}
	<image href="${art.sign}" x="${Math.round(w / 2 - signW / 2)}" y="${ground - signH}" width="${signW}" height="${signH}"/>
	<g shape-rendering="crispEdges">
		<g transform="translate(${Math.round(w / 2 - signW / 2 - 70)} ${ground})">${gooseFigure(px, false)}</g>
		<g transform="translate(${Math.round(w / 2 + signW / 2 + 60)} ${ground}) scale(${-scale} ${scale})">${batterFigure(0)}</g>
	</g>
</svg>`;
}

/** The blog index's card: pick one; the other stays a one-word swap. */
const BLOG_SCENES = { split: splitScene, board: boardScene } as const;
const BLOG_SCENE: keyof typeof BLOG_SCENES = "split";

const SCENES: Record<string, (w: number, h: number) => string> = {
	blog: BLOG_SCENES[BLOG_SCENE],
	"loosy-goose": gooseScene,
	"fan-sentiment": batterScene,
};

function page(card: Card): string {
	return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Dot; src: url("${art.font}") format("woff2"); }
@font-face { font-family: Pixel; src: url("${pixelFont}") format("truetype"); }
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
.road path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.world img { position: absolute; height: auto; transform: translate(-50%, -100%); filter: drop-shadow(0 5px 0 rgba(20, 13, 7, 0.3)); }
</style></head><body>
<div class="text">
	${card.kicker ? `<p class="kicker">${escapeHtml(card.kicker)}</p>` : ""}
	<h1>${escapeHtml(card.heading)}</h1>
	<p class="line">${escapeHtml(card.line)}</p>
</div>
<div class="frame"><div class="world">${SCENES[card.id] ? "" : MAP_SCENE}</div></div>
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
	const slugs = new Set([...blog.posts, ...blog.drafts].map((p) => p.slug));
	for (const card of siteCards(blog)) {
		if (slugs.has(card.id) && !SCENES[card.id]) {
			throw new Error(`no card scene for post ${card.id}: add one to SCENES`);
		}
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
		const scene = SCENES[card.id];
		if (scene) {
			// Drawn at the frame's measured size, after the title settles, so
			// the sprites land on whole pixels instead of being stretched.
			const box = await tab.evaluate(() => {
				const world = document.querySelector(".world");
				return world ? [world.clientWidth, world.clientHeight] : [0, 0];
			});
			await tab.evaluate(
				async ([html]) => {
					const world = document.querySelector(".world");
					if (world) world.innerHTML = html ?? "";
					await document.fonts.load('32px "Pixel"');
					await document.fonts.ready;
				},
				[scene(box[0] ?? 0, box[1] ?? 0)],
			);
		}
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
