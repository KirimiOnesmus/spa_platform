-- Phase 8: payment workflow states on the shared conversation.

ALTER TABLE customer_conversations
  DROP CONSTRAINT chk_cc_workflow_state;

ALTER TABLE customer_conversations
  ADD CONSTRAINT chk_cc_workflow_state
    CHECK (workflow_state IN (
      'NEW','DISCOVERY','SERVICE_SELECTED','BRANCH_SELECTED','TIME_SELECTED',
      'HOLD_CREATED','PAYMENT_PENDING','PAYMENT_CONFIRMED','BOOKING_CONFIRMED',
      'HANDOFF','CLOSED'
    ));
