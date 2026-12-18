import { describe, expect, it } from "vitest";
import {
  BANK_PARSERS,
  accessParser,
  detectBank,
  genericParser,
  gtbankParser,
  isCreditAlert,
  moniepointParser,
  opayParser,
  parseAlert,
  parseCreditAlert,
  parseDecimalToKobo,
  zenithParser,
} from "@/lib/parsers";
import accessFixtures from "../fixtures/alerts/access.json";
import genericFixtures from "../fixtures/alerts/generic.json";
import gtbankFixtures from "../fixtures/alerts/gtbank.json";
import moniepointFixtures from "../fixtures/alerts/moniepoint.json";
import opayFixtures from "../fixtures/alerts/opay.json";
import zenithFixtures from "../fixtures/alerts/zenith.json";

type AlertFixture = {
  id: string;
  source: string;
  text: string;
  expected: {
    bank: string;
    amount: number;
    currency: string;
    direction: "credit" | "debit";
    senderName: string | null;
    reference: string | null;
    timestamp: string | null;
  };
};

const fixtureGroups: Array<{
  name: string;
  parser: (text: string) => ReturnType<typeof parseAlert>;
  fixtures: AlertFixture[];
  maxConfidence: number;
}> = [
  {
    name: "gtbank",
    parser: gtbankParser.parse,
    fixtures: gtbankFixtures as AlertFixture[],
    maxConfidence: 0.85,
  },
  {
    name: "access",
    parser: accessParser.parse,
    fixtures: accessFixtures as AlertFixture[],
    maxConfidence: 0.85,
  },
  {
    name: "zenith",
    parser: zenithParser.parse,
    fixtures: zenithFixtures as AlertFixture[],
    maxConfidence: 0.85,
  },
  {
    name: "opay",
    parser: opayParser.parse,
    fixtures: opayFixtures as AlertFixture[],
    maxConfidence: 0.85,
  },
  {
    name: "moniepoint",
    parser: moniepointParser.parse,
    fixtures: moniepointFixtures as AlertFixture[],
    maxConfidence: 0.85,
  },
  {
    name: "generic",
    parser: genericParser.parse,
    fixtures: genericFixtures as AlertFixture[],
    maxConfidence: 0.65,
  },
];

describe("bank alert parsers (experimental, synthetic fixtures)", () => {
  it("marks every bank parser as experimental until real samples exist", () => {
    for (const parser of [...BANK_PARSERS, genericParser]) {
      expect(parser.maturity).toBe("experimental");
    }
  });

  for (const group of fixtureGroups) {
    describe(`${group.name} parser`, () => {
      for (const fixture of group.fixtures) {
        it(`parses ${fixture.id}`, () => {
          const direct = group.parser(fixture.text);
          expect(direct).not.toBeNull();
          expect(direct?.bank).toBe(fixture.expected.bank);
          expect(direct?.amount).toBe(fixture.expected.amount);
          expect(direct?.currency).toBe(fixture.expected.currency);
          expect(direct?.direction).toBe(fixture.expected.direction);
          expect(direct?.senderName).toBe(fixture.expected.senderName);
          expect(direct?.reference).toBe(fixture.expected.reference);
          expect(direct?.timestamp).toBe(fixture.expected.timestamp);
          expect(direct?.experimental).toBe(true);
          expect(direct?.confidence).toBeGreaterThan(0);
          expect(direct?.confidence).toBeLessThanOrEqual(group.maxConfidence);

          // Confirm router selects the same bank and produces matching output.
          expect(detectBank(fixture.text)).toBe(fixture.expected.bank);
          const routed = parseAlert(fixture.text);
          expect(routed).toEqual(direct);
        });
      }
    });
  }
});

describe("detectBank router", () => {
  it("prefers the receiving bank header over sender routing bank suffix", () => {
    const alert =
      "GTBank Credit Alert\nAmt: NGN 5,000.00 CR\nDesc: NIP FROM ADA OBI/OPAY";
    expect(detectBank(alert)).toBe("gtbank");
  });

  it("does not misclassify prose containing the word 'access' as Access Bank", () => {
    const alert = "Alert: Credit NGN 5,000.00 received. Do not share access code.";
    expect(detectBank(alert)).toBe("unknown");
  });

  it("handles varied casing and spacing for bank names", () => {
    expect(detectBank("monie point credit alert n2,000")).toBe("moniepoint");
    expect(detectBank("O-PAY credit alert ₦2,000")).toBe("opay");
    expect(detectBank("ZENITH BANK credit NGN 2,000")).toBe("zenith");
  });
});

