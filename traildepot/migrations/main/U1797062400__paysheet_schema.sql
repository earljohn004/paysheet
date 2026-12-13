-- Paysheet schema. TrailBase applies files in traildepot/migrations/main/ in name order.
-- The web app runs the same file in the browser (sql.js), so both stay in step.
-- Rules TrailBase needs for record APIs: STRICT tables, INTEGER primary keys.
-- Money is INTEGER cents (10.24 SGD = 1024); the app converts at the DB boundary.
-- Ids are made by the app (time-based numbers), so records can be created offline.

-- One row (id = 1): values used when a new month entry is created.
CREATE TABLE IF NOT EXISTS settings (
  id             INTEGER PRIMARY KEY,
  rate           REAL    NOT NULL DEFAULT 0,      -- 1 SGD in PHP
  default_income INTEGER NOT NULL DEFAULT 0       -- SGD cents
) STRICT;

-- Headings on the Bills page, like "Fixed".
CREATE TABLE IF NOT EXISTS sections (
  id       INTEGER PRIMARY KEY,
  name     TEXT    NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
) STRICT;

-- A box of bills in one currency, like "Singapore".
CREATE TABLE IF NOT EXISTS bill_groups (
  id         INTEGER PRIMARY KEY,
  section_id INTEGER NOT NULL REFERENCES sections (id),
  name       TEXT    NOT NULL,
  currency   TEXT    NOT NULL CHECK (currency IN ('SGD', 'PHP')),
  position   INTEGER NOT NULL DEFAULT 0,
  archived   INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
) STRICT;

-- The bill list in Settings: the template a new month entry is copied from.
-- A removed bill that months still use is archived, so history keeps it.
CREATE TABLE IF NOT EXISTS bills (
  id             INTEGER PRIMARY KEY,
  group_id       INTEGER NOT NULL REFERENCES bill_groups (id),
  label          TEXT    NOT NULL,
  mode           TEXT    NOT NULL CHECK (mode IN ('monthly', 'fixed', 'card')),
  default_amount INTEGER NOT NULL DEFAULT 0,      -- cents, in the group's currency
  position       INTEGER NOT NULL DEFAULT 0,
  archived       INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
) STRICT;

-- Card installments. Each one adds to its card bill from start_month for `months` months.
CREATE TABLE IF NOT EXISTS installments (
  id             INTEGER PRIMARY KEY,
  item           TEXT    NOT NULL DEFAULT '',
  card_bill_id   INTEGER REFERENCES bills (id) ON DELETE SET NULL,
  currency       TEXT    NOT NULL CHECK (currency IN ('SGD', 'PHP')),
  monthly_amount INTEGER NOT NULL DEFAULT 0,      -- cents
  start_month    TEXT    NOT NULL CHECK (start_month GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]'),
  months         INTEGER NOT NULL DEFAULT 1 CHECK (months >= 0),
  position       INTEGER NOT NULL DEFAULT 0
) STRICT;

-- One entry per month ("2027-01"). Made when you open that month and confirm.
CREATE TABLE IF NOT EXISTS months (
  id             INTEGER PRIMARY KEY,
  month          TEXT    NOT NULL UNIQUE CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]'),
  income         INTEGER NOT NULL DEFAULT 0,      -- SGD cents
  adjustment     INTEGER NOT NULL DEFAULT 0,      -- SGD cents
  rate           REAL    NOT NULL DEFAULT 0,      -- 1 SGD in PHP for this month
  other_sgd_paid INTEGER NOT NULL DEFAULT 0 CHECK (other_sgd_paid IN (0, 1)), -- installments with no card
  other_php_paid INTEGER NOT NULL DEFAULT 0 CHECK (other_php_paid IN (0, 1)),
  created_at     INTEGER NOT NULL DEFAULT (unixepoch())
) STRICT;

-- Each bill's own amount and paid mark in one month. Copied from `bills` when the
-- month is created, then edited on its own, so later changes leave history alone.
CREATE TABLE IF NOT EXISTS month_bills (
  id       INTEGER PRIMARY KEY,
  month_id INTEGER NOT NULL REFERENCES months (id) ON DELETE CASCADE,
  bill_id  INTEGER NOT NULL REFERENCES bills (id),
  amount   INTEGER NOT NULL DEFAULT 0,            -- cents; unused for card bills (they sum installments)
  currency TEXT    NOT NULL CHECK (currency IN ('SGD', 'PHP')),
  paid     INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1)),
  UNIQUE (month_id, bill_id)
) STRICT;

CREATE INDEX IF NOT EXISTS month_bills_bill ON month_bills (bill_id);
CREATE INDEX IF NOT EXISTS bills_group ON bills (group_id);
CREATE INDEX IF NOT EXISTS bill_groups_section ON bill_groups (section_id);
