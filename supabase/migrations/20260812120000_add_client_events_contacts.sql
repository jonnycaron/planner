-- Add poc_status to clients (was missing from initial schema)
ALTER TABLE clients ADD COLUMN IF NOT EXISTS poc_status text NOT NULL DEFAULT 'Discovery';

-- client_events: chronological activity log per client
CREATE TABLE IF NOT EXISTS client_events (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id     uuid         NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  user_id       uuid         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type    text         NOT NULL,
  title         text         NOT NULL,
  notes         text,
  stakeholders  text,
  event_date    date         NOT NULL DEFAULT current_date,
  created_at    timestamptz  NOT NULL DEFAULT now()
);

ALTER TABLE client_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client_events: owner full access" ON client_events
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS client_events_client_id_idx ON client_events (client_id);
CREATE INDEX IF NOT EXISTS client_events_event_date_idx ON client_events (event_date DESC);

-- client_contacts: stakeholders per client
CREATE TABLE IF NOT EXISTS client_contacts (
  id         uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id  uuid         NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  user_id    uuid         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       text         NOT NULL,
  role       text,
  notes      text,
  created_at timestamptz  NOT NULL DEFAULT now()
);

ALTER TABLE client_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client_contacts: owner full access" ON client_contacts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS client_contacts_client_id_idx ON client_contacts (client_id);
