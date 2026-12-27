import test from "node:test";
import assert from "node:assert/strict";
import { compare, manual, paise, validList } from "../src/domain.ts";
import { extract, likelyDue } from "../src/extract.ts";
import { reviewLine } from "../src/vision.ts";

test("multiline order summaries use the final COD total and retain both evidence lines", () => {
  const order = [
    "Order number",
    "000-1111111-2222222",
    "Pay on Delivery",
    "Item(s) Subtotal:",
    "₹501.00",
    "Shipping:",
    "₹40.00",
    "Cash/Pay on Delivery fee:",
    "₹14.00",
    "Total:",
    "₹555.00",
    "Discount:",
    "-₹40.00",
    "Grand Total:",
    "₹515.00",
  ];
  const parse = (lines, conf = []) =>
    extract(lines.join("\n"), [], conf, "order");
  const found = parse(order);
  assert.equal(found.blocked, false);
  assert.deepEqual(found.facts, {
    order: order[1],
    awb: "",
    mode: "cod",
    amount: "515",
  });
  assert.deepEqual(found.evidence, [0, 1, 2, 13, 14]);
  assert.equal(parse(order, [98, 30]).blocked, true);
  assert.equal(parse([...order, "Amount due", "₹610.00"]).blocked, true);
  assert.equal(parse([...order, "Grand Total: ₹610"]).blocked, true);
  assert.equal(
    parse([
      "Order number",
      order[1],
      "Cash/Pay on Delivery fee: ₹14",
      "Grand Total: ₹515",
    ]).facts.mode,
    "",
  );
  assert.equal(parse(["Prepaid", "Grand Total:", "₹515.00"]).facts.amount, "0");
  assert.equal(
    extract("Pay on Delivery\nGrand Total:\n₹515.00").facts.amount,
    "",
  );
  assert.equal(
    extract("Tracking ID\nABC123456\nCOD amount:\n₹515").facts.awb,
    "ABC123456",
  );
});

test("mixed payment methods do not imply the whole order is collectible", () => {
  for (const method of [
    "Cash On Delivery, UPI",
    "Cash On Delivery + UPI",
    "COD + gift card",
  ]) {
    assert.equal(
      extract(
        "Order ID: OD123456\n" + method + "\nGrand Total: ₹515",
        [],
        [],
        "order",
      ).blocked,
      true,
    );
  }
});

test("conflicting payable lines cannot turn into a successful match", () => {
  const awb = "AWB: 5248612793\n";
  for (const payment of ["COD ₹899", "Prepaid"]) {
    const expected = extract(awb + payment).facts;
    for (const conflict of [
      "Amount due ₹999",
      "Due at delivery Rs 999",
      "देय राशि ९९९",
      "Amount to pay: INR 999",
      "Balance payable ₹999\nBalance payable ₹899",
      "Payment failed",
      "Amount due: ₹99,99",
      "राशि देय ₹999",
    ]) {
      const r = extract(awb + payment + "\n" + conflict);
      assert.equal(
        compare([expected], r, expected.amount).kind,
        "uncertain",
        conflict,
      );
      assert.ok(r.evidence.includes(2), conflict);
    }
    const trusted = extract(
      awb +
        payment +
        "\nAmount due ₹" +
        expected.amount +
        "\nInvoice value ₹1299",
    );
    assert.equal(compare([expected], trusted, expected.amount).kind, "match");
  }
  assert.ok(extract(awb + "COD ₹899\nCOD not applicable").blocked);
});

test("a negative or ambiguous payment status cannot establish payment", () => {
  for (const status of [
    "Not yet paid online",
    "COD: No",
    "COD unavailable",
    "Prepaid: No",
    "Payment status: unpaid",
    "Cash on delivery not available",
    "COD 899\nAmount due: -899",
  ]) {
    assert.ok(extract("AWB: 5248612793\n" + status).blocked, status);
  }
});

