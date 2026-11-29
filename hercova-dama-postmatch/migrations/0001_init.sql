CREATE TABLE IF NOT EXISTS mecevi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  football_data_id TEXT NOT NULL UNIQUE,
  competition TEXT,
  kickoff_utc TEXT NOT NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  odds_1 REAL,
  odds_x REAL,
  odds_2 REAL,
  prediction TEXT NOT NULL CHECK (prediction IN ('1','X','2')),
  prediction_note TEXT,
  actual_home_goals INTEGER,
  actual_away_goals INTEGER,
  actual_result TEXT CHECK (actual_result IS NULL OR actual_result IN ('1','X','2')),
  prediction_correct INTEGER CHECK (prediction_correct IS NULL OR prediction_correct IN (0,1)),
  result_updated_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_mecevi_kickoff ON mecevi(kickoff_utc);
CREATE INDEX IF NOT EXISTS idx_mecevi_result ON mecevi(actual_result);
CREATE TABLE IF NOT EXISTS hercova_analizi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_end TEXT NOT NULL,
  matches_analyzed INTEGER NOT NULL,
  correct_predictions INTEGER NOT NULL,
  accuracy_percent REAL NOT NULL,
  data_signature TEXT NOT NULL,
  report TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
