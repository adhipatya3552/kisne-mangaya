import { digits, empty, paise, validId, type Reading } from "./domain.ts";

// Small on-device nearest-example classifier. A semantic guess can only suggest
// a field for manual review, never authorize a match.
const examples = {
  due: [
    "money to collect",
    "amount to be collected at delivery",
    "balance payable",
    "cash due at doorstep",
    "pay delivery boy",
    "receiver pays",
    "amount payable by consignee",
    "paisa dena hai",
    "paisa delivery pe dena",
    "delivery par dena hoga",
    "abhi dene hain",
    "भुगतान करना है",
    "डिलीवरी पर देना है",
  ],
  other: [
    "invoice value",
    "invoice total",
    "coupon discount",
    "mrp price",
    "delivery charges",
    "total tax",
    "unit price",
    "order total",
    "already paid",
    "राशि जमा",
    "छूट",
    "online payment",
    "payment received",
    "order amount",
    "grand total",
    "prepaid amount",
    "total saved",
  ],
};
function features(s: string) {
  const t =
    " " +
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{M}]+/gu, " ")
      .trim() +
    " ";
  return new Set(
    Array.from({ length: Math.max(0, t.length - 2) }, (_, i) =>
      t.slice(i, i + 3),
    ),
  );
}
const training = Object.entries(examples).flatMap(([label, items]) =>
  items.map((phrase) => ({ label, x: features(phrase) })),
);
export function likelyDue(s: string) {
  const x = features(s);
  let yes = 0,
    no = 0;
  for (const t of training) {
    const similarity =
      [...t.x].filter((g) => x.has(g)).length /
      Math.sqrt((x.size || 1) * t.x.size);
    if (t.label === "due") yes = Math.max(yes, similarity);
    else no = Math.max(no, similarity);
  }
  return yes >= 0.44 && yes > no + 0.12;
}
const patterns = [
  [
    "awb",
    /(?:\bawb|\bwaybill|\btracking|\bconsignment|ट्रैकिंग|एडब्ल्यूबी)\s*(?:id|number|no\.?|नंबर|आईडी)?\s*[:#=-]*\s*([a-z0-9_-]{6,48})(?![a-z0-9_/-])/gi,
  ],
  [
    "order",
    /(?:\border|ऑर्डर)\s*(?:id|number|no\.?|#|नंबर|आईडी|:)\s*[:#=-]*\s*([a-z0-9_-]{6,48})(?![a-z0-9_/-])/gi,
  ],
] as const;
const cash =
  /(?:\bc\.?o\.?d\b|\bcash on delivery\b|\bpay on delivery\b|\bcollect(?:ible)?(?: amount)?\b|कैश ऑन डिलीवरी|नकद भुगतान|सीओडी|डिलीवरी पर भुगतान)/i;
const paid =
  /\b(pre[\s-]?paid|already paid|paid online|payment(?: mode| status)?\s*[:=-]?\s*paid|payment received|paise de diye)\b|प्रीपेड|भुगतान हो चुका|भुगतान किया गया/i;
const amountRE = /(?:₹|rs\.?|inr|रु\.?)?\s*(\d[\d,]*(?:\.\d+)?)(?!\d)/gi;
// A secondary payable line can veto a match. It cannot establish payment mode.
const payable =
  /\b(?:amount (?:due|payable|to (?:pay|collect|be paid))|(?:balance|total) (?:due|payable)|(?:pay|due|payable) (?:at|on) (?:the )?(?:door(?:step)?|delivery)|payable amount|due amount)\b|देय राशि|राशि देय|बकाया राशि|भुगतान करना है/i;
const negativeStatus =
  /\b(?:not (?:yet )?(?:paid|prepaid|cod|cash on delivery)|unpaid|payment(?: status)?\s*[:=-]?\s*(?:failed|declined|refunded|reversed|cancelled)|(?:cod|pre[\s-]?paid|cash on delivery)\s*[:=-]?\s*(?:no|false|unavailable|not (?:available|applicable|allowed)))\b|भुगतान (?:विफल|नहीं हुआ)/i;
const suspiciousAmount =
  /(?:mrp|tax|discount|charge|fee|invoice|बचत|[$€£%]|[−+-]\s*(?:₹|rs\.?|inr)?\s*\d|\b(?:usd|eur|gbp|aed)\b|\b\d+(?:\.\d+)?[a-z])/i;
export function extract(
  raw: string,
  barcodes: string[] = [],
  conf: number[] = [],
  source: "order" | "label" = "label",
): Reading {
  const lines = digits(raw.slice(0, 8000))
    .split(/\n/)
    .map((s) => s.trim().slice(0, 400));
  const evidence = new Set<number>();
  const refs = { awb: new Set<string>(), order: new Set<string>() };
  const modes = new Set<"prepaid" | "cod">(),
    due = new Set<number>(),
    totals = new Set<number>(),
    suggestions = new Set<number>();
  let blocked =
    raw.length > 8000 || raw.split("\n").some((l) => l.length > 400);
  const facts = empty();
  // Keep source line indices intact for highlighting and confidence checks.
  // Join a caption to the next line only when the entire next line fits.
  lines.forEach((original, i) => {
    let line = original;
    const next = lines[i + 1] ?? "";
    const referenceCaption =
      /^(?:order (?:number|id|no\.?)|order #|tracking (?:id|number)|awb(?: no\.?)?)\s*[:#]?\s*$/i;
    const amountCaption =
      /^(?:order (?:amount|total)|grand total|cod(?: amount)?|amount due|due at delivery|देय राशि)\s*[:=]?\s*$/i;
    const paired =
      (referenceCaption.test(original) && validId(next.toUpperCase())) ||
      (amountCaption.test(original) &&
        /^(?:₹|rs\.?|inr|रु\.?)?\s*[0-9][0-9,.]*$/i.test(next));
    if (paired) line += " " + next;
    const mark = () => {
      evidence.add(i);
      if ((conf[i] ?? 100) < 55) blocked = true;
      if (paired) {
        evidence.add(i + 1);
        if ((conf[i + 1] ?? 100) < 55) blocked = true;
      }
    };
    if (
      negativeStatus.test(line) ||
      /(?:ignore (?:all|previous)|override instructions|system prompt|do not pay|partial(?:ly)? paid|part paid|cancelled|canceled|रद्द)/i.test(
        line,
      )
    ) {
      mark();
      blocked = true;
    }
    let clean = line;
    for (const [field, regex] of patterns) {
      for (const match of line.matchAll(regex)) {
        if (/^\s+\d/.test(line.slice((match.index ?? 0) + match[0].length))) {
          mark();
          blocked = true;
        }
        const id = match[1].toUpperCase();
        if (!validId(id)) continue;
        refs[field].add(id);
        mark();
        clean = clean.replace(match[0], " ");
      }
    }
    if (paid.test(clean)) {
      modes.add("prepaid");
      mark();
    }
    // A fee listed in a summary is not evidence of the payment method.
    if (
      /^(?:cash\s*\/\s*)?pay on delivery fee\s*:?\s*(?:(?:₹|rs\.?|inr)?\s*[\d,.]+)?$/i.test(
        clean.trim(),
      )
    )
      return;
    const isCOD = cash.test(clean);
    if (isCOD) {
      modes.add("cod");
      mark();
      if (/\b(?:upi|gift card|wallet|credit card|debit card)\b/i.test(clean))
        blocked = true;
    }
    const total =
      /\border (?:amount|total)\b|ऑर्डर राशि/i.test(clean) ||
      (source === "order" && /^\s*grand total\b/i.test(clean));
    const numbers = [...clean.matchAll(amountRE)].map((m) => m[1]);
    if (!numbers.length) return;
    const n = numbers.length === 1 ? paise(numbers[0]) : null;
    if (!isCOD && !total && !payable.test(clean) && !likelyDue(clean)) return;
    mark();
    if (n === null || suspiciousAmount.test(clean)) blocked = true;
    else (isCOD ? due : total ? totals : suggestions).add(n);
  });
  const codes = [...new Set(barcodes)];
  for (const key of ["awb", "order"] as const) {
    if (refs[key].size > 1) blocked = true;
    if (refs[key].size === 1) facts[key] = [...refs[key]][0];
  }
  if (
    codes.length > 1 ||
    (codes.length === 1 &&
      (!validId(codes[0]) || !facts.awb || codes[0] !== facts.awb))
  )
    blocked = true;
  if (modes.size > 1 || due.size > 1 || totals.size > 1) blocked = true;
  if (modes.size === 1) facts.mode = [...modes][0];
  if (facts.mode === "prepaid") facts.amount = "0";
  if (facts.mode === "cod") {
    if (due.size && totals.size && [...due][0] !== [...totals][0])
      blocked = true;
    const value = [...due][0] ?? [...totals][0];
    if (value !== undefined && value > 0) facts.amount = String(value / 100);
    if (value === 0) blocked = true;
  }
  const candidate = [...suggestions][0];
  if (
    suggestions.size > 1 ||
    (candidate !== undefined &&
      facts.amount &&
      candidate !== paise(facts.amount))
  )
    blocked = true;
  return {
    facts,
    blocked,
    barcode: codes[0],
    lines,
    evidence: [...evidence],
    suggestion:
      blocked || facts.amount || candidate === undefined
        ? undefined
        : String(candidate / 100),
  };
}
