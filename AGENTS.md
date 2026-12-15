# AGENTS.md

You are an expert in JavaScript and TypeScript, Rsbuild, and web application development. You write maintainable, performant, and accessible code.

## Architecture

- Define one React component per `<Name>.tsx` file, including helpers. Use the same PascalCase name for the file and component. Put functions, hooks and types that need no JSX in `.ts` files.
- Keep module constants, defaults and static data in the nearest `constant.ts`. Keep computed values local to the function that uses them. React contexts and mutable runtime objects belong with their owning module.
- Put each reusable component in `src/components/<Name>/<Name>.tsx`. Keep its helpers, types and styles alongside it. Explicitly export the supported components, methods and types from `src/components/<Name>/index.ts`.
- Import other modules through their public `index.ts`. Inside a module, import sibling files directly to avoid cycles. The library must remain independent of demo data, storage, routing, global styles and application state.
- Pure UI receives data and callbacks through props. Keep local interaction details such as focus, hover and drag previews in the component. Keep application state, persistence orchestration and subscriptions out of pure UI.

### Demo

The demo starts in `src/demo/index.tsx`. It mounts the router and loads the global demo styles.

| Directory under `src/demo/` | Responsibility | Allowed dependencies within the project |
| --- | --- | --- |
| `components/` | Pure UI for the demo | Other pure components, model data, types and pure functions, library API |
| `model/` | Dashboard data, operations, history and storage adapters without JSX | Other model modules and library API |
| `entity/` | Components connected to context or a store, providers and state hooks | Other entities, demo components, model and library API |
| `page/` | Page composition and placement of providers | Entities and demo components |
| `route/` | URL matching, links and page selection | Pages and example data from the model |

Keep the two build entries independent. Run lint, type checking, tests and both builds after moving modules or changing public exports. Update `tests/architecture.test.ts` when changing an architectural rule.

## Commands

- `npm run dev` - Start the dev server
- `npm run build` - Build the app for production
- `npm run build:lib` - Build the library, CSS and type declarations
- `npm run typecheck` - Check source and test types
- `npm run test:package` - Pack the library and verify the README examples with Bundler and NodeNext
- `npm run test:browser` - Build both entries and run browser tests in local Chrome or Chromium (`CHROME_PATH`)
- `npm run preview` - Preview the production build locally

## Docs

- Rsbuild: https://rsbuild.rs/llms.txt
- Rspack: https://rspack.rs/llms.txt

- Rstest: https://rstest.rs/llms.txt

## Tools

### Biome

- Run `npm run lint` to lint your code
- Run `npm run format` to format your code

### Rstest

- Run `npm run test` to run tests
- Run `npm run test:watch` to run tests in watch mode
