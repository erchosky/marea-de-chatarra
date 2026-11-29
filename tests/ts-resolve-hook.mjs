import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      try {
        return nextResolve(specifier, context);
      } catch (err) {
        if (context.parentURL?.startsWith('file:')) {
          const parentPath = fileURLToPath(context.parentURL);
          for (const ext of ['.ts', '.mts', '.js', '.mjs']) {
            const candidate = new URL(`${specifier}${ext}`, pathToFileURL(parentPath));
            const fsPath = fileURLToPath(candidate);
            if (existsSync(fsPath) && statSync(fsPath).isFile()) {
              return nextResolve(candidate.href, context);
            }
          }
          const idxTs = new URL(`${specifier}/index.ts`, pathToFileURL(parentPath));
          const idxPath = fileURLToPath(idxTs);
          if (existsSync(idxPath) && statSync(idxPath).isFile()) {
            return nextResolve(idxTs.href, context);
          }
        }
        throw err;
      }
    }
    return nextResolve(specifier, context);
  },
});
