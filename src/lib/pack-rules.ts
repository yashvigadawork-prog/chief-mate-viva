// Rules about reference packs that need no database or model, so they can be tested. Step 4 and 5 of the fast-start work add the quote checks here.
export type PackLike = { insufficient: boolean };
export type SrcLike = { id: string; kind: 'material' | 'web' };

// A pack that came back "insufficient" is worth ONE more try, with a web result added, but only if no web result was used the first time:
// otherwise the second try would see exactly the same sources and spend a Google request for nothing.
export const shouldRetryWithWeb = (pack: PackLike, srcs: SrcLike[]) => pack.insufficient && !srcs.some(s => s.kind === 'web');
