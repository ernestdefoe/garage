/**
 * Astrolabe (ernestdefoe/astrolabe) writes numbers in the forum's chosen digits. It's optional, so
 * it is looked up when a number is shown rather than imported: without it (or with Western digits)
 * every number comes back exactly as Garage wrote it.
 */
interface AstrolabeApi {
  number(value: number | string): string;
}

function astrolabe(): AstrolabeApi | null {
  // Flarum's registry holds the module's default export itself (an object here); `false` without Astrolabe.
  const module = flarum.reg.checkModule('ernestdefoe-astrolabe', 'common/api') as (AstrolabeApi & { default?: AstrolabeApi }) | false;
  const api = module && (module.default || module);

  return api && typeof api.number === 'function' ? api : null;
}

/** The digits of `text` in the page's digits; separators and everything else untouched. */
export function digits(text: string): string {
  return astrolabe()?.number(text) ?? text;
}
