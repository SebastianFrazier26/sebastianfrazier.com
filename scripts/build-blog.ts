#!/usr/bin/env node
// Runs after `vite build` (see package.json "build"): copies dist/index.html
// to dist/blog/ and dist/blog/<slug>/ with each page's title and
// link-preview tags, writes dist/blog/feed.xml and sitemap.xml, then gives
// the home page its own preview tags. The post bodies still render in the
// browser.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	feedUrl,
	indexUrl,
	renderPageHtml,
	writeBlogPages,
} from "@cabn/blog/build";
import { blog, blogIndexTitle } from "../src/blog/posts.ts";
import {
	addHeadTags,
	type Card,
	cardPath,
	cardTags,
	HOME_DESCRIPTION,
	homeTags,
	siteCards,
} from "./lib/socialCards.ts";

const distDir = fileURLToPath(new URL("../dist", import.meta.url));
const shellPath = join(distDir, "index.html");
// Read before the home page is rewritten below: every blog page is a copy of
// the bare shell, so none inherits the home page's tags.
const shell = readFileSync(shellPath, "utf8");

const written = writeBlogPages({ blog, distDir, shellHtml: shell });

const cards = new Map(siteCards(blog).map((card) => [card.id, card]));
function card(id: string): Card {
	const found = cards.get(id);
	if (!found) throw new Error(`no social card "${id}"`);
	return found;
}
const base = join(distDir, blog.basePath.slice(1));

// @cabn/blog titles the index with the bare blog title and gives it no image.
const blogCard = card("blog");
writeFileSync(
	join(base, "index.html"),
	addHeadTags(
		renderPageHtml(shell, {
			title: blogIndexTitle,
			description: blog.description,
			url: indexUrl(blog),
			siteName: blog.title,
			feedUrl: feedUrl(blog),
			type: "website",
			image: `${blog.siteUrl}${cardPath(blogCard.id)}`,
		}),
		cardTags({
			siteUrl: blog.siteUrl,
			card: blogCard,
			title: blogIndexTitle,
			description: blog.description,
		}),
	),
);

for (const post of [...blog.posts, ...blog.drafts]) {
	if (post.image !== cardPath(post.slug)) {
		throw new Error(
			`post "${post.slug}" must use its card ${cardPath(post.slug)} as image`,
		);
	}
	const path = join(base, post.slug, "index.html");
	writeFileSync(
		path,
		addHeadTags(
			readFileSync(path, "utf8"),
			cardTags({
				siteUrl: blog.siteUrl,
				card: card(post.slug),
				title: `${post.title} · ${blog.title}`,
				description: post.summary,
			}),
		),
	);
}

writeFileSync(
	shellPath,
	addHeadTags(
		shell,
		homeTags({
			siteUrl: blog.siteUrl,
			siteName: blog.title,
			card: card("home"),
			title: blog.title,
			description: HOME_DESCRIPTION,
		}),
	),
);

console.log(`blog: wrote ${written.length} files and the home page's tags`);
