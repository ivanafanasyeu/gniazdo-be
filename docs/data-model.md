# gniazdo — data model

Draft schema (PostgreSQL + PostGIS), with the reasoning behind each table. Open points are marked with their number from [open-questions.md](open-questions.md).

IDs are always our own UUIDs; external IDs are never primary keys.

## users

```sql
CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "language" varchar(5) NOT NULL DEFAULT 'en',  -- en, pl, uk, be: emails and their links
  "email_verified_at" timestamptz,         -- NULL = not verified; required to post
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
)
```

`language` is checked by the API, not the database, so a new language needs no migration. Rows from before the list existed may hold another value; they are read as `en`.

Emails are stored trimmed and lower-cased, so the unique constraint is case-insensitive in practice. `password_hash` is scrypt in a self-describing format (`$scrypt$ln=…`), so the cost can be raised later ([decisions/0011](decisions/0011-authentication.md)).

## sessions

Browser sessions ([decisions/0011](decisions/0011-authentication.md)). The cookie holds a random token; only its SHA-256 is stored, so a database dump can't sign anyone in. Expired rows are deleted as new sessions are created.

```sql
CREATE TABLE "sessions" (
  "id" text PRIMARY KEY,                   -- SHA-256 of the cookie token
  "user_id" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL,
  "expires_at" timestamptz NOT NULL,       -- absolute: 30 days
  "last_active_at" timestamptz NOT NULL,   -- idle timeout: 7 days
  "mfa" text,                              -- unused until MFA exists
  "metadata" jsonb                         -- { userAgent } for "where you're signed in"; no IP
);
CREATE INDEX ON sessions(user_id);
CREATE INDEX ON sessions(expires_at);
```

## email_tokens

Pending email verification, account deletion and password reset links. Only the token's SHA-256 is stored; the token exists only in the email. A token works once (`DELETE … RETURNING`) and only for the address it was sent to. Expired rows are deleted as new ones are saved, and the table is capped.

```sql
CREATE TABLE "email_tokens" (
  "id" text PRIMARY KEY,                   -- SHA-256 of the token
  "purpose" text NOT NULL,                 -- 'email-verification' | 'account-deletion' | 'password-reset'
  "user_id" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "email" text NOT NULL,                   -- the address the link was sent to
  "fingerprint" text,                      -- password resets: invalidated by a password change
  "created_at" timestamptz NOT NULL,
  "expires_at" timestamptz NOT NULL        -- verification: 24 h, account deletion and password reset: 1 h
);
CREATE INDEX ON email_tokens(user_id, purpose);
CREATE INDEX ON email_tokens(expires_at);
```

## organizations

Developers and managing companies (incl. housing cooperatives). No type column: the role comes from where it is referenced.

