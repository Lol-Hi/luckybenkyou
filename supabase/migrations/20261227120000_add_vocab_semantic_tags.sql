-- Add offline semantic_tags column to content.vocab (Issue #62 / Parent #60).
-- Table-level RLS policies (backend_reader_select, pipeline_writer_all) and
-- least-privilege grants on content.vocab automatically cover the new column.

ALTER TABLE content.vocab
  ADD COLUMN semantic_tags text[] NOT NULL DEFAULT '{}'::text[];
