import { lazy, Suspense, useEffect, useState } from "react";
import { MapLanding } from "./MapLanding.tsx";
import {
	BLOG_PATH,
	type MapProject,
	pageTitle,
	projectAtBase,
	resolveWorld,
	WORLD_POSTS,
} from "./mapData.ts";
import { NotFound } from "./NotFound.tsx";
import { parseRoute, type Route } from "./route.ts";
import { useShelf } from "./useShelf.ts";

const CabnWorld = lazy(() => import("./CabnWorld.tsx"));

// Its own chunk: the blog's code and stylesheet reach only blog visitors.
const BlogPage = lazy(() => import("./BlogPage.tsx"));

function readRoute(): Route {
	return parseRoute(window.location.pathname, window.location.search);
}

export function App(): React.ReactElement {
	const [route, setRoute] = useState(readRoute);
	const shelf = useShelf();
	// The world the engine is showing, which changes as the visitor walks
	// between the shelf and a world without the address changing.
	const [worldBase, setWorldBase] = useState<string | null>(null);

	useEffect(() => {
		const sync = (): void => setRoute(readRoute());
		window.addEventListener("popstate", sync);
		return () => window.removeEventListener("popstate", sync);
	}, []);

	const navigate = (path: string): void => {
		window.history.pushState(null, "", path);
		setRoute(readRoute());
		window.scrollTo(0, 0);
	};

	const projects = shelf.status === "ready" ? shelf.projects : [];
	const shown: MapProject | null =
		route.page === "play" ? projectAtBase(worldBase, projects) : null;

	useEffect(() => {
		if (route.page === "map") document.title = pageTitle();
		if (route.page === "play") {
			document.title = pageTitle(shown ? shown.name : "Worlds");
		}
	}, [route.page, shown]);

	if (route.page === "notFound") return <NotFound onNavigate={navigate} />;
	if (route.page === "blog") {
		return (
			<Suspense fallback={<p className="loading">Turning the page…</p>}>
				<BlogPage route={route.route} onNavigate={navigate} />
			</Suspense>
		);
	}
	if (route.page === "map") {
		return <MapLanding shelf={shelf} onNavigate={navigate} />;
	}

	// A deep link waits for the shelf so an unknown id can be told from a slow
	// load; the plain base world does not.
	const waiting = route.world !== null && shelf.status === "loading";
	const project =
		route.world !== null && shelf.status === "ready"
			? resolveWorld(route.world, shelf.projects)
			: null;

	const post = shown ? WORLD_POSTS[shown.slug] : undefined;
	const link =
		(path: string) =>
		(event: React.MouseEvent<HTMLAnchorElement>): void => {
			if (event.metaKey || event.ctrlKey || event.shiftKey) return;
			event.preventDefault();
			navigate(path);
		};

	return (
		<div className="game">
			<header className="game-bar">
				<a href="/" onClick={link("/")}>
					← Map
				</a>
				{post && (
					<a
						href={`${BLOG_PATH}${post}/`}
						onClick={link(`${BLOG_PATH}${post}/`)}
					>
						Read the write-up
					</a>
				)}
				<span className="game-help-keys">
					WASD/arrows or click to move · Enter to go in or out · Esc to leave a
					file, or the shelf for the map
				</span>
				<span className="game-help-touch">
					Tap to walk · tap a cabin or arch to go in · tap a file's arch to
					leave it
				</span>
			</header>
			<main className="game-stage" aria-labelledby="game-title">
				<h1 id="game-title" className="visually-hidden">
					{shown ? `${shown.name}, a walkable world` : "The worlds"}
				</h1>
				{waiting ? (
					<p className="loading">Lighting the bonfire…</p>
				) : (
					<Suspense fallback={<p className="loading">Lighting the bonfire…</p>}>
						<CabnWorld
							key={project?.slug ?? "shelf"}
							project={project}
							onLeave={() => navigate("/")}
							onWorld={setWorldBase}
						/>
					</Suspense>
				)}
			</main>
		</div>
	);
}
