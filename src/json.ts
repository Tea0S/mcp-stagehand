/**
 * JSON.parse that keeps Discord snowflakes exact.
 *
 * Snowflakes are 17–20 digit integers; JSON.parse turns any integer past 2^53 into a
 * rounded double, silently changing the id. Integer literals of 16+ digits outside strings
 * are read as strings instead, so ids stay byte-identical whether the API sent them quoted
 * or not.
 */
const BIG_INT_DIGITS = 16;

export function parseJsonKeepSnowflakes<T = unknown>(text: string): T {
  let out = "";
  let i = 0;
  let last = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i]!;
    if (c === '"') {
      i += 1;
      while (i < n && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
      i += 1;
      continue;
    }
    if (c === "-" || (c >= "0" && c <= "9")) {
      const start = i;
      i += 1;
      while (i < n && /[0-9.eE+-]/.test(text[i]!)) i += 1;
      const token = text.slice(start, i);
      if (/^-?\d+$/.test(token) && token.replace("-", "").length >= BIG_INT_DIGITS) {
        out += `${text.slice(last, start)}"${token}"`;
        last = i;
      }
      continue;
    }
    i += 1;
  }
  return JSON.parse(last ? out + text.slice(last) : text) as T;
}

/** True when `v` is a number too large to be an exact id (the caller must send ids as strings). */
export function isLossyId(v: unknown): boolean {
  return typeof v === "number" && Number.isInteger(v) && !Number.isSafeInteger(v);
}