describe("currency, kobo arithmetic, and edge cases", () => {
  it("converts decimal NGN strings to exact integer kobo without float drift", () => {
    expect(parseDecimalToKobo("5,000.00")).toBe(500000);
    expect(parseDecimalToKobo("19.99")).toBe(1999);
    expect(parseDecimalToKobo("1,234.5")).toBe(123450);
    expect(parseDecimalToKobo("5,000")).toBe(500000);
    expect(parseDecimalToKobo("0.00")).toBeNull();
    expect(parseDecimalToKobo("abc")).toBeNull();
  });

  it("parses NGN 5,000.00, N5,000, and ₦5,000.00 formats identically", () => {
    const variants = [
      "Credit Alert: NGN 5,000.00 from Ada",
      "Credit Alert: N5,000 from Ada",
      "Credit Alert: ₦5,000.00 from Ada",
      "credit alert: ngn5000 from ada",
    ];
    for (const text of variants) {
      const parsed = parseAlert(text);
      expect(parsed?.amount).toBe(500000);
      expect(parsed?.direction).toBe("credit");
    }
  });

  it("skips balance/fee/VAT amounts when extracting transaction amount", () => {
    const text =
      "Credit Alert! Avail Bal: NGN 85,000.00 Fee: NGN 50.00 VAT: N3.75 Received ₦12,300.50 from John Doe";
    const parsed = parseAlert(text);
    expect(parsed?.amount).toBe(1230050);
    expect(parsed?.senderName).toBe("John Doe");
  });

  it("returns null for non-alerts, OTPs, empty text, or ambiguous direction", () => {
    expect(parseAlert("")).toBeNull();
    expect(parseAlert("Your OTP code is 482910. Do not share.")).toBeNull();
    expect(
      parseAlert("Credit Alert and Debit Alert for NGN 5,000.00"),
    ).toBeNull();
    expect(parseAlert("Avail Bal: NGN 50,000.00")).toBeNull();
  });

  it("filters strictly to credit alerts via isCreditAlert and parseCreditAlert", () => {
    const debit = "GTBank Debit Alert Amt: NGN 5,000.00 DR Ref: GTB123456";
    const credit = "GTBank Credit Alert Amt: NGN 5,000.00 CR Ref: GTB654321";

    const parsedDebit = parseAlert(debit);
    expect(parsedDebit?.direction).toBe("debit");
    expect(isCreditAlert(parsedDebit)).toBe(false);
    expect(parseCreditAlert(debit)).toBeNull();

    const parsedCredit = parseCreditAlert(credit);
    expect(parsedCredit?.direction).toBe("credit");
    expect(parsedCredit?.amount).toBe(500000);
  });

  it("rejects impossible calendar dates such as Feb 31", () => {
    const parsed = parseAlert(
      "Credit Alert: NGN 5,000.00 on 31/02/2026 14:30 from Ada",
    );
    expect(parsed?.amount).toBe(500000);
    expect(parsed?.timestamp).toBeNull();
  });

  it("does not truncate Nigerian surnames matching field-label prefixes", () => {
    expect(
      parseAlert("Moniepoint Credit Alert\nAmt: NGN 4,000.00\nSender: Kemi Balogun\nRef: MNP12345")
        ?.senderName,
    ).toBe("Kemi Balogun");
    expect(
      parseAlert("OPay Credit Alert\nReceived ₦4,000.00\nFrom: Tobi Onyeka\nOrder No: OP123456")
        ?.senderName,
    ).toBe("Tobi Onyeka");
    expect(
      parseAlert("GTBank Credit Alert\nAmt: NGN 4,000.00\nDesc: NIP FROM B. Balogun.\nRef: GTB123456")
        ?.senderName,
    ).toBe("B. Balogun");
  });
});
