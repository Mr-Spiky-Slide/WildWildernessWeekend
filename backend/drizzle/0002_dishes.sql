ALTER TABLE signups ADD COLUMN dish TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE signups ADD COLUMN feeds_all INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE personal_dishes (
  guest INTEGER NOT NULL CHECK (guest BETWEEN 0 AND 6),
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 11),
  dish TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (guest, slot)
);
