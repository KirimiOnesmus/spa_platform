-- Defense in depth for tenant-owned relationships. API services already scope
-- these references by tenant; these triggers make the database reject a
-- cross-tenant reference if a future code path forgets that check.

CREATE OR REPLACE FUNCTION enforce_same_tenant_reference()
RETURNS TRIGGER AS $$
DECLARE
  reference_id     TEXT;
  reference_tenant TEXT;
BEGIN
  reference_id := to_jsonb(NEW) ->> TG_ARGV[0];
  IF reference_id IS NULL THEN
    RETURN NEW;
  END IF;

  EXECUTE format(
    'SELECT tenant_id::text FROM %I WHERE %I::text = $1',
    TG_ARGV[1],
    TG_ARGV[2]
  )
  INTO reference_tenant
  USING reference_id;

  IF reference_tenant IS DISTINCT FROM NEW.tenant_id::text THEN
    RAISE EXCEPTION 'tenant ownership mismatch on %.%', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_tenant_settings_branch
  BEFORE INSERT OR UPDATE ON tenant_settings
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');

CREATE TRIGGER trg_services_category
  BEFORE INSERT OR UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('category_id', 'service_categories', 'category_id');

CREATE TRIGGER trg_branch_services_branch
  BEFORE INSERT OR UPDATE ON branch_services
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_branch_services_service
  BEFORE INSERT OR UPDATE ON branch_services
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('service_id', 'services', 'service_id');

CREATE TRIGGER trg_staff_services_user
  BEFORE INSERT OR UPDATE ON staff_services
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('user_id', 'users', 'user_id');
CREATE TRIGGER trg_staff_services_service
  BEFORE INSERT OR UPDATE ON staff_services
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('service_id', 'services', 'service_id');
CREATE TRIGGER trg_staff_services_branch
  BEFORE INSERT OR UPDATE ON staff_services
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');

CREATE TRIGGER trg_user_branch_assignments_user
  BEFORE INSERT OR UPDATE ON user_branch_assignments
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('user_id', 'users', 'user_id');
CREATE TRIGGER trg_user_branch_assignments_branch
  BEFORE INSERT OR UPDATE ON user_branch_assignments
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');

CREATE TRIGGER trg_staff_schedules_user
  BEFORE INSERT OR UPDATE ON staff_schedules
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('user_id', 'users', 'user_id');
CREATE TRIGGER trg_staff_schedules_branch
  BEFORE INSERT OR UPDATE ON staff_schedules
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_staff_time_off_user
  BEFORE INSERT OR UPDATE ON staff_time_off
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('user_id', 'users', 'user_id');
CREATE TRIGGER trg_staff_time_off_branch
  BEFORE INSERT OR UPDATE ON staff_time_off
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');

CREATE TRIGGER trg_staff_id_cards_user
  BEFORE INSERT OR UPDATE ON staff_id_cards
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('user_id', 'users', 'user_id');
CREATE TRIGGER trg_staff_id_cards_branch
  BEFORE INSERT OR UPDATE ON staff_id_cards
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_qr_tokens_card
  BEFORE INSERT OR UPDATE ON qr_tokens
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('card_id', 'staff_id_cards', 'card_id');

CREATE TRIGGER trg_attendance_devices_branch
  BEFORE INSERT OR UPDATE ON attendance_devices
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_staff_shifts_user
  BEFORE INSERT OR UPDATE ON staff_shifts
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('user_id', 'users', 'user_id');
CREATE TRIGGER trg_staff_shifts_branch
  BEFORE INSERT OR UPDATE ON staff_shifts
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_staff_shifts_card
  BEFORE INSERT OR UPDATE ON staff_shifts
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('card_id', 'staff_id_cards', 'card_id');
CREATE TRIGGER trg_staff_shifts_clock_in_device
  BEFORE INSERT OR UPDATE ON staff_shifts
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('clock_in_device_id', 'attendance_devices', 'device_id');
CREATE TRIGGER trg_staff_shifts_clock_out_device
  BEFORE INSERT OR UPDATE ON staff_shifts
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('clock_out_device_id', 'attendance_devices', 'device_id');

CREATE TRIGGER trg_booking_holds_branch
  BEFORE INSERT OR UPDATE ON booking_holds
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_booking_holds_customer
  BEFORE INSERT OR UPDATE ON booking_holds
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('tenant_customer_id', 'tenant_customers', 'tenant_customer_id');
CREATE TRIGGER trg_booking_holds_service
  BEFORE INSERT OR UPDATE ON booking_holds
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('service_id', 'services', 'service_id');
CREATE TRIGGER trg_booking_holds_staff
  BEFORE INSERT OR UPDATE ON booking_holds
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('staff_id', 'users', 'user_id');

CREATE TRIGGER trg_appointments_branch
  BEFORE INSERT OR UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_appointments_customer
  BEFORE INSERT OR UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('tenant_customer_id', 'tenant_customers', 'tenant_customer_id');
CREATE TRIGGER trg_appointments_service
  BEFORE INSERT OR UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('service_id', 'services', 'service_id');
CREATE TRIGGER trg_appointments_staff
  BEFORE INSERT OR UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('staff_id', 'users', 'user_id');
CREATE TRIGGER trg_appointments_booking_hold
  BEFORE INSERT OR UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('booking_hold_id', 'booking_holds', 'hold_id');

CREATE TRIGGER trg_inventory_product
  BEFORE INSERT OR UPDATE ON inventory
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('product_id', 'products', 'product_id');
CREATE TRIGGER trg_stock_movements_product
  BEFORE INSERT OR UPDATE ON stock_movements
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('product_id', 'products', 'product_id');
CREATE TRIGGER trg_stock_movements_branch
  BEFORE INSERT OR UPDATE ON stock_movements
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_stock_transfers_from_branch
  BEFORE INSERT OR UPDATE ON stock_transfers
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('from_branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_stock_transfers_to_branch
  BEFORE INSERT OR UPDATE ON stock_transfers
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('to_branch_id', 'branches', 'branch_id');

CREATE TRIGGER trg_orders_branch
  BEFORE INSERT OR UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('branch_id', 'branches', 'branch_id');
CREATE TRIGGER trg_orders_customer
  BEFORE INSERT OR UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('tenant_customer_id', 'tenant_customers', 'tenant_customer_id');

CREATE TRIGGER trg_inbox_direct_recipient
  BEFORE INSERT OR UPDATE ON inbox_messages
  FOR EACH ROW EXECUTE FUNCTION enforce_same_tenant_reference('recipient_user_id', 'users', 'user_id');
