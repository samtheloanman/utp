export function sanitizePlainText(input: string): string {
  // Linear O(n) HTML tag & angle-bracket stripper (zero regex backtracking / ReDoS-proof).
  let out = '';
  let tagStart = -1;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '<') {
      tagStart = i;
    } else if (ch === '>') {
      tagStart = -1;
    } else if (tagStart === -1) {
      out += ch;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}
