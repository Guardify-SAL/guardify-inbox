-- Hidden chats: an admin can hide a conversation from the inbox without
-- deleting anything. hidden_at is set while it's hidden; clearing it (or a
-- new customer message) brings the chat back. Nullable, no default, so no
-- existing row changes.
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ;
