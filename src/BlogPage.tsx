import { Blog, type BlogRoute } from "@cabn/blog";
import { useEffect } from "react";
import "@cabn/blog/styles.css";
import { blog, blogIndexTitle } from "./blog/posts.ts";

export default function BlogPage({
	route,
	onNavigate,
}: {
	route: BlogRoute;
	onNavigate: (path: string) => void;
}): React.ReactElement {
	// <Blog>'s index sets document.title to the bare blog title in its own
	// effect; a child's effects run before its parent's, so this one wins.
	useEffect(() => {
		if (route.kind === "index") document.title = blogIndexTitle;
	}, [route.kind]);
	return (
		<Blog
			blog={blog}
			route={route}
			onNavigate={onNavigate}
			homeHref="/"
			homeLabel="Map"
		/>
	);
}
