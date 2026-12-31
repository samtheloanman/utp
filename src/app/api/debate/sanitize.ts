function isHtmlTagOpenChar(code: number): boolean {
  // WHATWG HTML5 §13.2.5.6 tag-open: ASCII alpha, '/', '!', or '?'.
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 47 ||
    code === 33 ||
    code === 63
  );
}

export function sanitizePlainText(input: string): string {
  // Linear O(n) HTML tag stripper: monotonic forward '>' cursor avoids ReDoS
  // while preserving non-tag comparisons like "income < $50,000 per year".
  const len = input.length;
  let out = '';
  let nextGt = -1;
  let noMoreGt = false;

  for (let i = 0; i < len; i++) {
    if (
      !noMoreGt &&
      input.charCodeAt(i) === 60 &&
      i + 1 < len &&
      isHtmlTagOpenChar(input.charCodeAt(i + 1))
    ) {
      if (nextGt <= i + 1) {
        nextGt = i + 2;
        while (nextGt < len && input.charCodeAt(nextGt) !== 62) {
          nextGt++;
        }
        if (nextGt === len) {
          noMoreGt = true;
        }
      }
      if (!noMoreGt) {
        i = nextGt;
        continue;
      }
    }
    out += input[i];
  }
  return out.replace(/\s+/g, ' ').trim();
}
