import { createReadStream } from "node:fs";
import {
	link,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	type ExtractLimits,
	extractTarball,
	LIMITS,
	stripTopDir,
} from "../scripts/lib/github.ts";

let dir: string;
beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "github-test-"));
});
afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

const TOP = "owner-repo-abc1234";

/** A gzipped tarball shaped like GitHub's: everything under one top directory. */
async function tarball(
	build: (root: string) => Promise<void>,
): Promise<string> {
	const root = join(dir, "src", TOP);
	await mkdir(root, { recursive: true });
	await build(root);
	const file = join(dir, "repo.tgz");
	await tar.create({ file, gzip: true, cwd: join(dir, "src") }, [TOP]);
	return file;
}

function extract(
	file: string,
	isExcluded: (path: string) => boolean = () => false,
	limits: ExtractLimits = LIMITS,
) {
	return extractTarball(
		createReadStream(file),
		join(dir, "out"),
		isExcluded,
		"[test] tarball",
		limits,
	);
}

async function tree(root: string): Promise<string[]> {
	const names = await readdir(root, { recursive: true });
	return names.sort();
}

describe("extractTarball", () => {
	it("extracts files and directories with the top directory stripped", async () => {
		const file = await tarball(async (root) => {
			await writeFile(join(root, "README.md"), "hello");
			await mkdir(join(root, "src/lib"), { recursive: true });
			await writeFile(join(root, "src/lib/a.ts"), "export {};");
		});
		const result = await extract(file);
		expect(result).toEqual({ files: 2, excluded: [], skippedLinks: [] });
		expect(await tree(join(dir, "out"))).toEqual([
			"README.md",
			"src",
			"src/lib",
			"src/lib/a.ts",
		]);
		expect(await readFile(join(dir, "out/src/lib/a.ts"), "utf8")).toBe(
			"export {};",
		);
	});

	it("never writes symlinks or hard links", async () => {
		const file = await tarball(async (root) => {
			await writeFile(join(root, "real.txt"), "real");
			await symlink("/etc/passwd", join(root, "escape"));
			await symlink("real.txt", join(root, "alias"));
			await link(join(root, "real.txt"), join(root, "zz-hard.txt"));
		});
		const result = await extract(file);
		expect(result.skippedLinks.sort()).toContain("escape");
		expect(result.skippedLinks).toContain("alias");
		const out = await tree(join(dir, "out"));
		expect(out).not.toContain("escape");
		expect(out).not.toContain("alias");
		// One of the two hard-linked names is the file, the other the link.
		expect(result.files).toBe(1);
		expect(out).toHaveLength(1);
	});

	it("never writes excluded paths, and reports excluded files", async () => {
		const file = await tarball(async (root) => {
			await writeFile(join(root, "keep.txt"), "k");
			await mkdir(join(root, "data"));
			await writeFile(join(root, "data/big.csv"), "x,y");
			await writeFile(join(root, ".env"), "SECRET=1");
		});
		const result = await extract(
			file,
			(path) => path === ".env" || path === "data" || path.startsWith("data/"),
		);
		expect(result.files).toBe(1);
		expect(result.excluded.sort()).toEqual([".env", "data/big.csv"]);
		expect(await tree(join(dir, "out"))).toEqual(["keep.txt"]);
	});

	it("fails over the entry cap", async () => {
		const file = await tarball(async (root) => {
			for (let i = 0; i < 6; i++) await writeFile(join(root, `f${i}`), "x");
		});
		await expect(
			extract(file, undefined, { ...LIMITS, maxEntries: 3 }),
		).rejects.toThrow("[test] tarball has more than 3 entries");
	});

	it("fails over the extracted-bytes cap without writing the file that crosses it", async () => {
		const file = await tarball(async (root) => {
			await writeFile(join(root, "a"), "x".repeat(60));
			await writeFile(join(root, "b"), "x".repeat(60));
		});
		await expect(
			extract(file, undefined, { ...LIMITS, maxExtractedBytes: 100 }),
		).rejects.toThrow("more than 100 extracted bytes");
		expect(await tree(join(dir, "out"))).toHaveLength(1);
	});

	it("fails over the compressed-bytes cap", async () => {
		const file = await tarball(async (root) => {
			await writeFile(join(root, "a"), "x".repeat(5000));
		});
		await expect(
			extract(file, undefined, { ...LIMITS, maxCompressedBytes: 20 }),
		).rejects.toThrow("[test] tarball: over 20 bytes");
	});
});

describe("stripTopDir", () => {
	it("drops the top directory and any trailing slash", () => {
		expect(stripTopDir(`${TOP}/src/a.ts`)).toBe("src/a.ts");
		expect(stripTopDir(`${TOP}/src/`)).toBe("src");
		expect(stripTopDir(`${TOP}/`)).toBe("");
		expect(stripTopDir("pax_global_header")).toBe("");
	});
});
