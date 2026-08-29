"use strict";

const db = require("../config/database");
const { enqueueWrite } = require("../utils/dualWrite");
const { generateId } = require("../utils/crypto");

async function findById(inquiryId, tenantId) {
  const inquiry = await db.queryOne(
    `SELECT pi.*,
            ci.name   AS customer_name,
            ci.phone  AS customer_phone,
            ci.email  AS customer_email,
            b.name    AS branch_name,
            u.name    AS assigned_to_name
       FROM package_inquiries pi
       JOIN tenant_customers tc    ON tc.tenant_customer_id = pi.tenant_customer_id
       JOIN customer_identities ci ON ci.customer_id        = tc.customer_id
       LEFT JOIN branches b        ON b.branch_id           = pi.branch_id
       LEFT JOIN users u           ON u.user_id             = pi.assigned_to
      WHERE pi.inquiry_id = ? AND pi.tenant_id = ?`,
    [inquiryId, tenantId],
  );

  if (!inquiry) return null;

  const services = await db.query(
    `SELECT pis.item_id, pis.service_id, pis.quantity, pis.unit_price, pis.notes,
            s.name AS service_name, s.duration_minutes, s.base_price
       FROM package_inquiry_services pis
       JOIN services s ON s.service_id = pis.service_id
      WHERE pis.inquiry_id = ?`,
    [inquiryId],
  );

  const history = await db.query(
    `SELECT pish.previous_status, pish.new_status, pish.notes, pish.created_at,
            u.name AS changed_by_name
       FROM package_inquiry_status_history pish
       LEFT JOIN users u ON u.user_id = pish.changed_by
      WHERE pish.inquiry_id = ?
      ORDER BY pish.created_at ASC`,
    [inquiryId],
  );

  return { ...inquiry, services, history };
}

async function findByTenant(
  tenantId,
  { status, branchId, assignedTo, page = 1, limit = 20 } = {},
) {
  const offset = (page - 1) * limit;
  const conditions = ["pi.tenant_id = ?"];
  const params = [tenantId];

  if (status) {
    conditions.push("pi.status = ?");
    params.push(status);
  }
  if (branchId) {
    conditions.push("pi.branch_id = ?");
    params.push(branchId);
  }
  if (assignedTo) {
    conditions.push("pi.assigned_to = ?");
    params.push(assignedTo);
  }

  const where = `WHERE ${conditions.join(" AND ")}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT pi.inquiry_id, pi.title, pi.status, pi.quoted_price, pi.final_price,
              pi.scheduled_date, pi.created_at, pi.expires_at,
              ci.name  AS customer_name,
              ci.phone AS customer_phone,
              b.name   AS branch_name,
              u.name   AS assigned_to_name
         FROM package_inquiries pi
         JOIN tenant_customers tc    ON tc.tenant_customer_id = pi.tenant_customer_id
         JOIN customer_identities ci ON ci.customer_id        = tc.customer_id
         LEFT JOIN branches b        ON b.branch_id           = pi.branch_id
         LEFT JOIN users u           ON u.user_id             = pi.assigned_to
         ${where}
        ORDER BY pi.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(
      `SELECT COUNT(*) AS total FROM package_inquiries pi ${where}`,
      params,
    ),
  ]);

  return { rows, total };
}

async function create({
  tenantId,
  branchId,
  tenantCustomerId,
  title,
  description,
  services,
  notes,
  assignedTo,
  createdBy,
}) {
  return db.withTransaction(async (conn) => {
    const inquiryId = generateId();
    const payload = {
      inquiry_id: inquiryId,
      tenant_id: tenantId,
      branch_id: branchId ?? null,
      tenant_customer_id: tenantCustomerId,
      title,
      description: description ?? null,
      status: "pending",
      notes: notes ?? null,
      assigned_to: assignedTo ?? null,
      created_by: createdBy ?? null,
    };

    await db.query(
      `INSERT INTO package_inquiries
         (inquiry_id, tenant_id, branch_id, tenant_customer_id, title,
          description, status, notes, assigned_to, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.inquiry_id,
        payload.tenant_id,
        payload.branch_id,
        payload.tenant_customer_id,
        payload.title,
        payload.description,
        payload.status,
        payload.notes,
        payload.assigned_to,
        payload.created_by,
      ],
      conn,
    );

    for (const svc of services ?? []) {
      await db.query(
        `INSERT INTO package_inquiry_services
           (item_id, inquiry_id, service_id, quantity, notes)
         VALUES (?, ?, ?, ?, ?)`,
        [
          generateId(),
          inquiryId,
          svc.serviceId,
          svc.quantity ?? 1,
          svc.notes ?? null,
        ],
        conn,
      );
    }

    enqueueWrite({
      collection: "package_inquiries",
      operation: "INSERT",
      payload,
      primaryKey: inquiryId,
      tenantId,
    });
    return inquiryId;
  });
}

async function updateStatus(
  inquiryId,
  tenantId,
  { newStatus, changedBy, notes, extraFields = {} },
) {
  const current = await db.queryOne(
    "SELECT status FROM package_inquiries WHERE inquiry_id = ? AND tenant_id = ?",
    [inquiryId, tenantId],
  );
  if (!current) return false;

  const timestampMap = {
    confirmed: "confirmed_at",
    completed: "completed_at",
    cancelled: "cancelled_at",
  };

  const setClauses = ["status = ?", "updated_at = NOW()"];
  const setValues = [newStatus];

  if (timestampMap[newStatus]) {
    setClauses.push(`${timestampMap[newStatus]} = NOW()`);
  }

  for (const [k, v] of Object.entries(extraFields)) {
    setClauses.push(`${k} = ?`);
    setValues.push(v);
  }

  await db.withTransaction(async (conn) => {
    await db.query(
      `UPDATE package_inquiries SET ${setClauses.join(", ")}
        WHERE inquiry_id = ? AND tenant_id = ?`,
      [...setValues, inquiryId, tenantId],
      conn,
    );

    await db.query(
      `INSERT INTO package_inquiry_status_history
         (history_id, inquiry_id, previous_status, new_status, changed_by, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        generateId(),
        inquiryId,
        current.status,
        newStatus,
        changedBy ?? null,
        notes ?? null,
      ],
      conn,
    );
  });

  enqueueWrite({
    collection: "package_inquiries",
    operation: "UPDATE",
    payload: { inquiry_id: inquiryId, tenant_id: tenantId, status: newStatus },
    primaryKey: inquiryId,
    tenantId,
  });
  return true;
}

async function addQuote(
  inquiryId,
  tenantId,
  { quotedPrice, depositRequired, expiresAt, changedBy },
) {
  return updateStatus(inquiryId, tenantId, {
    newStatus: "quoted",
    changedBy,
    extraFields: {
      quoted_price: quotedPrice,
      deposit_required: depositRequired ?? null,
      expires_at: expiresAt ?? null,
    },
  });
}

module.exports = { findById, findByTenant, create, updateStatus, addQuote };
