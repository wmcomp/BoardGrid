# AGENTS.md

You are an expert in JavaScript and TypeScript, Rsbuild, and web application development. You write maintainable, performant, and accessible code.

## Requirements

- Use npm 10+ and Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` for development and tests. The `devEngines.runtime` range in `package.json` accounts for jsdom. The built package declares Node.js 22+ and expects React 19 and React DOM 19 as peers.
- Run `npm ci` from the repository root. The package test installs the archive and peer dependencies in a temporary project. Browser tests and benchmarks use a local Chrome installation through Playwright. Set `CHROME_PATH` to use another Chrome or Chromium executable. For the compatibility suite, install the other engines with `./node_modules/.bin/playwright-core install firefox webkit`.
- In sandboxed Codex sessions on macOS, request approval to run `npm run test:browser`, `npm run bench` and any direct Playwright launch of local Chrome outside the Codex sandbox on the first attempt. Chrome can abort during macOS application registration inside the sandbox. Keep browser settings unchanged.
- Both builds target Chrome and Edge 105+, Firefox 121+ and Safari 16+ per `browserslist`. The grid uses container units (`cqw`) and `:has()`. Demo dialogs use `showModal()`.

## Architecture

- Define one React component per `<Name>.tsx` file, including helpers. Use the same PascalCase name for the file and component. Put functions and hooks that need no JSX in `.ts` files. Keep type aliases and interfaces in adjacent `.ts` files, such as `src/components/BoardGrid/props.ts`.
- Keep module constants, defaults and static data in the nearest `constant.ts`. Keep computed values local to the function that uses them. React contexts and mutable runtime objects belong with their owning module.
- Put each reusable component in `src/components/<Name>/<Name>.tsx`. Keep its helpers, types and styles alongside it. Explicitly export the supported components, methods and types from `src/components/<Name>/index.ts`.
- Import other modules through their public `index.ts`, even within the same layer. Inside a module, import sibling files directly to avoid cycles. Use `.js` extensions for relative TypeScript imports and re-exports in the library so its ESM declarations resolve under NodeNext.
- Pure UI receives data and callbacks through props. Keep local interaction details such as focus, hover and drag previews in the component. Keep application state, persistence orchestration and subscriptions out of pure UI.

### Library

Build the library and demo separately. Keep demo data, storage, routing, global styles and application state out of the library.

| Public import | Source | Output |
| --- | --- | --- |
| `@vauweb/board-grid` | `src/components/index.ts` | `lib/index.js` and `lib/index.d.ts` |
| `@vauweb/board-grid/core` | `src/components/BoardGrid/core.ts` | `lib/core.js` and `lib/BoardGrid/core.d.ts` |
| `@vauweb/board-grid/style.css` | Component styles and `src/components/BoardGrid/style.css.d.ts` | `lib/style.css` and `lib/style.css.d.ts` |

Keep the core entry usable without React, the DOM, CSS or other runtime imports. Rsbuild bundles the ESM entries and CSS. TypeScript emits declarations using `tsconfig.lib.json`. The MIT package builds via `prepack` on `npm pack`. The archive includes `lib/`, `package.json`, `LICENSE`, `README.md` and `ROADMAP.md`.

### Demo

The demo starts in `src/demo/index.tsx`. It mounts the router, loads the global demo styles and builds into `dist/`. Use the same public APIs as package consumers through the source modules `src/components/BoardGrid` and `src/components/ResponsiveBoardGrid`. Component imports load their CSS modules automatically. When migrating code from the original demo, replace `src/BoardGrid` imports with `src/components/BoardGrid` and import `LayoutItem` from the same module as `BoardGrid`.

| Directory under `src/demo/` | Responsibility | Allowed dependencies within the project |
| --- | --- | --- |
| `components/` | Pure UI for the demo | Other pure components, model data, types and pure functions, library API |
| `model/` | Dashboard data, operations, history and storage adapters without JSX | Other model modules and library API |
| `entity/` | Components connected to context or a store, providers and state hooks | Other entities, demo components, model and library API |
| `page/` | Page composition and placement of providers | Entities and demo components |
| `route/` | URL matching, links and page selection | Pages and example data from the model |

## Verification

Run lint, type checking, tests and both builds after moving modules or changing public exports. Update `tests/architecture.test.ts` when changing an architectural rule. It checks layer boundaries, public imports, component names, type placement and module constants. Biome checks for import cycles.

`tests/package.ts` checks that relative links in both packaged Markdown files resolve inside the archive. Use repository URLs for files outside the archive. Each `ts` or `tsx` block in the README compiles separately as a strict ESM consumer under Bundler and NodeNext. Include an import from `'@vauweb/board-grid'` or `'@vauweb/board-grid/core'` in each block. The test also executes the `ts` examples in Node.js and checks the core bundle in isolation.

The [npm aliases](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) in `package.json` let `tsc` use TypeScript 7 for checks and declarations while the architecture tests import the TypeScript 6 API from `typescript`. jsdom stays on 31.2.x because Rstest 0.12.6 loads `jsdom/lib/generated/idl/utils`, which jsdom 31.3 removed.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the demo at [localhost:3000](http://localhost:3000). |
| `npm run storybook` | Build the library and start Storybook at [localhost:6006](http://localhost:6006/). |
| `npm run build` | Build the complete Pages site, with the demo in `dist/` and Storybook in `dist/storybook/`. |
| `npm run build:demo` | Build only the demo, clearing `dist/` first. |
| `npm run build:lib` | Build the library, CSS and declarations in `lib/`. |
| `npm run build:storybook` | Build the library and the [Storybook examples](https://wmcomp.github.io/BoardGrid/storybook/) that import it. |
| `npm run preview` | Preview the production demo and Storybook locally. |
| `npm run lint` | Lint `src`, `tests`, `stories` and `.storybook` with Biome. |
| `npm run format` | Format files with Biome. |
| `npm run typecheck` | Check the library, demo, tests and Storybook types. |
| `npm run test` | Run the engine, React, dashboard and architecture tests with Rstest. |
| `npm run test:watch` | Run Rstest in watch mode. |
| `npm run test:package` | Build, install and verify the archive, then save the tested file in `release/`. |
| `npm run test:browser` | Build the Pages site, library and a temporary React app using the packaged CSS, then run browser tests. |
| `npm run test:compatibility` | Run the shared browser scenarios with `BOARD_GRID_BROWSER=firefox`, `webkit` or `chrome` (default). |
| `npm run bench` | Compare direct, hook and virtual grids with 50, 200, 500 and 1,000 cards. |

The benchmark reports DOM card counts and median layout, mount, move and resize timings. It also measures Tab handling and scroll frame intervals for 1,000 and 10,000 virtualized static charts with `isItemFocusable`. CPU throttling defaults to off. Use `CPU_THROTTLE=6 npm run bench` for a sixfold slowdown.

## GitHub Pages

`.github/workflows/pages.yml` runs lint, type checks, tests, package checks and browser tests on pull requests, pushes to `main` and manual runs. After successful verification on `main` outside a pull request, the deploy job publishes the verified `dist/` artifact to the root of `gh-pages`. Keep `dist/` ignored on `main`. The relative asset prefix in `rsbuild.config.ts` supports both a site root and the [project subdirectory](https://wmcomp.github.io/BoardGrid/).

1. After the first push to `main`, wait for **Actions → Verify BoardGrid and deploy demo** to create `gh-pages`.
2. In **Settings → Pages → Build and deployment**, select **Deploy from a branch**, `gh-pages` and **/ (root)**, then save.
3. Subsequent deployments request a Pages build automatically. For a manual deployment, select **Actions → Verify BoardGrid and deploy demo → Run workflow** on `main`.

## Docs

- [Rsbuild](https://rsbuild.rs/llms.txt)
- [Rspack](https://rspack.rs/llms.txt)
- [Rstest](https://rstest.rs/llms.txt)