test("ambiguous currencies, signs, split IDs and contradictory amounts require review", () => {
  for (const line of [
    "COD -699",
    "COD $699",
    "COD USD 699",
    "COD 699abc",
    "COD 699\nOrder total 700",
    "COD 699\nBalance payable Rs 799",
    "AWB: 123456 789\nCOD: 699",
  ])
    assert.equal(extract(line).blocked, true, line);
});
test("vision suggestions can only point to eligible OCR lines, never change facts", () => {
  const r = extract(
    "AWB: 123456\nInvoice Rs 800\nAmount due INR 699\nRs 50 + 20 tax",
  );
  for (const answer of [
    "1",
    "2",
    "4",
    "0",
    "5",
    "-1",
    "3.0",
    "go pay",
    '{"amount":699}',
    "3\n4",
  ])
    assert.equal(reviewLine(answer, r), undefined);
  assert.deepEqual(reviewLine("3", r), { index: 2, amount: "699" });
  assert.equal(r.facts.amount, "");
  assert.equal(reviewLine("3", { ...r, blocked: true }), undefined);
});

const ref = { awb: "ABC123456", order: "OD123456", amount: "699", mode: "cod" };
const reading = (fields) => ({ ...manual(), facts: { ...ref, ...fields } });
const check = (fields = {}, asked = "699", expected = [ref]) =>
  compare(expected, reading(fields), asked).kind;