- **Developer** → `buildings.developer_id`. One per building; it changes only when the admin approves another (a renovation by a new company, or a wrong first answer). Reviewers propose it on their review (`reviews.developer_id`, planned); it is never set by a reviewer directly.
- **Managing company** → `reviews.managing_company_id`. It can change (in Poland owners may vote to replace it), so the reviewer records who managed the building while they lived there. No separate history table; the current manager is read from the most recent reviews.
- Both optional. Organization ratings are calculated from review ratings, not stored ([product.md](product.md#developers-and-managing-companies)). Who links them: [decisions/0022](decisions/0022-linking-organizations.md).

```sql
CREATE TABLE "organizations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "country_code" char(2) NOT NULL,
  "registration_id" text,                  -- PL: KRS / NIP / REGON; optional in MVP
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country_code, registration_id)
);
```

Planned with G8 ([decisions/0022](decisions/0022-linking-organizations.md)): `status` (`unconfirmed` / `confirmed`; an unconfirmed one is shown only to the author who named it), `normalized_name` (lowercase, no diacritics, no legal form; unique per country, trigram-indexed for search) and `confirmed_at`; `reviews.developer_id` for the reviewer's proposal.

## buildings

Why it looks like this:

- **External reference** (`source` + `external_id`, e.g. `osm` / `W123456`) gives an exact match with geocoder results. It's not the primary key: OSM IDs change when mappers redraw a building, provider place IDs can expire.
- **Fallback dedup** (query below) catches the same building arriving from another search or provider: same country, same house number, within ~15 m.
- **Structured address** (`city`, `street`, `house_number`, `postal_code`) makes dedup and filters reliable; `address` is the display string.
- **Polish/EU quirks:** corner buildings with two numbers ("5/7"), 5A/5B in estates, staircase numbers — hence `house_number` is text. Multiple addresses per building (`building_addresses`) are not in v1; revisit when needed.
- `country_code` is ISO 3166-1 alpha-2, because the EU follows shortly after launch.

```sql
CREATE TABLE "buildings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- external reference (e.g. 'osm' / 'W123456')
  "source" text NOT NULL,
  "external_id" text NOT NULL,

  "location" geography(Point, 4326) NOT NULL,
  "country_code" char(2) NOT NULL,         -- ISO 3166-1 alpha-2
  "city" text,
  "street" text,
  "house_number" text,                     -- text: "5A", "5/7"
  "postal_code" varchar(10),
  "address" text NOT NULL,                 -- display string

  "developer_id" uuid REFERENCES organizations(id),  -- optional; never changes

  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),

  UNIQUE (source, external_id)
);
```

Fallback dedup check before insert:

```sql
SELECT id FROM buildings
WHERE country_code = $1
  AND lower(house_number) = lower($2)
  AND ST_DWithin(location, $3::geography, 15)
LIMIT 1;
```

Address search column and indexes. `search_text()` lower-cases, removes accents (`unaccent`, "Złota" → "zlota") and turns punctuation into spaces, with a space before every word. So `LIKE '% zlo%'` finds words that start with "zlo", and the trigram index (`pg_trgm`) makes it fast. PostgreSQL's full-text search was dropped: it matched whole words only, with accents.

```sql
CREATE FUNCTION search_text(value text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  RETURN ' ' || regexp_replace(lower(unaccent('unaccent', value)), '[\s,.;()]+', ' ', 'g');

ALTER TABLE buildings ADD COLUMN address_search text
  GENERATED ALWAYS AS (search_text(address)) STORED;

CREATE INDEX idx_buildings_address_search ON buildings USING GIN(address_search gin_trgm_ops);
CREATE INDEX idx_buildings_country ON buildings(country_code);
CREATE INDEX idx_buildings_location ON buildings USING GIST(location);
-- The map's area is a lat/lng rectangle, compared as geometry (decisions/0018)
CREATE INDEX idx_buildings_location_geom ON buildings USING GIST((location::geometry));
```

## reviews

Why it looks like this:

- **Ratings are lived experience only** ([product.md](product.md#what-gets-rated)). `noise_outside` is perceived noise — it depends on `floor` and `position` (courtyard side on the 8th floor vs street side on the 1st). `transport` is experienced reliability/traffic, not stop counts.
- **One review per user per building**, edited in place, with every previous public version in `review_revisions`.
  - Considered: one review per period lived there — more accurate (two flats in one building, coming back years later), but needs anti-spam rules. Moving there later = drop the unique constraint + add a no-overlap rule; no data loss.
- **`resident_type`, `lived_from`, `lived_to`:** tenants and owners see a building differently; dates show how current a review is, link the review to the managing company of that time, and allow recency weighting later ([decisions/0015](decisions/0015-building-scores.md)). `lived_to` is NULL while still living there (or for owners, or a contract that just started).
- **`status`** supports hybrid moderation ([compliance.md](compliance.md#moderation)).
- **Limits:** floor 0–100, description up to 3,000 characters (~500 words), at least one rating. The side is optional: many people don't know it, and a guess is worse than nothing. A building needs no reviews: it stays when its last one is deleted.

```sql
CREATE TYPE building_side AS ENUM ('n','s','e','w');
CREATE TYPE resident_type AS ENUM ('tenant','owner');
CREATE TYPE review_status AS ENUM ('published','held','removed');

CREATE TABLE "reviews" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  building_id UUID NOT NULL REFERENCES buildings(id),
  status review_status NOT NULL DEFAULT 'published',
  managing_company_id UUID REFERENCES organizations(id),  -- optional; who managed it during lived_from–lived_to

  resident_type resident_type NOT NULL,
  lived_from date NOT NULL,                -- month precision: always day 1
  lived_to date,                           -- NULL = still lives there
  CHECK (extract(day FROM lived_from) = 1),
  CHECK (lived_to IS NULL OR (extract(day FROM lived_to) = 1 AND lived_to >= lived_from)),

  floor INTEGER NOT NULL CHECK (floor BETWEEN 0 AND 100),
  position building_side[] NOT NULL CHECK (cardinality(position) <= 4),  -- empty = not given
  description TEXT CHECK (char_length(description) <= 3000),

  noise_outside SMALLINT CHECK (noise_outside BETWEEN 1 AND 5),
  noise_inside SMALLINT CHECK (noise_inside BETWEEN 1 AND 5),
  comfort SMALLINT CHECK (comfort BETWEEN 1 AND 5),
  payments SMALLINT CHECK (payments BETWEEN 1 AND 5),
  utilities_services SMALLINT CHECK (utilities_services BETWEEN 1 AND 5),
  managing_company SMALLINT CHECK (managing_company BETWEEN 1 AND 5),
  parking SMALLINT CHECK (parking BETWEEN 1 AND 5),
  neighbours SMALLINT CHECK (neighbours BETWEEN 1 AND 5),
  facilities SMALLINT CHECK (facilities BETWEEN 1 AND 5),
  temperature SMALLINT CHECK (temperature BETWEEN 1 AND 5),
  transport SMALLINT CHECK (transport BETWEEN 1 AND 5),  -- experienced: reliability, traffic

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (user_id, building_id),
  CHECK (num_nonnulls(noise_outside, noise_inside, /* …every rating */ transport) > 0)
);

-- A building's reviews, newest first, page by page
CREATE INDEX idx_reviews_building_created ON reviews(building_id, created_at, id);
```

## review_revisions

Previous versions of a review, written on every edit that changes something (same transaction as the update, with the review row locked).

Only versions that were public are kept: a held version was never shown, and may contain the email or phone number the author has just removed ([decisions/0013](decisions/0013-review-holding.md)).

```sql
CREATE TABLE "review_revisions" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  snapshot jsonb NOT NULL,                 -- full review row as it was before the edit
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_review_revisions_review ON review_revisions(review_id, created_at);
```

Why: an audit trail for moderation and defamation disputes, and against editing back and forth to game scores. `jsonb` snapshot keeps old versions readable even after columns are added or renamed.

## Deletion

Hard delete, nothing kept ([decisions/0009](decisions/0009-moderation-and-deletion.md)):

- Deleting a review deletes its revisions, reports and verifications (cascade). The building stays, also without reviews: it holds only a public address, and links to it keep working.
- Deleting a user deletes their reviews (and everything above), verifications, sessions and email tokens. Reports they made on other reviews stay, without the link to the account.
- Users still unverified 7 days after sign-up are deleted automatically ([decisions/0016](decisions/0016-account-deletion-and-passwords.md)).

## api_keys

```sql
CREATE TABLE "api_keys" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "key_data" varchar NOT NULL,
  "valid_until" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
)
```

Open (Q12): key ownership, scopes, rate limits, storing a hash instead of the raw key.

## verifications (post-MVP)

Outcomes only, never documents. See [decisions/0008](decisions/0008-verification.md).

```sql
CREATE TYPE verification_type AS ENUM ('identity','residence');

CREATE TABLE "verifications" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type verification_type NOT NULL,
  review_id UUID REFERENCES reviews(id) ON DELETE CASCADE,  -- residence: which review it backs
  method text NOT NULL,                    -- e.g. 'veriff', 'manual_bill', 'manual_contract'
  provider_reference text,                 -- provider's id, no personal data
  verified_at timestamptz NOT NULL,
  CHECK (type <> 'residence' OR review_id IS NOT NULL)
);
```

## reports

A report of a review, and the decision on it ([decisions/0025](decisions/0025-reports.md)). Why it looks like this:

- **Anyone can report** (DSA Art. 16): `reporter_user_id` is NULL when signed out. A signed-out reporter may leave `reporter_email` and `reporter_language` to hear the decision; the email is cleared once it has been sent.
- **One decision per review:** resolving one report resolves every open report on that review, with the same `statement_of_reasons`. `ground` is set only on removal and may differ from the reporter's `reason`.
- **One open report per signed-in user and review** (partial unique index). After a decision a new report is a new case.
- Deleted with its review. A reporter's account deletion keeps the report without the link: the decision still has to be made.

```sql
CREATE TYPE report_reason AS ENUM ('personal_data','defamation','fake','spam','other');
CREATE TYPE report_status AS ENUM ('open','resolved_kept','resolved_removed');

CREATE TABLE "reports" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  reporter_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reporter_email text,                     -- signed out only; cleared once the decision is sent
  reporter_language varchar(5),
  reason report_reason NOT NULL,
  details text CHECK (char_length(details) <= 2000),
  status report_status NOT NULL DEFAULT 'open',
  ground report_reason,                    -- removals only
  statement_of_reasons text,               -- to the reporters; to the author on removal (DSA Art. 17)
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CHECK (reporter_email IS NULL OR reporter_user_id IS NULL),
  CHECK ((status = 'open') = (resolved_at IS NULL AND statement_of_reasons IS NULL)),
  CHECK ((status = 'resolved_removed') = (ground IS NOT NULL))
);
CREATE INDEX idx_reports_open ON reports (review_id, created_at) WHERE status = 'open';
CREATE UNIQUE INDEX uniq_reports_open_reporter ON reports (review_id, reporter_user_id) WHERE status = 'open';
```

## Out of scope

Utility, heating, water, internet and electricity providers ([product.md](product.md#developers-and-managing-companies)).
