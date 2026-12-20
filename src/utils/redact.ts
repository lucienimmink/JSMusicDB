/**
 * Takes out what must not end up in a log: tokens, media addresses, query
 * strings and credentials in an address. The server does the same with what it
 * gets (src/modules/clientReports.ts in node-mp3stream). The patterns have
 * limits, so that long text without spaces does not take them forever.
 */
export const redact = (text: string): string =>
  text
    .replace(/\beyJ[\w-]{5,}(?:\.[\w-]*){0,2}/g, '[token]')
    .replace(/\b(Bearer|Token)\s+[\w.~+/=-]{8,}/gi, '$1 [token]')
    .replace(/(\/api\/media\/)[\w-]+/g, '$1[token]')
    .replace(/\b([a-z][a-z0-9+.-]{0,19}:\/\/)[^\s/@]{1,200}@/gi, '$1')
    // up to the line and column of a stack trace
    .replace(
      /(\/[^\s?#"'<>()]{0,500})\?[^\s"'<>()]*?(?=(?::\d{1,9}){0,2}(?:[\s"'<>()]|$))/g,
      '$1',
    )
    .replace(
      /\b(jwt|sk|api_?key|api_?sig|(?:refresh|access)?_?token|password|secret)(["']?\s*[=:]\s*["']?)[^\s"'&,;}]+/gi,
      '$1$2[removed]',
    );