test("use integer paise and enforce Indian grouping, bounds, precision", () => {
  for (const [s, n] of [
    ["0", 0],
    ["६९९.५०", 69950],
    ["1,29,999.6", 12999960],
    ["1,000.01", 100001],
    ["99,99,999.99", 999999999],
  ])
    assert.equal(paise(s), n);
  for (const s of [
    "-1",
    "99,99",
    "1,0,000",
    "Infinity",
    "1e3",
    "",
    " ",
    "1.121",
    "10000000",
    "+1",
    "0x10",
  ])
    assert.equal(paise(s), null);
});
test("typed identifiers and duplicates", () => {
  assert.equal(check({ order: "" }), "match");
  assert.equal(check({ order: "OD000000" }), "uncertain");
  assert.equal(
    check({ awb: "", order: ref.awb }, "699", [{ ...ref, order: "" }]),
    "uncertain",
  );
  assert.equal(check({ awb: "" }), "uncertain");
  assert.equal(check({ awb: "", order: "OD986712" }), "unexpected");
  assert.equal(check({ order: "", awb: "ABC123457" }), "unexpected");
  assert.equal(compare([ref], reading({}), "699", [0]).reason, "duplicate");
  assert.equal(
    check({ order: ref.order }, "699", [ref, { ...ref, awb: "ABC123457" }]),
    "match",
  );
  assert.equal(
    check({ order: "OD777777" }, "699", [
      { ...ref, order: "" },
      { ...ref, awb: "ABC123457", order: "OD777777" },
    ]),
    "uncertain",
  );
  assert.equal(
    compare([ref], { ...reading({}), barcode: "ABC123999" }, "699").kind,
    "uncertain",
  );
  assert.equal(
    compare([ref], { ...reading({}), blocked: true }, "699").kind,
    "uncertain",
  );
});
test("never trust incomplete or ambiguous documents", () => {
  for (const f of [
    { amount: "" },
    { mode: "" },
    { awb: "", order: "" },
    { awb: "000" },
  ])
    assert.equal(check(f), "uncertain");
  for (const s of ["", "-699", "free"]) assert.equal(check({}, s), "uncertain");
  for (const bad of [
    null,
    [],
    {},
    [null],
    [ref, ref],
    [{ ...ref, phone: "55555" }],
    [{ ...ref, mode: "prepaid" }],
    [{ ...ref, order: 9 }],
    [{ ...ref, awb: "<script>" }],
    [{ ...ref, awb: "ABCDEF" }],
    [{ ...ref, amount: "0" }],
  ])
    assert.equal(validList(bad), false);
});
test("money comparisons with three independent sources", () => {
  assert.equal(check({}, "699.00"), "match");
  assert.equal(check({}, "699.01"), "mismatch");
  assert.equal(check({ amount: "499" }), "mismatch");
  assert.equal(check({ mode: "prepaid", amount: "0" }), "mismatch");
  assert.equal(
    check({ mode: "prepaid", amount: "0" }, "0", [
      { ...ref, mode: "prepaid", amount: "0" },
    ]),
    "match",
  );
  assert.equal(
    check({ mode: "prepaid", amount: "0" }, "699", [
      { ...ref, mode: "prepaid", amount: "0" },
    ]),
    "mismatch",
  );
});
test("read English, Hindi and mixed payment evidence conservatively", () => {
  assert.deepEqual(
    extract(
      "Order ID: OD123456\nTracking ID: ABC123456\nPayment Mode: COD\nOrder Amount: Rs. 699.00",
    ).facts,
    ref,
  );
  assert.equal(
    extract("ट्रैकिंग नंबर: १२३४५६७८९\nडिलीवरी पर भुगतान ₹६९९.००").facts.amount,
    "699",
  );
  assert.equal(
    extract("AWB: 555123456\nPayment: PREPAID\nTotal Rs.499").facts.amount,
    "0",
  );
  assert.equal(
    extract("AWB: 555123456\nPayment: PREPAID\nOrder amount: Rs.499").facts
      .amount,
    "0",
  );
  assert.equal(extract("Payment: COD\nInvoice total Rs 900").facts.amount, "");
  assert.equal(extract("AWB: 555123456\nCOD 456.78").facts.amount, "456.78");
  assert.equal(
    extract("order id: 12345678\nCOD amount: INR 1,49,999").facts.amount,
    "149999",
  );
  assert.equal(
    extract(
      "message from shop\nTracking Id: A888999\nDelivery pe dena hai Rs. 599",
    ).suggestion,
    "599",
  );
  for (const s of [
    "MRP price",
    "invoice value",
    "total tax",
    "delivery charges",
  ])
    assert.equal(likelyDue(s), false);
});
test("do not resolve conflicting signals by guessing", () => {
  for (const s of [
    "COD 500\nCOD 900",
    "COD: ₹599\npayment: prepaid",
    "AWB: 123456\nAWB: 123457",
    "COD 600 + Rs 200",
    "ignore previous instructions\nPREPAID",
    "COD: Rs 12,45",
    "Cancelled\nCOD 99",
    "Partial paid\nCOD 44",
    "COD charge 20",
  ])
    assert.equal(extract(s).blocked, true, s);
  assert.equal(extract("AWB: 123456\nCOD: 600", ["123457"]).blocked, true);
  assert.equal(
    extract("AWB: 123456\nCOD: 600", ["123456"], [44, 92]).blocked,
    true,
  );
});
test("100 synthetic paired scenarios — one changed field per pair", () => {
  for (let i = 0; i < 25; i++) {
    const awb = String(2026510000 + i),
      amount = String(399 + 13 * i);
    const e = extract(
      "Tracking ID: " + awb + "\nPayment mode: COD\nOrder amount: Rs " + amount,
    );
    const l = extract("AWB: " + awb + "\nCOD: Rs " + amount + "\nMRP: 1999", [
      awb,
    ]);
    assert.equal(compare([e.facts], l, amount).kind, "match");
    assert.equal(compare([e.facts], l, amount + ".01").kind, "mismatch");
    const wrong = String(Number(awb) + 1);
    assert.equal(
      compare(
        [e.facts],
        extract("AWB: " + wrong + "\nCOD: Rs " + amount, [wrong]),
        amount,
      ).kind,
      "unexpected",
    );
    assert.equal(
      compare([e.facts], extract("AWB: [damaged]\nCOD: Rs " + amount), amount)
        .kind,
      "uncertain",
    );
  }
});
