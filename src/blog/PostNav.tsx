import { BlogLink, formatDay, indexHref } from "@cabn/blog";
import { blog } from "./posts.ts";

/**
 * Site chrome a "bare" post places itself, since that layout renders no frame
 * of its own: the way back to the blog, and the publish date from the post
 * list. Unstyled; each post gives it a class from its own scoped stylesheet.
 */
export function BackToBlog({
	className,
}: {
	className?: string;
}): React.ReactElement {
	return (
		<BlogLink className={className} href={indexHref(blog.basePath)}>
			← Blog
		</BlogLink>
	);
}

export function Published({
	slug,
	className,
}: {
	slug: string;
	className?: string;
}): React.ReactElement {
	const post = blog.find(slug);
	if (!post) throw new Error(`no post "${slug}" in src/blog/posts.ts`);
	return (
		<time className={className} dateTime={post.date}>
			{formatDay(post.date)}
		</time>
	);
}
