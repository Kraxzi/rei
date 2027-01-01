-- Objects a user removed from their feed (kept in the DB: shared with other users, can be restored).
CREATE TABLE hidden_properties (
  user_id TEXT NOT NULL REFERENCES users(id),
  property_id TEXT NOT NULL REFERENCES properties(id),
  reason TEXT NOT NULL DEFAULT 'not_suitable',
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, property_id)
);
