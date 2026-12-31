-- Messages sent to the queue per UTC day: keeps us inside the free tier (10 000 operations/day ≈ 3 per message).
CREATE TABLE queue_budget (
  day TEXT PRIMARY KEY,
  sent INTEGER NOT NULL DEFAULT 0,
  dropped INTEGER NOT NULL DEFAULT 0
);
