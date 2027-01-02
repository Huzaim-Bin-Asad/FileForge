import { registerHooks } from "node:module";

// The app's imports leave out ".ts", which Next resolves and Node doesn't. Node
// also can't see the named exports of these CommonJS packages, so list them.
const NAMED = { "pdf-lib": "PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFStream, PDFString, StandardFonts, degrees, rgb" };
registerHooks({
  resolve(specifier, context, next) {
    if (NAMED[specifier]) {
      const { url } = next(specifier, context);
      const code = `import m from ${JSON.stringify(url)}; export const { ${NAMED[specifier]} } = m;`;
      return { url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true };
    }
    if (specifier.startsWith("@/")) return next(new URL(`../../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    const ours = !context.parentURL?.includes("/node_modules/") && /^\.\.?\/[^.]+$/.test(specifier);
    return next(ours ? `${specifier}.ts` : specifier, context);
  },
});
