import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	addHeadTags,
	BLOG_ART_ALT,
	CARD_HEIGHT,
	CARD_WIDTH,
	cardPath,
	cardTags,
	HOME_CARD_LINE,
	HOME_DESCRIPTION,
	homeTags,
	POST_ART_ALT,
	siteCards,
} from "../scripts/lib/socialCards.ts";
import { blog } from "../src/blog/posts.ts";

const publicDir = new URL("../public/", import.meta.url);

function pngSize(bytes: Buffer): [number, number] {
	expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
	return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe("the social cards", () => {
	const cards = siteCards(blog);

	it("cover the home page, the blog index and every post", () => {
		expect(cards.map((c) => c.id).sort()).toEqual(
			[
				"home",
				"blog",
				...[...blog.posts, ...blog.drafts].map((p) => p.slug),
			].sort(),
		);
	});

	// Committed, not drawn at build time: `pnpm render:cards` after a change.
	it("are committed as 1200x630 PNGs under 300 KB", () => {
		for (const card of cards) {
			const file = new URL(cardPath(card.id).slice(1), publicDir);
			const bytes = readFileSync(file);
			expect(pngSize(bytes), card.id).toEqual([CARD_WIDTH, CARD_HEIGHT]);
			expect(statSync(file).size, card.id).toBeLessThan(300 * 1024);
		}
	});

	it("are each post's link-preview image", () => {
		for (const post of [...blog.posts, ...blog.drafts]) {
			expect(post.image).toBe(cardPath(post.slug));
		}
	});

	it("describe each post's own art, not the shared map", () => {
		for (const post of [...blog.posts, ...blog.drafts]) {
			expect(POST_ART_ALT[post.slug], post.slug).toBeTruthy();
			const card = cards.find((c) => c.id === post.slug);
			expect(card?.alt).toContain(POST_ART_ALT[post.slug]);
		}
	});

	it("give the blog index its own art, not the home card's map", () => {
		const home = cards.find((c) => c.id === "home");
		const index = cards.find((c) => c.id === "blog");
		expect(index?.alt).toContain(BLOG_ART_ALT);
		expect(index?.alt).not.toContain("cabins");
		const png = (id: string) =>
			readFileSync(new URL(cardPath(id).slice(1), publicDir));
		expect(png("blog").equals(png(home?.id ?? "home"))).toBe(false);
	});

	it("don't repeat the name on the home card", () => {
		const home = cards.find((c) => c.id === "home");
		expect(home?.line).toBe(HOME_CARD_LINE);
		expect(HOME_DESCRIPTION.endsWith(HOME_CARD_LINE.slice(1))).toBe(true);
		expect(home?.line).not.toContain(home?.heading ?? "");
	});

	it("quote the home page's description from index.html", () => {
		const shell = readFileSync(
			new URL("../index.html", import.meta.url),
			"utf8",
		);
		expect(shell).toContain(
			`<meta name="description" content="${HOME_DESCRIPTION}" />`,
		);
	});
});

describe("the preview tags", () => {
	const card = {
		id: "home",
		heading: "x",
		line: "y",
		alt: 'A "quoted" <alt> & more',
	};

	it("give the image's size, alt text and an absolute URL", () => {
		const tags = cardTags({
			siteUrl: "https://example.com",
			card,
			title: "T",
			description: "D",
		}).join("\n");
		expect(tags).toContain('<meta property="og:image:width" content="1200" />');
		expect(tags).toContain('<meta property="og:image:height" content="630" />');
		expect(tags).toContain(
			'<meta name="twitter:image" content="https://example.com/og/home.png" />',
		);
		expect(tags).toContain(
			'<meta name="twitter:image:alt" content="A &quot;quoted&quot; &lt;alt&gt; &amp; more" />',
		);
	});

	it("leave the home page without a canonical link, as /play shares its shell", () => {
		const tags = homeTags({
			siteUrl: "https://example.com",
			siteName: "S",
			card,
			title: "T",
			description: "D",
		}).join("\n");
		expect(tags).toContain(
			'<meta property="og:image" content="https://example.com/og/home.png" />',
		);
		expect(tags).toContain(
			'<meta name="twitter:card" content="summary_large_image" />',
		);
		expect(tags).not.toContain("canonical");
	});

	it("go just before </head>, at the head's indent", () => {
		const html = "<html>\n\t<head>\n\t\t<title>x</title>\n\t</head>\n</html>";
		expect(addHeadTags(html, ["<a />", "<b />"])).toBe(
			"<html>\n\t<head>\n\t\t<title>x</title>\n\t\t<a />\n\t\t<b />\n\t</head>\n</html>",
		);
		expect(() => addHeadTags("<p>no head</p>", ["<a />"])).toThrow();
	});
});

describe("robots.txt", () => {
	it("allows crawling and names the sitemap", () => {
		const robots = readFileSync(new URL("robots.txt", publicDir), "utf8");
		expect(robots).toContain("User-agent: *");
		expect(robots).toContain(`Sitemap: ${blog.siteUrl}/blog/sitemap.xml`);
	});
});
