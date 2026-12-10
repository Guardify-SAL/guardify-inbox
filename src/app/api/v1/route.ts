// ============================================================
// GET /api/v1 — base URL probe.
//
// Integration tools (AI agent labs, Zapier-style connectors) often
// "test connection" by calling the base URL itself. This answers that
// probe exactly like GET /api/v1/me: a valid key gets 200 with its
// account and scopes; a missing or bad key gets the usual 401.
// ============================================================

export { GET } from './me/route';
