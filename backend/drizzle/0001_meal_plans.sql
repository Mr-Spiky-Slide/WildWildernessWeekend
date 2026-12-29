CREATE TABLE meal_plans (
  slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 0 AND 11),
  mode TEXT NOT NULL CHECK (mode IN ('cook','out','own')),
  revision INTEGER NOT NULL CHECK (revision > 0)
);
