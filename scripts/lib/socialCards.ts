// The link-preview cards: which pages get one, the text each shows, and the
// tags that point at it. scripts/render-social-cards.ts draws the PNGs into
// public/og/; scripts/build-blog.ts writes the tags. Every string on a card is
// copy the site already shows: the name, the blog's description, the home
// page's description without the name the heading already gives, and each
// post's title.
import type { BlogData } from "@cabn/blog";

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

/** The home page's meta description in index.html, word for word. */
export const HOME_DESCRIPTION =
	"Sebastian Frazier's projects, as walkable pixel-art worlds.";

/** The home card's line: its heading is already the name. */
export const HOME_CARD_LINE = "Projects, as walkable pixel-art worlds.";

const MAP_ALT = "a pixel-art map of cabins along a dirt road";

/**
 * The blog index's card: both posts' art side by side, so it cannot pass for
 * the home card's map. Matches BLOG_SCENE "split" in
 * scripts/render-social-cards.ts; the "board" scene would read "the goose and
 * the batter reading a signboard in the map's meadow".
 */
export const BLOG_ART_ALT =
	"the loosy-goose post's goose honking on its pong court beside the fan-sentiment post's batter and fielder on a ball field";

/**
 * What each post's card shows, drawn from that post's own sprites by
 * scripts/render-social-cards.ts. A post missing here fails
 * tests/socialCards.test.ts rather than falling back to the map.
 */
export const POST_ART_ALT: Record<string, string> = {
	"loosy-goose":
		"a pixel goose honking at the net of a pong court as a square ball rallies past",
	"fan-sentiment":
		"a pixel batter in red connecting with a pitch, the ball flying out towards a fielder's raised glove",
};

export interface Card {
	/** File name under public/og/, without `.png`. */
	id: string;
	/** Small line above the heading, or none. */
	kicker?: string;
	heading: string;
	line: string;
	alt: string;
}

export function cardPath(id: string): string {
	return `/og/${id}.png`;
}

export function siteCards(blog: BlogData): Card[] {
	const name = blog.author ?? blog.title;
	return [
		{
			id: "home",
			heading: name,
			line: HOME_CARD_LINE,
			alt: `${name}: ${MAP_ALT} under a blue sky.`,
		},
		{
			id: "blog",
			kicker: name,
			heading: "Blog",
			line: blog.description,
			alt: `${name}'s blog: ${BLOG_ART_ALT}.`,
		},
		...[...blog.posts, ...blog.drafts].map((post) => ({
			id: post.slug,
			kicker: `Blog · ${name}`,
			heading: post.title,
			line: post.summary,
			alt: `"${post.title}", a post on ${name}'s blog: ${POST_ART_ALT[post.slug] ?? MAP_ALT}.`,
		})),
	];
}

function escapeAttr(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

function meta(attr: "name" | "property", key: string, value: string): string {
	return `<meta ${attr}="${key}" content="${escapeAttr(value)}" />`;
}

/**
 * What @cabn/blog's page renderer leaves out: the image's size, type and alt
 * text, and the Twitter fields. X reads og:* as a fallback, but not every
 * client does, and none of them falls back for the alt text.
 */
export function cardTags({
	siteUrl,
	card,
	title,
	description,
}: {
	siteUrl: string;
	card: Card;
	title: string;
	description: string;
}): string[] {
	const image = `${siteUrl}${cardPath(card.id)}`;
	return [
		meta("property", "og:image:type", "image/png"),
		meta("property", "og:image:width", String(CARD_WIDTH)),
		meta("property", "og:image:height", String(CARD_HEIGHT)),
		meta("property", "og:image:alt", card.alt),
		meta("name", "twitter:title", title),
		meta("name", "twitter:description", description),
		meta("name", "twitter:image", image),
		meta("name", "twitter:image:alt", card.alt),
	];
}

/**
 * The home page's preview tags. No canonical link: the same shell also
 * answers /play and the blog's 404s, which must not claim to be the home page.
 */
export function homeTags({
	siteUrl,
	siteName,
	card,
	title,
	description,
}: {
	siteUrl: string;
	siteName: string;
	card: Card;
	title: string;
	description: string;
}): string[] {
	return [
		meta("property", "og:type", "website"),
		meta("property", "og:title", title),
		meta("property", "og:description", description),
		meta("property", "og:url", `${siteUrl}/`),
		meta("property", "og:site_name", siteName),
		meta("property", "og:image", `${siteUrl}${cardPath(card.id)}`),
		meta("name", "twitter:card", "summary_large_image"),
		...cardTags({ siteUrl, card, title, description }),
	];
}

/** Adds tags just before `</head>`, indented like the head's other children. */
export function addHeadTags(html: string, tags: readonly string[]): string {
	const close = /\n([ \t]*)<\/head>/i.exec(html);
	if (!close) throw new Error("no </head> to add preview tags before");
	const indent = close[1] ?? "";
	const block = tags.map((tag) => `\n${indent}\t${tag}`).join("");
	return `${html.slice(0, close.index)}${block}${html.slice(close.index)}`;
}
