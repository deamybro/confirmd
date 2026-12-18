import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

// Load .env.local if variables are not already exported in the shell.
function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const DEMO_EMAIL = process.env.SEED_DEMO_EMAIL || "demo.seller@confirmd.local";
const DEMO_PASSWORD =
  process.env.SEED_DEMO_PASSWORD || randomBytes(18).toString("base64url");
const GENESIS_HASH = "0".repeat(64);
const SCREENSHOT_BUCKET = "payment-screenshots";

export function canonicalJson(value) {
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    return JSON.stringify(value);
  }
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : canonicalJson(item))).join(",")}]`;
  }
  if (typeof value === "object") {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  return "null";
}

function sha256Hex(input) {
  return createHash("sha256").update(input).digest("hex");
}

export function computeEventHash({
  prev_hash,
  seq,
  type,
  actor,
  payload,
  created_at,
  evidence_hash,
}) {
  const preimage = [
    prev_hash,
    String(seq),
    type,
    actor,
    canonicalJson(payload ?? {}),
    new Date(created_at).toISOString(),
    evidence_hash ?? "",
  ].join("|");
  return sha256Hex(preimage);
}

function token() {
  return randomBytes(16).toString("base64url");
}

let admin;

async function ensureDemoSeller() {
  const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
    perPage: 200,
  });
  if (listErr) throw listErr;
  let user = listData.users.find((u) => u.email?.toLowerCase() === DEMO_EMAIL.toLowerCase());

  if (!user) {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { business_name: "Zuro Demo Gadgets" },
    });
    if (createErr || !created.user) throw createErr ?? new Error("Failed creating demo seller");
    user = created.user;
  }

  await admin.from("profiles").upsert(
    {
      id: user.id,
      business_name: "Zuro Demo Gadgets",
      whatsapp_number: "2348000000000",
    },
    { onConflict: "id" },
  );

  return user;
}

async function uploadSampleScreenshot(dealId, fileName) {
  const filePath = path.resolve(process.cwd(), "scripts/assets", fileName);
  if (!existsSync(filePath)) {
    console.warn(`Sample image missing: ${filePath} (skipping upload)`);
    return { storagePath: null, fileHash: null };
  }
  const bytes = new Uint8Array(readFileSync(filePath));
  const fileHash = sha256Hex(bytes);
  const storagePath = `${dealId}/demo-${fileName}`;
  const { error } = await admin.storage
    .from(SCREENSHOT_BUCKET)
    .upload(storagePath, bytes, {
      contentType: "image/jpeg",
      upsert: true,
    });
  if (error) {
    console.warn(`Could not upload ${fileName}: ${error.message}`);
    return { storagePath: null, fileHash: null };
  }
  return { storagePath, fileHash };
}

async function appendChain(dealId, specs) {
  let prevHash = GENESIS_HASH;
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const seq = i + 1;
    const createdAt = new Date(spec.created_at).toISOString();
    const hash = computeEventHash({
      prev_hash: prevHash,
      seq,
      type: spec.type,
      actor: spec.actor,
      payload: spec.payload,
      created_at: createdAt,
      evidence_hash: spec.evidence_hash ?? null,
    });
    const { error } = await admin.rpc("append_deal_event", {
      p_deal_id: dealId,
      p_seq: seq,
      p_prev_hash: prevHash,
      p_type: spec.type,
      p_actor: spec.actor,
      p_payload: spec.payload,
      p_evidence_path: spec.evidence_path ?? null,
      p_evidence_hash: spec.evidence_hash ?? null,
      p_hash: hash,
      p_created_at: createdAt,
      p_new_status: spec.new_status ?? null,
    });
    if (error) throw error;
    prevHash = hash;
  }
}

async function main() {
  loadEnvFile(path.resolve(process.cwd(), ".env.local"));
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Copy .env.example to .env.local first.",
    );
    process.exit(1);
  }
  admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const seller = await ensureDemoSeller();
  console.log(`Demo seller ready: ${seller.email} (${seller.id})`);

  // Seed catalog items idempotently
  const { data: existingCatalog } = await admin
    .from("catalog_items")
    .select("name")
    .eq("seller_id", seller.id);
  const existingNames = new Set((existingCatalog ?? []).map((r) => r.name));
  const catalogSeed = [
    { name: "20,000mAh Powerbank", price_kobo: 1100000 },
    { name: "Fast Charger 65W", price_kobo: 850000 },
    { name: "USB-C Braided Cable", price_kobo: 300000 },
  ];
  for (const item of catalogSeed) {
    if (!existingNames.has(item.name)) {
      await admin.from("catalog_items").insert({
        seller_id: seller.id,
        ...item,
      });
    }
  }

  // Skip duplicating demo deals if already seeded
  const { count } = await admin
    .from("deals")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", seller.id);

  if ((count ?? 0) >= 4) {
    console.log("Demo seller already has 4+ deals. Skipping deal creation.");
    return;
  }

  const baseMs = Date.now() - 3 * 3_600_000;
  const at = (offsetMin) => new Date(baseMs + offsetMin * 60_000).toISOString();

  // 1. Fresh deal (DEAL_CREATED)
  const { data: freshDeal, error: e1 } = await admin
    .from("deals")
    .insert({
      seller_id: seller.id,
      public_token: token(),
      buyer_name: "Tunde Adeyemi",
      status: "DEAL_CREATED",
      items: [{ name: "Fast Charger 65W", qty: 1, unit_price_kobo: 850000 }],
      delivery_fee_kobo: 200000,
      total_kobo: 1050000,
      delivery_location: "Lekki Phase 1, Lagos",
      notes: "Call rider before arriving",
    })
    .select("*")
    .single();
  if (e1 || !freshDeal) throw e1;
  await appendChain(freshDeal.id, [
    {
      type: "DEAL_CREATED",
      actor: "seller",
      payload: { buyer_name: freshDeal.buyer_name, item_count: 1, total_kobo: 1050000 },
      created_at: at(0),
      new_status: "DEAL_CREATED",
    },
  ]);

  // 2. Verified deal with genuine-looking specimen screenshot
  const { data: verifiedDeal, error: e2 } = await admin
    .from("deals")
    .insert({
      seller_id: seller.id,
      public_token: token(),
      buyer_name: "Chinedu Okafor",
      status: "DEAL_CREATED",
      items: [{ name: "20,000mAh Powerbank", qty: 2, unit_price_kobo: 1100000 }],
      delivery_fee_kobo: 300000,
      total_kobo: 2500000,
      delivery_location: "Awka, Anambra",
      notes: "Black color preferred",
    })
    .select("*")
    .single();
  if (e2 || !verifiedDeal) throw e2;
  const genuineUpload = await uploadSampleScreenshot(verifiedDeal.id, "sample-genuine.jpg");
  if (genuineUpload.storagePath) {
    await admin.from("screenshots").insert({
      deal_id: verifiedDeal.id,
      storage_path: genuineUpload.storagePath,
      file_sha256: genuineUpload.fileHash,
      extracted: {
        bank_app: "Demo Pay (Specimen)",
        amount: 2500000,
        currency: "NGN",
        sender_name: "Chinedu Okafor",
        recipient_name: "Zuro Demo Store",
        reference_or_session_id: "DEMO202612189901",
        timestamp: at(12),
        status_text: "Successful",
        visual_anomalies: [],
        _meta: { ai_status: "seed", exif_flags: [] },
      },
    });
  }
  await admin.from("alerts").insert({
    seller_id: seller.id,
    raw_text:
      "GTBank Credit Alert [DEMO SPECIMEN]\nAmt: NGN 25,000.00 CR\nDesc: NIP FROM CHINEDU OKAFOR\nRef: DEMO202612189901",
    parsed: {
      amount: 2500000,
      currency: "NGN",
      senderName: "Chinedu Okafor",
      bank: "gtbank",
      reference: "DEMO202612189901",
      direction: "credit",
      experimental: true,
    },
    used_by_deal_id: verifiedDeal.id,
  });
  await appendChain(verifiedDeal.id, [
    {
      type: "DEAL_CREATED",
      actor: "seller",
      payload: { buyer_name: verifiedDeal.buyer_name, item_count: 1, total_kobo: 2500000 },
      created_at: at(5),
      new_status: "DEAL_CREATED",
    },
    {
      type: "TERMS_CONFIRMED",
      actor: "buyer",
      payload: { confirmed_via: "public_link" },
      created_at: at(8),
      new_status: "TERMS_CONFIRMED",
    },
    {
      type: "PAYMENT_REPORTED",
      actor: "buyer",
      payload: { seed: true },
      evidence_path: genuineUpload.storagePath,
      evidence_hash: genuineUpload.fileHash,
      created_at: at(12),
      new_status: "PAYMENT_REPORTED",
    },
    {
      type: "PAYMENT_VERIFIED",
      actor: "system",
      payload: {
        verdict: "VERIFIED",
        amount_kobo: 2500000,
        verdict_result: {
          verdict: "VERIFIED",
          reasons: [
            {
              code: "CREDIT_ALERT",
              field: "direction",
              severity: "ok",
              message: "Pasted alert is a credit alert.",
            },
            {
              code: "AMOUNT_DEAL_MATCH",
              field: "deal_total",
              severity: "ok",
              message: "Alert amount (₦25,000.00) matches the deal total exactly.",
            },
            {
              code: "AMOUNT_SCREENSHOT_MATCH",
              field: "amount",
              severity: "ok",
              message: "Screenshot amount (₦25,000.00) matches alert amount.",
            },
            {
              code: "SENDER_NAME_MATCH",
              field: "sender_name",
              severity: "ok",
              message: 'Sender names match ("Chinedu Okafor" vs "Chinedu Okafor").',
            },
            {
              code: "REFERENCE_MATCH",
              field: "reference",
              severity: "ok",
              message: "Reference matches (DEMO202612189901).",
            },
          ],
          extraSignals: [
            {
              code: "EXPERIMENTAL_PARSER",
              source: "metadata",
              message:
                "This alert parser is experimental (not yet validated on real bank samples). Double-check parsed fields against the raw alert text.",
            },
          ],
          checks: {
            hasAlert: true,
            isCredit: true,
            amountMatchesDealTotal: true,
            amountMatchesScreenshot: true,
            senderNameStatus: "match",
            senderNameScore: 1,
            referenceMatches: true,
            withinTimeWindow: true,
            timeDiffMinutes: 2,
            isDuplicate: false,
          },
          disclaimer:
            "Risk signals, not a guarantee. Confirm funds in your bank app before releasing goods.",
        },
      },
      created_at: at(15),
      new_status: "PAYMENT_VERIFIED",
    },
  ]);
  await admin.from("receipts").insert({
    deal_id: verifiedDeal.id,
    public_token: token(),
  });

  // 3. Suspicious deal (amount + reference mismatch, edited specimen screenshot)
  const { data: suspiciousDeal, error: e3 } = await admin
    .from("deals")
    .insert({
      seller_id: seller.id,
      public_token: token(),
      buyer_name: "Ngozi Eze",
      status: "DEAL_CREATED",
      items: [{ name: "20,000mAh Powerbank", qty: 2, unit_price_kobo: 1100000 }],
      delivery_fee_kobo: 300000,
      total_kobo: 2500000,
      delivery_location: "Enugu",
      notes: "Demo suspicious case (amount & reference mismatch)",
    })
    .select("*")
    .single();
  if (e3 || !suspiciousDeal) throw e3;
  const editedUpload = await uploadSampleScreenshot(suspiciousDeal.id, "sample-edited.jpg");
  await admin.from("alerts").insert({
    seller_id: seller.id,
    raw_text:
      "GTBank Credit Alert [DEMO SPECIMEN]\nAmt: NGN 2,500.00 CR\nDesc: NIP FROM CHINEDU OKAFOR\nRef: DEMO202612180001",
    parsed: {
      amount: 250000,
      currency: "NGN",
      senderName: "Chinedu Okafor",
      bank: "gtbank",
      reference: "DEMO202612180001",
      direction: "credit",
      experimental: true,
    },
    used_by_deal_id: null,
  });
  if (editedUpload.storagePath) {
    await admin.from("screenshots").insert({
      deal_id: suspiciousDeal.id,
      storage_path: editedUpload.storagePath,
      file_sha256: editedUpload.fileHash,
      extracted: {
        bank_app: "Demo Pay (Edited Specimen)",
        amount: 2500000,
        currency: "NGN",
        sender_name: "Chinedu Okafor",
        recipient_name: "Zuro Demo Store",
        reference_or_session_id: "DEMO-FAKE-000999",
        timestamp: at(25),
        status_text: "Successful",
        visual_anomalies: ["Slightly tilted baseline and mismatched font weight on amount"],
        _meta: {
          ai_status: "seed",
          exif_flags: [],
        },
      },
    });
  }
  await appendChain(suspiciousDeal.id, [
    {
      type: "DEAL_CREATED",
      actor: "seller",
      payload: { buyer_name: suspiciousDeal.buyer_name, item_count: 1, total_kobo: 2500000 },
      created_at: at(20),
      new_status: "DEAL_CREATED",
    },
    {
      type: "TERMS_CONFIRMED",
      actor: "buyer",
      payload: { confirmed_via: "public_link" },
      created_at: at(22),
      new_status: "TERMS_CONFIRMED",
    },
    {
      type: "PAYMENT_REPORTED",
      actor: "buyer",
      payload: { seed: true },
      evidence_path: editedUpload.storagePath,
      evidence_hash: editedUpload.fileHash,
      created_at: at(25),
      new_status: "PAYMENT_REPORTED",
    },
    {
      type: "PAYMENT_SUSPICIOUS",
      actor: "system",
      payload: {
        verdict: "SUSPICIOUS",
        reason_codes: ["AMOUNT_DEAL_MISMATCH", "REFERENCE_MISMATCH"],
        verdict_result: {
          verdict: "SUSPICIOUS",
          reasons: [
            {
              code: "AMOUNT_DEAL_MISMATCH",
              field: "deal_total",
              severity: "mismatch",
              message:
                "Amount mismatch: deal total is ₦25,000.00, but alert shows ₦2,500.00.",
            },
            {
              code: "AMOUNT_SCREENSHOT_MISMATCH",
              field: "amount",
              severity: "mismatch",
              message:
                "Amount mismatch: alert shows ₦2,500.00, but screenshot shows ₦25,000.00.",
            },
            {
              code: "REFERENCE_MISMATCH",
              field: "reference",
              severity: "mismatch",
              message:
                'Reference mismatch: alert shows "DEMO202612180001", while screenshot shows "DEMO-FAKE-000999".',
            },
          ],
          extraSignals: [
            {
              code: "VISION_ANOMALY",
              source: "vision",
              message:
                "Slightly tilted baseline and mismatched font weight on amount",
            },
          ],
          checks: {
            hasAlert: true,
            isCredit: true,
            amountMatchesDealTotal: false,
            amountMatchesScreenshot: false,
            senderNameStatus: "match",
            senderNameScore: 1,
            referenceMatches: false,
            withinTimeWindow: null,
            timeDiffMinutes: null,
            isDuplicate: false,
          },
          disclaimer:
            "Risk signals, not a guarantee. Confirm funds in your bank app before releasing goods.",
        },
      },
      created_at: at(28),
      new_status: "PAYMENT_SUSPICIOUS",
    },
  ]);

  // 4. Completed deal with receipt
  const { data: doneDeal, error: e4 } = await admin
    .from("deals")
    .insert({
      seller_id: seller.id,
      public_token: token(),
      buyer_name: "Amina Bello",
      status: "DEAL_CREATED",
      items: [
        { name: "Fast Charger 65W", qty: 1, unit_price_kobo: 850000 },
        { name: "USB-C Braided Cable", qty: 2, unit_price_kobo: 300000 },
      ],
      delivery_fee_kobo: 250000,
      total_kobo: 1700000,
      delivery_location: "Wuse II, Abuja",
      notes: "Delivered via park waybill",
    })
    .select("*")
    .single();
  if (e4 || !doneDeal) throw e4;
  await appendChain(doneDeal.id, [
    {
      type: "DEAL_CREATED",
      actor: "seller",
      payload: { buyer_name: doneDeal.buyer_name, item_count: 2, total_kobo: 1700000 },
      created_at: at(40),
      new_status: "DEAL_CREATED",
    },
    {
      type: "TERMS_CONFIRMED",
      actor: "buyer",
      payload: { confirmed_via: "public_link" },
      created_at: at(43),
      new_status: "TERMS_CONFIRMED",
    },
    {
      type: "PAYMENT_REPORTED",
      actor: "buyer",
      payload: { seed: true },
      created_at: at(47),
      new_status: "PAYMENT_REPORTED",
    },
    {
      type: "PAYMENT_VERIFIED",
      actor: "system",
      payload: { verdict: "VERIFIED", amount_kobo: 1700000 },
      created_at: at(50),
      new_status: "PAYMENT_VERIFIED",
    },
    {
      type: "DISPATCHED",
      actor: "seller",
      payload: { note: "Sent with dispatch rider" },
      created_at: at(65),
      new_status: "DISPATCHED",
    },
    {
      type: "DELIVERED",
      actor: "buyer",
      payload: { confirmed_via: "public_link" },
      created_at: at(110),
      new_status: "DELIVERED",
    },
  ]);
  const { data: doneReceipt } = await admin
    .from("receipts")
    .insert({
      deal_id: doneDeal.id,
      public_token: token(),
    })
    .select("public_token")
    .single();

  console.log("Seeded 4 demo deals:");
  console.log(`- Fresh:      /d/${freshDeal.public_token}`);
  console.log(`- Verified:   /d/${verifiedDeal.public_token}`);
  console.log(`- Suspicious: /d/${suspiciousDeal.public_token}`);
  console.log(`- Completed:  /r/${doneReceipt?.public_token ?? ""}`);
  console.log("Note: Demo seller uses email magic-link login in the app.");
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}
