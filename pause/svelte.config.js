import ts from 'typescript';

// A tiny, dependency-free TypeScript preprocessor. It keeps the local toolchain light and
// avoids a postinstall build step entirely.
const compilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  isolatedModules: true,
  verbatimModuleSyntax: false,
  sourceMap: true,
  inlineSources: true,
  useDefineForClassFields: true,
};

/** @type {import('svelte/compiler').PreprocessorGroup} */
const typescript = {
  script({ content, attributes, filename }) {
    if (attributes.lang !== 'ts') return;
    const result = ts.transpileModule(content, {
      compilerOptions,
      fileName: filename.endsWith('.ts') ? filename : `${filename}.ts`,
      reportDiagnostics: false,
    });
    return {
      code: result.outputText,
      map: result.sourceMapText,
      dependencies: [],
    };
  },
};

export default {
  preprocess: typescript,
};
