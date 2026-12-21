import { useEffect } from "react";
import { pageTitle } from "./mapData.ts";

const CABIN = "/assets/placeholders/prop_shelf_cabin_soft.png";

export function NotFound({
	onNavigate,
}: {
	onNavigate: (path: string) => void;
}): React.ReactElement {
	useEffect(() => {
		document.title = pageTitle("Page not found");
	}, []);

	return (
		<main className="map-page not-found">
			<header className="map-head">
				<h1>Page not found</h1>
				<p>There is nothing at this address. The worlds are back on the map.</p>
			</header>
			<div className="map-frame not-found-frame">
				<div className="not-found-scene">
					<img src={CABIN} alt="" width={150} />
				</div>
			</div>
			<p className="not-found-home">
				<a
					className="map-enter"
					href="/"
					onClick={(event) => {
						if (event.metaKey || event.ctrlKey || event.shiftKey) return;
						event.preventDefault();
						onNavigate("/");
					}}
				>
					← Back to the map
				</a>
			</p>
		</main>
	);
}
