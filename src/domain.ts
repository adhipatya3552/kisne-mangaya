export type Facts = {
  awb: string;
  order: string;
  mode: "" | "cod" | "prepaid";
  amount: string;
};
export const empty = (): Facts => ({
  awb: "",
  order: "",
  mode: "",
  amount: "",
});
export type Reading = {
  facts: Facts;
  blocked: boolean;
  barcode?: string;
  lines: string[];
  evidence: number[];
  photo?: string;
  name?: string;
  original?: File;
  bilingual?: boolean;
  suggestion?: string;
  edited?: boolean;
};
export const manual = (): Reading => ({
  facts: empty(),
  blocked: false,
  lines: [],
  evidence: [],
});
export function digits(s: string) {
  return s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
}
export function paise(s: string): number | null {
  const str = digits(s.trim());
  if (
    !/^(?:\d{1,7}|\d{1,3}(?:,\d{3}){1,2}|\d{1,2},\d{2},\d{3})(?:\.\d{1,2})?$/.test(
      str,
    )
  )
    return null;
  const [whole, decimal = ""] = str.replaceAll(",", "").split(".");
  const n = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  return n <= 999999999 ? n : null;
}
export function money(s: string) {
  const n = paise(s);
  return n === null
    ? "—"
    : "₹" +
        (n / 100).toLocaleString("en-IN", {
          minimumFractionDigits: n % 100 ? 2 : 0,
        });
}
export function validId(id: string) {
  return /^(?=.*\d)[A-Z0-9][A-Z0-9_-]{4,46}[A-Z0-9]$/.test(id);
}
export function validFacts(f: Facts) {
  return (
    (f.awb !== "" || f.order !== "") &&
    (!f.awb || validId(f.awb)) &&
    (!f.order || validId(f.order)) &&
    ((f.mode === "prepaid" && f.amount === "0") ||
      (f.mode === "cod" && (paise(f.amount) ?? 0) > 0))
  );
}
export function shipmentKey(f: Facts) {
  return f.awb ? "awb:" + f.awb : "order:" + f.order;
}
export function needsReview(reading: Reading) {
  return (
    reading.blocked ||
    !!(reading.barcode && reading.barcode !== reading.facts.awb)
  );
}
export function validList(a: unknown): a is Facts[] {
  return (
    Array.isArray(a) &&
    a.length > 0 &&
    a.length <= 6 &&
    a.every(
      (f) =>
        !!f &&
        typeof f === "object" &&
        Object.keys(f).length === 4 &&
        Object.keys(empty()).every(
          (k) => typeof f[k] === "string" && f[k].length <= 48,
        ) &&
        validFacts(f),
    ) &&
    a.every((f, i) =>
      a
        .slice(i + 1)
        .every(
          (g) =>
            !(f.awb && f.awb === g.awb) &&
            !(f.order && f.order === g.order && (!f.awb || !g.awb)),
        ),
    )
  );
}
export type Verdict = {
  kind: "match" | "unexpected" | "mismatch" | "uncertain";
  reason:
    | "ok"
    | "reference"
    | "unclear"
    | "evidence"
    | "conflict"
    | "payment"
    | "asked"
    | "missing"
    | "duplicate";
  index?: number;
};
export function compare(
  list: Facts[],
  reading: Reading,
  asked: string,
  used: number[] = [],
): Verdict {
  const { awb, order, amount, mode } = reading.facts;
  const unclear: Verdict = { kind: "uncertain", reason: "unclear" };
  if (needsReview(reading)) return { kind: "uncertain", reason: "evidence" };
  if (
    !validList(list) ||
    paise(asked) === null ||
    (!awb && !order) ||
    (awb && !validId(awb)) ||
    (order && !validId(order))
  )
    return unclear;
  const hits = list
    .map((e, index) => ({ e, index }))
    .filter(({ e }) => (awb && e.awb === awb) || (order && e.order === order));
  if (!hits.length) {
    if (list.some((e) => !((e.awb && awb) || (e.order && order))))
      return unclear;
    return { kind: "unexpected", reason: "reference" };
  }
  const exact = hits.filter(
    ({ e }) =>
      (!awb || !e.awb || awb === e.awb) &&
      (!order || !e.order || order === e.order),
  );
  if (exact.length !== 1) return { kind: "uncertain", reason: "conflict" };
  const { e, index } = exact[0];
  // Only sibling shipments sharing the same order can be disambiguated by AWB.
  if (
    (e.awb && !awb) ||
    (hits.length > 1 &&
      !(
        order &&
        e.order === order &&
        awb &&
        e.awb === awb &&
        hits.every((h) => h.e.order === order)
      ))
  )
    return unclear;
  if (used.includes(index))
    return { kind: "uncertain", reason: "duplicate", index };
  if (paise(asked) !== paise(e.amount))
    return { kind: "mismatch", reason: "asked", index };
  if (
    (mode && mode !== e.mode) ||
    (paise(amount) !== null && paise(amount) !== paise(e.amount))
  )
    return { kind: "mismatch", reason: "payment", index };
  if (!validFacts(reading.facts))
    return { kind: "uncertain", reason: "missing", index };
  return { kind: "match", reason: "ok", index };
}
