import { Images } from "@eveshipfit/images";
import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { createReadStream, readFileSync } from "node:fs";
import { cp } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const version =
  process.env.EVESHIPFIT_VERSION ||
  (JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8")) as { version: string }).version;
const packageVersion = (name: string) =>
  (
    JSON.parse(readFileSync(new URL(`node_modules/${name}/package.json`, import.meta.url), "utf8")) as {
      version: string;
    }
  ).version;
const imagesDir = fileURLToPath(new URL("node_modules/@eveshipfit/images/dist/images", import.meta.url));
const hologramDir = fileURLToPath(new URL("node_modules/@eveshipfit/hologram/dist/hologram", import.meta.url));

const contentTypes: Record<string, string> = { webp: "image/webp", hull: "application/octet-stream" };

/** Serves the files of a package's folder at /<name>/, and copies them into the build. */
function serveFiles(name: string, from: string): Plugin {
  return {
    name: `eveshipfit-${name}`,
    configureServer(server) {
      server.middlewares.use(`/${name}`, (req, res, next) => {
        const [, file, extension] = /^\/([0-9a-f]+\.(webp|hull))(?:\?|$)/.exec(req.url ?? "") ?? [];
        if (file === undefined || extension === undefined) return next();
        res.setHeader("Content-Type", contentTypes[extension]!);
        createReadStream(join(from, file))
          .on("error", () => next())
          .pipe(res);
      });
    },
    async writeBundle({ dir }) {
      await cp(from, join(dir!, name), { recursive: true });
    },
  };
}

const wheelTextures = [
  "classes/fitting/fittingbase",
  "classes/fitting/fittingbase_dotproduct",
  "classes/fitting/fittingbase_overlay",
];

/** Preloads the data files, the WASM, and the textures of the empty fitting wheel. */
function preload(): Plugin {
  const index = new Images(new Uint8Array(readFileSync(join(imagesDir, "..", "images.dat"))), { baseUrl: "/images/" });
  const textures = wheelTextures.map((name) => {
    const url = index.uiTexture(name);
    if (url === undefined) throw new Error(`No UI texture ${name}`);
    return url;
  });

  return {
    name: "eveshipfit-preload",
    transformIndexHtml: {
      order: "post",
      handler(_html, { bundle, path }) {
        if (bundle === undefined || path === "/404.html") return;
        return [
          ...textures.map((href) => ({
            tag: "link",
            attrs: { rel: "preload", href, as: "image", fetchpriority: "high" },
            injectTo: "head" as const,
          })),
          ...Object.values(bundle)
            .filter((file) => file.type === "asset" && /\.(dat|wasm)$/.test(file.fileName))
            .map((file) => ({
              tag: "link",
              attrs: {
                rel: "preload",
                href: `/${file.fileName}`,
                as: "fetch",
                crossorigin: "",
                ...(file.type === "asset" && file.names.includes("sde.dat") && { fetchpriority: "low" }),
              },
              injectTo: "head" as const,
            })),
        ];
      },
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    serveFiles("images", imagesDir),
    serveFiles("hologram", hologramDir),
    preload(),
  ],
  define: {
    "import.meta.env.EVESHIPFIT_VERSION": JSON.stringify(version),
    "import.meta.env.EVESHIPFIT_SDE_VERSION": JSON.stringify(packageVersion("@eveshipfit/sde")),
    "import.meta.env.EVESHIPFIT_IMAGES_VERSION": JSON.stringify(packageVersion("@eveshipfit/images")),
    "import.meta.env.EVESHIPFIT_HOLOGRAM_VERSION": JSON.stringify(packageVersion("@eveshipfit/hologram")),
  },
  build: {
    target: "es2024",
    rolldownOptions: {
      input: {
        main: fileURLToPath(new URL("index.html", import.meta.url)),
        og: fileURLToPath(new URL("og.html", import.meta.url)),
        notFound: fileURLToPath(new URL("404.html", import.meta.url)),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
