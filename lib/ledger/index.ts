// Pure ledger utilities (safe to import anywhere on server or tests).
// Server-only DB helpers live in "@/lib/ledger/service".
export {
  GENESIS_HASH,
  canonicalJson,
  computeEventHash,
  normalizeIsoTimestamp,
  sha256Hex,
  verifyEventChain,
  type ChainVerificationResult,
  type LedgerEventInput,
  type LedgerEventRecord,
} from "./hash";

export {
  DEAL_EVENT_TYPES,
  InvalidTransitionError,
  isDealEventType,
  resolveTransition,
  type DealEventType,
} from "./state-machine";
