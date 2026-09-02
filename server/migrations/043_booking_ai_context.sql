-- Phase 7: persist collected booking entities across turns.
-- The model must not own this state; the orchestrator reads and writes it.

ALTER TABLE customer_conversations
  ADD COLUMN workflow_context TEXT NULL AFTER workflow_state;
