CREATE TABLE signups (
  guest INTEGER NOT NULL CHECK (guest BETWEEN 0 AND 6),
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 11),
  cooking INTEGER NOT NULL CHECK (cooking IN (0, 1)),
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (guest, slot)
);
