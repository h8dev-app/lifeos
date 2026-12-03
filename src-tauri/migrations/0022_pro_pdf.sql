-- Quotes and invoices on PDF: detailed lines and the client's address.
-- New empty columns only.
ALTER TABLE pro_docs ADD COLUMN lines TEXT;           -- JSON [{label, qty, unitCents}]
ALTER TABLE pro_docs ADD COLUMN client_address TEXT;
