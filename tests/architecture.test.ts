import { expect, test } from '@rstest/core';
import ts from 'typescript';

const dependencies: Record<string, string[]> = {
  components: [],
  'demo/components': ['components', 'demo/model'],
  'demo/entity': ['components', 'demo/components', 'demo/model'],
  'demo/model': ['components'],
  'demo/page': ['demo/components', 'demo/entity'],
  'demo/route': ['demo/page', 'demo/model'],
};

const files = ts.sys
  .readDirectory('src', ['.ts', '.tsx'])
  .filter((file) => !file.endsWith('.d.ts') && file !== 'src/demo/index.tsx')
  .map((file) =>
    ts.createSourceFile(
      file,
      ts.sys.readFile(file) ?? '',
      ts.ScriptTarget.Latest,
    ),
  );

function layer(path: string) {
  return Object.keys(dependencies).find((name) =>
    path.startsWith(`src/${name}/`),
  );
}

function moduleRoot(path: string) {
  const name = layer(path);
  if (!name) throw new Error(`No layer defined for ${path}`);
  const base = `src/${name}`;
  return name === 'demo/route'
    ? base
    : `${base}/${path.slice(base.length + 1).split('/')[0]}`;
}

function checkImport(file: string, target: string) {
  const from = layer(file);
  const to = layer(target);
  const message = `${file} imports ${target}`;
  if (!from || !to) throw new Error(message);
  if (from !== to) expect(dependencies[from], message).toContain(to);
  const destination = moduleRoot(target);
  if (
    moduleRoot(file) !== destination &&
    target !== `${destination}/index.ts`
  ) {
    throw new Error(`${message} instead of ${destination}/index.ts`);
  }
}

test('demo modules expose only their index, including within the same layer', () => {
  const entity = 'src/demo/entity/Dashboard/CardSettings.tsx';
  const model = 'src/demo/model/dashboard';
  expect(() => checkImport(entity, `${model}/actions.ts`)).toThrow(/index\.ts/);
  expect(() =>
    checkImport(`${model}/actions.ts`, 'src/demo/model/sales/constant.ts'),
  ).toThrow(/index\.ts/);
  checkImport(entity, `${model}/index.ts`);
  checkImport(`${model}/actions.ts`, `${model}/cards.ts`);
});

test('imports respect layer boundaries and public module APIs', () => {
  expect(files.length).toBeGreaterThan(0);
  const options = { moduleResolution: ts.ModuleResolutionKind.Bundler };
  for (const { fileName: file, text } of files) {
    const from = layer(file);
    if (!from) throw new Error(`No layer defined for ${file}`);
    const imports = ts.preProcessFile(text).importedFiles;
    for (const { fileName } of imports) {
      if (!fileName.startsWith('.')) continue;
      const { resolvedModule } = ts.resolveModuleName(
        fileName,
        file,
        options,
        ts.sys,
      );
      if (!resolvedModule) continue;
      checkImport(file, resolvedModule.resolvedFileName);
    }
  }
});

test('each component file defines one component named after the file', () => {
  for (const source of files) {
    const file = source.fileName;
    if (!file.endsWith('.tsx')) continue;
    const names = source.statements.flatMap((statement) => {
      if (
        (ts.isFunctionDeclaration(statement) ||
          ts.isClassDeclaration(statement)) &&
        statement.name
      )
        return [statement.name.text];
      if (ts.isVariableStatement(statement)) {
        return statement.declarationList.declarations.map((declaration) =>
          declaration.name.getText(source),
        );
      }
      return [];
    });
    const components = names.filter((name) => /^[A-Z]/.test(name));
    expect(components, file).toEqual([
      file.slice(file.lastIndexOf('/') + 1, -4),
    ]);
  }
});

test('type aliases and interfaces belong in .ts files', () => {
  for (const source of files) {
    if (!source.fileName.endsWith('.tsx')) continue;
    function visit(node: ts.Node) {
      if (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) {
        throw new Error(
          `Move ${node.name.text} from ${source.fileName} to a .ts file`,
        );
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
});

test('module-level data belongs in constant.ts', () => {
  for (const source of files) {
    if (source.fileName.endsWith('/constant.ts')) continue;
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const { name, initializer } of statement.declarationList
        .declarations) {
        if (!initializer) continue;
        // Calls and constructors include React contexts and runtime registries.
        if (
          ts.isCallExpression(initializer) ||
          ts.isNewExpression(initializer) ||
          ts.isArrowFunction(initializer) ||
          ts.isFunctionExpression(initializer)
        )
          continue;
        throw new Error(
          `Move ${name.getText(source)} from ${source.fileName} to constant.ts`,
        );
      }
    }
  }
});
