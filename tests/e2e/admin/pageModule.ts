import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";

const resolved = (from: string, specifier: string): string =>
  `${specifier.startsWith("#shared/") ? specifier.replace("#shared", "shared") : join(dirname(from), specifier)}.ts`;

/** The source of every module the entry needs, itself included, as CommonJS. */
function collect(path: string, sources: Record<string, string>): Record<string, string> {
  if (sources[path]) return sources;
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const imports: string[] = [];
  const source = outputText.replace(/require\("([^"]+)"\)/g, (_, specifier: string) => {
    const file = resolved(path, specifier);
    imports.push(file);
    return `require(${JSON.stringify(file)})`;
  });
  return imports.reduce((all, file) => collect(file, all), { ...sources, [path]: source });
}

/** A script that runs a module of the app in a page and leaves its exports in `window[name]`. */
export function pageModule(entry: string, name: string): string {
  return `{
    const sources = ${JSON.stringify(collect(entry, {}))};
    const loaded = {};
    const require = (path) => {
      if (!loaded[path]) {
        loaded[path] = {};
        new Function("exports", "require", sources[path])(loaded[path], require);
      }
      return loaded[path];
    };
    window[${JSON.stringify(name)}] = require(${JSON.stringify(entry)});
  }`;
}
