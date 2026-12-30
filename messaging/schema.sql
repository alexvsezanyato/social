-- Applied once by the messaging service after the monolith's initial migrations.
CREATE TABLE chat_dialog (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 owner_id INT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 provider TEXT NOT NULL,
 bot TEXT NOT NULL,
 dialog_key TEXT NOT NULL,
 title TEXT NOT NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(owner_id, provider, bot, dialog_key)
);
ALTER TABLE chat_message
 ALTER COLUMN sender_id DROP NOT NULL,
 ALTER COLUMN recipient_id DROP NOT NULL,
 ALTER COLUMN text TYPE TEXT,
 ADD COLUMN dialog_id BIGINT REFERENCES chat_dialog(id),
 ADD COLUMN client_key TEXT,
 ADD COLUMN reply_to INT UNIQUE REFERENCES chat_message(id),
 ADD CONSTRAINT chat_participants CHECK (
    (dialog_id IS NULL AND sender_id IS NOT NULL AND recipient_id IS NOT NULL)
    OR (dialog_id IS NOT NULL AND ((sender_id IS NULL) <> (recipient_id IS NULL)))
 ),
 ADD CONSTRAINT chat_client_key UNIQUE(sender_id, client_key);
CREATE INDEX chat_dialog_history ON chat_message(dialog_id,id);
CREATE TABLE chat_generation (
 message_id INT PRIMARY KEY REFERENCES chat_message(id),
 dialog_id BIGINT NOT NULL REFERENCES chat_dialog(id),
 attempt INT NOT NULL DEFAULT 1,
 status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processing','failed','done')),
 lease_token TEXT,
 lease_until TIMESTAMPTZ,
 error TEXT
);
CREATE UNIQUE INDEX one_active_generation ON chat_generation(dialog_id)
 WHERE status IN ('queued','processing');
CREATE TABLE chat_outbox (
 message_id INT NOT NULL REFERENCES chat_generation(message_id),
 attempt INT NOT NULL,
 PRIMARY KEY(message_id,attempt)
);
