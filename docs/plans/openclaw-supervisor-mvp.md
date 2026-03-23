# OpenClaw Supervisor MVP

## Goal

Let OpenClaw/Langosta operate from outside Paperclip as a supervisory layer that:

- orchestrates agents
- detects clarification requests
- routes specific implementation questions to the human
- posts answers back into Paperclip
- nudges agents to ask before executing when ambiguity is real

## MVP Scope

### Included
- external Paperclip API client
- clarification request / answer markdown protocol
- clarification parsing + open-thread detection
- supervisor workflow for answer reinjection
- example product spec to validate clarification-first behavior

### Not included yet
- native `clarification_requests` DB table
- dedicated Paperclip clarification inbox UI
- advanced ambiguity heuristics
- delegated actor auth model

## Clarification comment protocol

### Request

```md
## Clarification Needed

**Type:** implementation_question
**Blocking:** yes
**Summary:** Need direction for OpenClaw ↔ Paperclip auth model.

### Question
Should the bridge authenticate as board-scoped control, delegated per-agent auth, or hybrid?

### Why this matters
This affects permission design, audit logs, and future actor-to-actor interaction semantics.

### Options
1. Board-scoped control identity
2. Delegated per-agent auth
3. Hybrid model

### Recommendation
Use board-scoped control for MVP and leave room for delegated auth later.
```

### Answer

```md
## Clarification Answer

**Responding to:** OpenClaw ↔ Paperclip auth model

### Decision
Use board-scoped control identity for MVP.

### Constraints
- no delegated auth yet
- preserve audit trail
- keep the first version simple

### Rationale
We want the simplest permission boundary first.
```

## Example validation scenario: Alfajor app

This scenario exists to test that agents stop and ask when product requirements have meaningful ambiguity.

### Consolidated product model

- User
  - id, email, username, avatar, bio
  - role: USER | MODERATOR | ADMIN
  - createdAt
- Brand
  - id, name, logo, description, website
  - origin: Region
- Region
  - id, name, province, lat, lng
- Alfajor
  - id, name, slug
  - brandId → Brand
  - regionId → Region
  - type: CHOCOLATE | MAICENA | FRUTAL | OTRO
  - tags: string[]
  - photos: string[]
  - status: PENDING | APPROVED | REJECTED
  - submittedBy → User
  - createdAt
- Review
  - id
  - userId → User
  - alfajorId → Alfajor
  - score: 1-10
  - body: text
  - photos: string[]
  - editedAt nullable
  - createdAt
- TierList
  - id, title, userId → User
  - isPublic: boolean
  - tiers: [{ label, color, order }]
  - createdAt
- TierListItem
  - tierId
  - alfajorId → Alfajor
  - order
- Follow
  - followerId → User
  - followingId → User
- PointOfSale
  - id, name, address, lat, lng
  - alfajores: Alfajor[]

### Key flows
- moderation: user submission → pending → moderator/admin approval
- feed: reviews, public tier lists, approved alfajores
- global tier list: weighted average over public tier lists
- phased delivery:
  - phase 1: auth, catalog, reviews, moderation
  - phase 2: tier lists
  - phase 3: social + feed
  - phase 4: map + points of sale

## Intentional open product questions for testing

These are the sort of things agents should ask about instead of silently assuming:

1. Are `photos` plain URLs, uploaded assets, or Paperclip attachments?
2. Are `tags` free-form strings or normalized entities?
3. Does PointOfSale↔Alfajor need stock / price / freshness metadata?
4. Should Brand origin be one region or many?
5. Are tier definitions editable per user or only default S/A/B/C/D initially?
6. Can moderators edit pending submissions or only approve/reject them?
7. Is feed global, follow-based only, or mixed?

## Initial implementation slices

1. `paperclip-client.ts`
   - list issues
   - get issue
   - list comments
   - add comment
   - wake agent
   - list agents
2. `clarifications.ts`
   - parse request
   - parse answer
   - format request
   - format answer
   - detect open threads
3. `supervisor.ts`
   - list open clarifications
   - answer clarification
4. Agent policy update
   - CEO/managers ask before executing ambiguous work

## Operator CLI for early real-world use

A simple CLI entrypoint can already exercise the supervisor layer from outside Paperclip.
The preferred read path is now the dedicated clarification endpoint:

- `GET /api/companies/{companyId}/clarifications`

A simple CLI entrypoint can already exercise the supervisor layer from outside Paperclip:

```bash
cd packages/adapters/openclaw-gateway
PAPERCLIP_BASE_URL=http://127.0.0.1:3100 pnpm build
PAPERCLIP_BASE_URL=http://127.0.0.1:3100 pnpm supervisor list-open <companyId> --format=text
PAPERCLIP_BASE_URL=http://127.0.0.1:3100 pnpm supervisor answer <issueId> "Need auth direction" "Use board auth for MVP" <wakeAgentId>
```

Notes:
- the CLI auto-loads `~/.openclaw/workspace/paperclip-claimed-api-key.json` when present
- `PAPERCLIP_AUTH_HEADER` still overrides that if you want explicit auth
- `PAPERCLIP_COOKIE` can be used for authenticated board sessions

This is intentionally basic, but it makes the clarification loop operable before deeper runtime integration.

## Recommended next step

After these primitives land, wire the supervisor into OpenClaw task handling so Langosta can:

- inspect active issues
- summarize blocking clarification requests for the human
- post structured decisions back to Paperclip
- wake the relevant agent
