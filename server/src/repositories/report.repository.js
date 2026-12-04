"use strict";

const db = require("../config/database");
const { applyInFilter } = require("../utils/branchAccess");



function buildBaseFilters(tenantId, { branchId, branchIds, from, to } = {}) {
  const conditions = ["tenant_id = ?"];
  const params = [tenantId];

  addBranchFilter(conditions, params, 'branch_id', { branchId, branchIds });
  if (from) {
    conditions.push("created_at::date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("created_at::date <= ?");
    params.push(to);
  }

  return { conditions, params };
}

function addBranchFilter(conditions, params, column, { branchId, branchIds } = {}) {
  if (branchIds !== undefined) applyInFilter(conditions, params, column, branchIds);
  else if (branchId) {
    conditions.push(`${column} = ?`);
    params.push(branchId);
  }
}

async function getRevenueSummary(tenantId, { branchId, from, to }) {
  const { conditions, params } = buildBaseFilters(tenantId, {
    branchId,
    from,
    to,
  });
  const where = `WHERE ${conditions.join(" AND ")} AND status = 'confirmed'`;

  const [summary] = await db.query(
    `SELECT
       COUNT(*)                                         AS total_payments,
       COALESCE(SUM(amount), 0)                        AS total_revenue,
       COALESCE(AVG(amount), 0)                        AS avg_payment,
       COALESCE(MAX(amount), 0)                        AS max_payment,
       COALESCE(MIN(amount), 0)                        AS min_payment,
       SUM(CASE WHEN payment_purpose = 'deposit'  THEN amount ELSE 0 END) AS deposit_revenue,
       SUM(CASE WHEN payment_purpose = 'full'     THEN amount ELSE 0 END) AS full_payment_revenue,
       SUM(CASE WHEN payment_purpose = 'balance'  THEN amount ELSE 0 END) AS balance_revenue,
       SUM(CASE WHEN payment_method  = 'mpesa'    THEN amount ELSE 0 END) AS mpesa_revenue,
       SUM(CASE WHEN payment_method  = 'cash'     THEN amount ELSE 0 END) AS cash_revenue,
       SUM(CASE WHEN payment_method  = 'kcb'      THEN amount ELSE 0 END) AS kcb_revenue,
       SUM(CASE WHEN payment_method  = 'equity'   THEN amount ELSE 0 END) AS equity_revenue
     FROM payments ${where}`,
    params,
  );

  return summary;
}

async function getRevenueTrend(
  tenantId,
  { branchId, from, to, granularity = "daily" },
) {
  const { conditions, params } = buildBaseFilters(tenantId, {
    branchId,
    from,
    to,
  });
  const where = `WHERE ${conditions.join(" AND ")} AND status = 'confirmed'`;

  const dateFormat =
    {
      hourly: "YYYY-MM-DD HH24:00",
      daily: "YYYY-MM-DD",
      weekly: "IYYY-IW",
      monthly: "YYYY-MM",
    }[granularity] ?? "YYYY-MM-DD";

  return db.query(
    `SELECT
       TO_CHAR(created_at AT TIME ZONE 'Africa/Nairobi', ?) AS period,
       COUNT(*)                   AS payment_count,
       COALESCE(SUM(amount), 0)  AS revenue
     FROM payments ${where}
     GROUP BY period
     ORDER BY period ASC`,
    [dateFormat, ...params],
  );
}

async function getRevenueByService(tenantId, { branchId, branchIds, from, to }) {
  const apptConditions = ["a.tenant_id = ?"];
  const apptParams = [tenantId];
  addBranchFilter(apptConditions, apptParams, 'a.branch_id', { branchId, branchIds });
  if (from) {
    apptConditions.push("a.completed_at::date >= ?");
    apptParams.push(from);
  }
  if (to) {
    apptConditions.push("a.completed_at::date <= ?");
    apptParams.push(to);
  }

  return db.query(
    `SELECT
       s.service_id,
       s.name                          AS service_name,
       sc.name                         AS category_name,
       COUNT(a.appointment_id)         AS appointment_count,
       COALESCE(SUM(a.price), 0)       AS total_revenue,
       COALESCE(AVG(a.price), 0)       AS avg_price
     FROM appointments a
     JOIN services s             ON s.service_id  = a.service_id AND s.tenant_id = a.tenant_id
     LEFT JOIN service_categories sc ON sc.category_id = s.category_id AND sc.tenant_id = s.tenant_id
     WHERE ${apptConditions.join(" AND ")} AND a.status = 'completed'
     GROUP BY s.service_id, s.name, sc.name
     ORDER BY total_revenue DESC`,
    apptParams,
  );
}

async function getRevenueByBranch(tenantId, { branchId, branchIds, from, to }) {
  const conditions = ["p.tenant_id = ?", "p.status = 'confirmed'"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'p.branch_id', { branchId, branchIds });
  if (from) { conditions.push('p.created_at::date >= ?'); params.push(from); }
  if (to) { conditions.push('p.created_at::date <= ?'); params.push(to); }
  return db.query(
    `SELECT
       b.branch_id,
       b.name                          AS branch_name,
       COUNT(p.payment_id)             AS payment_count,
       COALESCE(SUM(p.amount), 0)      AS total_revenue
     FROM payments p
     JOIN branches b ON b.branch_id = p.branch_id AND b.tenant_id = p.tenant_id
     WHERE ${conditions.join(' AND ')}
     GROUP BY b.branch_id, b.name
     ORDER BY total_revenue DESC`,
    params,
  );
}


async function getAppointmentSummary(
  tenantId,
  { branchId, branchIds, staffId, from, to },
) {
  const conditions = ["tenant_id = ?"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'branch_id', { branchId, branchIds });
  if (staffId) {
    conditions.push("staff_id  = ?");
    params.push(staffId);
  }
  if (from) {
    conditions.push("scheduled_date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("scheduled_date <= ?");
    params.push(to);
  }

  const where = `WHERE ${conditions.join(" AND ")}`;

  const [summary] = await db.query(
    `SELECT
       COUNT(*)                                                          AS total,
       SUM(CASE WHEN status = 'completed'  THEN 1 ELSE 0 END)          AS completed,
       SUM(CASE WHEN status = 'cancelled'  THEN 1 ELSE 0 END)          AS cancelled,
       SUM(CASE WHEN status = 'no_show'    THEN 1 ELSE 0 END)          AS no_shows,
       SUM(CASE WHEN status = 'scheduled'  THEN 1 ELSE 0 END)          AS scheduled,
       SUM(CASE WHEN status = 'confirmed'  THEN 1 ELSE 0 END)          AS confirmed,
       ROUND(
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) * 100.0
         / NULLIF(COUNT(*), 0), 2
       )                                                                 AS completion_rate,
       ROUND(
         SUM(CASE WHEN status IN ('cancelled','no_show') THEN 1 ELSE 0 END) * 100.0
         / NULLIF(COUNT(*), 0), 2
       )                                                                 AS cancellation_rate,
       COALESCE(AVG(duration_minutes), 0)                               AS avg_duration_minutes,
       COALESCE(SUM(price), 0)                                          AS total_value
     FROM appointments ${where}`,
    params,
  );

  return summary;
}

async function getAppointmentTrend(
  tenantId,
  { branchId, branchIds, from, to, granularity = "daily" },
) {
  const conditions = ["tenant_id = ?"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'branch_id', { branchId, branchIds });
  if (from) {
    conditions.push("scheduled_date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("scheduled_date <= ?");
    params.push(to);
  }

  const dateFormat =
    {
      daily: "YYYY-MM-DD",
      weekly: "IYYY-IW",
      monthly: "YYYY-MM",
    }[granularity] ?? "YYYY-MM-DD";

  return db.query(
    `SELECT
       TO_CHAR(scheduled_date, ?) AS period,
       COUNT(*)                       AS total,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
       SUM(CASE WHEN status = 'no_show'   THEN 1 ELSE 0 END) AS no_shows
     FROM appointments
     WHERE ${conditions.join(" AND ")}
     GROUP BY period
     ORDER BY period ASC`,
    [dateFormat, ...params],
  );
}

async function getPeakHours(tenantId, { branchId, branchIds, from, to }) {
  const conditions = ["a.tenant_id = ?", "a.status = 'completed'"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'a.branch_id', { branchId, branchIds });
  if (from) {
    conditions.push("a.scheduled_date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("a.scheduled_date <= ?");
    params.push(to);
  }

  return db.query(
    `SELECT
       EXTRACT(HOUR FROM a.scheduled_time) AS hour_of_day,
       EXTRACT(DOW FROM a.scheduled_date) AS day_of_week,
       TO_CHAR(a.scheduled_date, 'FMDay') AS day_name,
       COUNT(*)                        AS appointment_count,
       COALESCE(AVG(a.price), 0)       AS avg_revenue
     FROM appointments a
     WHERE ${conditions.join(" AND ")}
     GROUP BY hour_of_day, day_of_week, day_name
     ORDER BY appointment_count DESC`,
    params,
  );
}


async function getStaffPerformance(tenantId, { branchId, branchIds, from, to }) {
  const conditions = ["a.tenant_id = ?", "a.staff_id IS NOT NULL"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'a.branch_id', { branchId, branchIds });
  if (from) {
    conditions.push("a.scheduled_date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("a.scheduled_date <= ?");
    params.push(to);
  }

  return db.query(
    `SELECT
       u.user_id,
       u.name                                                                    AS staff_name,
       u.role,
       COUNT(a.appointment_id)                                                   AS total_appointments,
       SUM(CASE WHEN a.status = 'completed' THEN 1 ELSE 0 END)                  AS completed,
       SUM(CASE WHEN a.status = 'cancelled' THEN 1 ELSE 0 END)                  AS cancelled,
       SUM(CASE WHEN a.status = 'no_show'   THEN 1 ELSE 0 END)                  AS no_shows,
       ROUND(
         SUM(CASE WHEN a.status = 'completed' THEN 1 ELSE 0 END) * 100.0
         / NULLIF(COUNT(*), 0), 2
       )                                                                          AS completion_rate,
       COALESCE(SUM(CASE WHEN a.status = 'completed' THEN a.price ELSE 0 END), 0) AS total_revenue,
       COALESCE(AVG(CASE WHEN a.status = 'completed' THEN a.price END), 0)       AS avg_revenue_per_appointment,
       COALESCE(AVG(r.score), 0)                                                  AS avg_rating,
       COUNT(r.rating_id)                                                          AS rating_count
     FROM appointments a
     JOIN users u               ON u.user_id = a.staff_id AND u.tenant_id = a.tenant_id
     LEFT JOIN ratings r        ON r.tenant_id = a.tenant_id AND r.reference_id = a.appointment_id
                               AND r.rating_type  = 'service'
     WHERE ${conditions.join(" AND ")}
     GROUP BY u.user_id, u.name, u.role
     ORDER BY total_revenue DESC`,
    params,
  );
}


async function getCustomerSummary(tenantId, { branchId, branchIds, from, to }) {
  const customerApptConditions = ["tenant_id = ?", "status = 'completed'"];
  const customerApptParams = [tenantId];
  addBranchFilter(customerApptConditions, customerApptParams, 'branch_id', { branchId, branchIds });
  const hasBranchScope = (branchIds !== undefined && branchIds !== null) || Boolean(branchId);
  const customerScope = !hasBranchScope
    ? ''
    : `AND tc.tenant_customer_id IN (
         SELECT DISTINCT a.tenant_customer_id FROM appointments a
          WHERE a.tenant_id = ? AND a.tenant_customer_id IS NOT NULL
            ${branchIds !== undefined && branchIds !== null
              ? branchIds.length ? `AND a.branch_id IN (${branchIds.map(() => '?').join(',')})` : 'AND 1 = 0'
              : 'AND a.branch_id = ?'}
       )`;
  const customerScopeParams = branchIds !== undefined && branchIds !== null ? branchIds : branchId ? [branchId] : [];
  const [summary] = await db.query(
    `SELECT
       COUNT(DISTINCT tc.tenant_customer_id)                          AS total_customers,
       SUM(CASE WHEN tc.first_visit_at >= ? THEN 1 ELSE 0 END)       AS new_customers,
       COUNT(DISTINCT CASE WHEN a.appointment_id IS NOT NULL
             THEN tc.tenant_customer_id END)                           AS active_customers,
       ROUND(AVG(customer_appts.appt_count), 2)                       AS avg_appointments_per_customer
     FROM tenant_customers tc
     LEFT JOIN appointments a ON a.tenant_customer_id = tc.tenant_customer_id AND a.tenant_id = tc.tenant_id
                             AND a.status = 'completed'
                             AND (CAST(? AS DATE) IS NULL OR a.scheduled_date >= ?)
                             AND (CAST(? AS DATE) IS NULL OR a.scheduled_date <= ?)
     LEFT JOIN (
       SELECT tenant_customer_id, COUNT(*) AS appt_count
       FROM appointments
       WHERE ${customerApptConditions.join(' AND ')}
       GROUP BY tenant_customer_id
     ) customer_appts ON customer_appts.tenant_customer_id = tc.tenant_customer_id
     WHERE tc.tenant_id = ?
       AND tc.status    = 'active'
       ${customerScope}`,
    [
      from ?? "1970-01-01",
      from ?? null,
      from ?? null,
      to ?? null,
      to ?? null,
      ...customerApptParams,
      tenantId,
      ...(customerScope ? [tenantId, ...customerScopeParams] : []),
    ],
  );

  return summary;
}

async function getTopCustomers(tenantId, { branchId, branchIds, from, to, limit = 20 }) {
  const conditions = ["a.tenant_id = ?", "a.status = 'completed'"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'a.branch_id', { branchId, branchIds });
  if (from) {
    conditions.push("a.scheduled_date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("a.scheduled_date <= ?");
    params.push(to);
  }

  return db.query(
    `SELECT
       ci.customer_id,
       ci.name                              AS customer_name,
       ci.phone                             AS customer_phone,
       COUNT(a.appointment_id)              AS visit_count,
       COALESCE(SUM(a.price), 0)            AS total_spent,
       MAX(a.scheduled_date)                AS last_visit,
       COALESCE(AVG(r.score), 0)            AS avg_rating_given
     FROM appointments a
     JOIN tenant_customers tc    ON tc.tenant_customer_id = a.tenant_customer_id AND tc.tenant_id = a.tenant_id
     JOIN customer_identities ci ON ci.customer_id        = tc.customer_id
     LEFT JOIN ratings r         ON r.reference_id = a.appointment_id
                                AND r.rating_type  = 'service'
     WHERE ${conditions.join(" AND ")}
     GROUP BY ci.customer_id, ci.name, ci.phone
     ORDER BY total_spent DESC
     LIMIT ?`,
    [...params, limit],
  );
}

async function getRetentionRate(tenantId, { branchId, branchIds, from, to }) {
  const periodConditions = ["tenant_id = ?", "status = 'completed'"];
  const periodParams = [tenantId];
  addBranchFilter(periodConditions, periodParams, 'branch_id', { branchId, branchIds });
  if (from) { periodConditions.push('scheduled_date >= ?'); periodParams.push(from); }
  if (to) { periodConditions.push('scheduled_date <= ?'); periodParams.push(to); }
  const returningConditions = ["tenant_id = ?", "status = 'completed'"];
  const returningParams = [tenantId];
  addBranchFilter(returningConditions, returningParams, 'branch_id', { branchId, branchIds });
  const [result] = await db.query(
    `SELECT
       COUNT(DISTINCT returning_customers.tenant_customer_id) AS returning_customers,
       COUNT(DISTINCT all_customers.tenant_customer_id)       AS total_customers,
       ROUND(
         COUNT(DISTINCT returning_customers.tenant_customer_id) * 100.0
         / NULLIF(COUNT(DISTINCT all_customers.tenant_customer_id), 0),
         2
       ) AS retention_rate
     FROM (
       SELECT DISTINCT tenant_customer_id
       FROM appointments
       WHERE ${periodConditions.join(' AND ')}
     ) all_customers
     LEFT JOIN (
       SELECT tenant_customer_id
       FROM appointments
       WHERE ${returningConditions.join(' AND ')}
       GROUP BY tenant_customer_id
       HAVING COUNT(*) > 1
     ) returning_customers ON returning_customers.tenant_customer_id = all_customers.tenant_customer_id`,
    [...periodParams, ...returningParams],
  );

  return result;
}


async function getInventorySummary(tenantId) {
  const [summary] = await db.query(
    `SELECT
       COUNT(DISTINCT p.product_id)                                      AS total_products,
       COALESCE(SUM(i.quantity), 0)                                      AS total_units,
       COALESCE(SUM(i.quantity * p.unit_price), 0)                       AS total_stock_value,
       SUM(CASE WHEN i.quantity = 0               THEN 1 ELSE 0 END)    AS out_of_stock,
       SUM(CASE WHEN i.quantity <= i.low_stock_threshold
                 AND i.quantity > 0               THEN 1 ELSE 0 END)    AS low_stock
     FROM products p
     JOIN inventory i ON i.product_id = p.product_id AND i.tenant_id = p.tenant_id
     WHERE p.tenant_id = ? AND p.is_active = 1`,
    [tenantId],
  );

  return summary;
}

async function getInventoryMovementSummary(tenantId, { branchId, branchIds, from, to }) {
  const conditions = ["sm.tenant_id = ?"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'sm.branch_id', { branchId, branchIds });
  if (from) {
    conditions.push("sm.created_at::date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("sm.created_at::date <= ?");
    params.push(to);
  }

  return db.query(
    `SELECT
       sm.movement_type,
       COUNT(*)                       AS movement_count,
       SUM(ABS(sm.quantity))          AS total_units,
       COALESCE(SUM(ABS(sm.quantity) * p.unit_price), 0) AS total_value
     FROM stock_movements sm
     JOIN products p ON p.product_id = sm.product_id AND p.tenant_id = sm.tenant_id
     WHERE ${conditions.join(" AND ")}
     GROUP BY sm.movement_type
     ORDER BY total_units DESC`,
    params,
  );
}

async function getTopSellingProducts(
  tenantId,
  { branchId, branchIds, from, to, limit = 20 },
) {
  const conditions = ["sm.tenant_id = ?", "sm.movement_type = 'sale'"];
  const params = [tenantId];
  addBranchFilter(conditions, params, 'sm.branch_id', { branchId, branchIds });
  if (from) {
    conditions.push("sm.created_at::date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("sm.created_at::date <= ?");
    params.push(to);
  }

  return db.query(
    `SELECT
       p.product_id,
       p.name                              AS product_name,
       p.sku,
       pc.name                             AS category_name,
       SUM(ABS(sm.quantity))               AS units_sold,
       COALESCE(SUM(ABS(sm.quantity) * p.unit_price), 0) AS total_revenue,
       i.quantity                          AS current_stock
     FROM stock_movements sm
     JOIN products p            ON p.product_id = sm.product_id AND p.tenant_id = sm.tenant_id
     LEFT JOIN product_categories pc ON pc.category_id = p.category_id AND pc.tenant_id = p.tenant_id
     LEFT JOIN inventory i      ON i.product_id  = p.product_id AND i.tenant_id = p.tenant_id
     WHERE ${conditions.join(" AND ")}
     GROUP BY p.product_id, p.name, p.sku, pc.name, i.quantity
     ORDER BY units_sold DESC
     LIMIT ?`,
    [...params, limit],
  );
}


async function getRatingsSummary(tenantId, { branchId, branchIds, from, to }) {
  const conditions = ["r.tenant_id = ?"];
  const params = [tenantId];
  if ((branchIds !== undefined && branchIds !== null) || branchId) {
    const appointmentConditions = [
      'a.tenant_id = r.tenant_id',
      'a.appointment_id = r.reference_id',
      "r.rating_type = 'service'",
    ];
    addBranchFilter(appointmentConditions, params, 'a.branch_id', { branchId, branchIds });
    conditions.push(`EXISTS (SELECT 1 FROM appointments a WHERE ${appointmentConditions.join(' AND ')})`);
  }
  if (from) {
    conditions.push("r.created_at::date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("r.created_at::date <= ?");
    params.push(to);
  }

  const [summary] = await db.query(
    `SELECT
       COUNT(*)                                                          AS total_ratings,
       ROUND(AVG(r.score), 2)                                           AS avg_score,
       SUM(CASE WHEN r.score = 5 THEN 1 ELSE 0 END)                    AS five_star,
       SUM(CASE WHEN r.score = 4 THEN 1 ELSE 0 END)                    AS four_star,
       SUM(CASE WHEN r.score = 3 THEN 1 ELSE 0 END)                    AS three_star,
       SUM(CASE WHEN r.score = 2 THEN 1 ELSE 0 END)                    AS two_star,
       SUM(CASE WHEN r.score = 1 THEN 1 ELSE 0 END)                    AS one_star,
       SUM(CASE WHEN r.is_verified = 1 THEN 1 ELSE 0 END)              AS verified_ratings
     FROM ratings r
     WHERE ${conditions.join(" AND ")}`,
    params,
  );

  return summary;
}

async function getServiceRatings(tenantId, { branchId, branchIds, from, to, limit = 20 }) {
  const conditions = ["r.tenant_id = ?"];
  const params = [tenantId];
  if ((branchIds !== undefined && branchIds !== null) || branchId) {
    conditions.push("a.tenant_id = r.tenant_id");
    addBranchFilter(conditions, params, 'a.branch_id', { branchId, branchIds });
  }
  if (from) { conditions.push('r.created_at::date >= ?'); params.push(from); }
  if (to) { conditions.push('r.created_at::date <= ?'); params.push(to); }
  return db.query(
    `SELECT
       s.service_id,
       s.name                        AS service_name,
       COUNT(r.rating_id)            AS rating_count,
       ROUND(AVG(r.score), 2)        AS avg_score,
       SUM(CASE WHEN r.score >= 4 THEN 1 ELSE 0 END) AS positive_ratings
     FROM ratings r
     JOIN appointments a ON a.appointment_id = r.reference_id AND a.tenant_id = r.tenant_id AND r.rating_type = 'service'
     JOIN services s     ON s.service_id     = a.service_id AND s.tenant_id = a.tenant_id
     WHERE ${conditions.join(' AND ')}
     GROUP BY s.service_id, s.name
     ORDER BY avg_score DESC, rating_count DESC
     LIMIT ?`,
    [...params, limit],
  );
}


async function getDashboardKPIs(tenantId, { branchId, branchIds } = {}) {
  const conditions = [];
  const params = [];
  if (branchId) applyInFilter(conditions, params, "branch_id", [branchId]);
  else applyInFilter(conditions, params, "branch_id", branchIds);
  const branchFilter = conditions.length ? `AND ${conditions.join(" AND ")}` : "";
  const branchParams = params;

  const today = new Date().toISOString().split("T")[0];
  const monthStart = today.substring(0, 7) + "-01";
  const prevMonthStart = getPrevMonthStart();
  const prevMonthEnd = getPrevMonthEnd();

  const [
    todayAppts,
    monthRevenue,
    prevMonthRevenue,
    pendingOrders,
    lowStockCount,
    avgRating,
  ] = await Promise.all([
    
    db.query(
      `SELECT COUNT(*) AS count, status FROM appointments
        WHERE tenant_id = ? AND scheduled_date = ? ${branchFilter}
        GROUP BY status`,
      [tenantId, today, ...branchParams],
    ),

    db.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS revenue FROM payments
        WHERE tenant_id = ? AND status = 'confirmed'
          AND created_at::date >= ? ${branchFilter}`,
      [tenantId, monthStart, ...branchParams],
    ),

    
    db.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS revenue FROM payments
        WHERE tenant_id = ? AND status = 'confirmed'
          AND created_at::date BETWEEN ? AND ? ${branchFilter}`,
      [tenantId, prevMonthStart, prevMonthEnd, ...branchParams],
    ),


    db.queryOne(
      `SELECT COUNT(*) AS count FROM orders
        WHERE tenant_id = ? AND status IN ('pending_payment','confirmed','preparing') ${branchFilter}`,
      [tenantId, ...branchParams],
    ),


    db.queryOne(
      `SELECT COUNT(*) AS count FROM inventory i
         JOIN products p ON p.product_id = i.product_id AND p.tenant_id = i.tenant_id
        WHERE i.tenant_id = ? AND p.is_active = 1
          AND i.quantity <= i.low_stock_threshold`,
      [tenantId],
    ),


    db.queryOne(
      `SELECT ROUND(AVG(score), 2) AS avg_score FROM ratings
        WHERE tenant_id = ? AND created_at::date >= ?`,
      [tenantId, monthStart],
    ),
  ]);

  const thisMonth = parseFloat(monthRevenue?.revenue ?? 0);
  const prevMonth = parseFloat(prevMonthRevenue?.revenue ?? 0);
  const revenueGrowth =
    prevMonth > 0
      ? parseFloat((((thisMonth - prevMonth) / prevMonth) * 100).toFixed(2))
      : null;

  return {
    today: {
      appointments: todayAppts.reduce((acc, row) => {
        acc[row.status] = row.count;
        acc.total = (acc.total ?? 0) + row.count;
        return acc;
      }, {}),
    },
    thisMonth: {
      revenue: thisMonth,
      revenueGrowth,
    },
    operations: {
      pendingOrders: pendingOrders?.count ?? 0,
      lowStockItems: lowStockCount?.count ?? 0,
    },
    quality: {
      avgRating: avgRating?.avg_score ?? null,
    },
  };
}

async function getMyReport(tenantId, userId, role, filters = {}) {
  const { branchId, branchIds, from, to, status, page = 1, limit = 9, format } = filters;
  const pageLimit = Math.min(Math.max(Number(limit) || 9, 1), 100);
  const safeLimit = format === 'csv' ? 500 : Math.min((Number(page) - 1) * pageLimit + pageLimit, 5000);
  const offset = (Number(page) - 1) * pageLimit;

  if (role === 'staff') {
    const appointmentConditions = ['a.tenant_id = ?', 'a.staff_id = ?'];
    const appointmentParams = [tenantId, userId];
    addBranchFilter(appointmentConditions, appointmentParams, 'a.branch_id', { branchId, branchIds });
    if (from) { appointmentConditions.push('a.scheduled_date >= ?'); appointmentParams.push(from); }
    if (to) { appointmentConditions.push('a.scheduled_date <= ?'); appointmentParams.push(to); }
    if (status) { appointmentConditions.push('a.status = ?'); appointmentParams.push(status); }

    const shiftConditions = ['sh.tenant_id = ?', 'sh.user_id = ?'];
    const shiftParams = [tenantId, userId];
    addBranchFilter(shiftConditions, shiftParams, 'sh.branch_id', { branchId, branchIds });
    if (from) { shiftConditions.push('sh.clock_in_at::date >= ?'); shiftParams.push(from); }
    if (to) { shiftConditions.push('sh.clock_in_at::date <= ?'); shiftParams.push(to); }

    const [appointments, shifts, [appointmentStats = {}], [shiftStats = {}]] = await Promise.all([
      db.query(
        `SELECT 'Appointment' AS activity_type, a.scheduled_date::text AS activity_date,
                a.scheduled_time::text AS start_time, NULL::text AS end_time,
                a.duration_minutes, a.status, b.name AS branch_name,
                s.name AS description
           FROM appointments a
       JOIN services s ON s.service_id = a.service_id AND s.tenant_id = a.tenant_id
           JOIN branches b ON b.branch_id = a.branch_id AND b.tenant_id = a.tenant_id
          WHERE ${appointmentConditions.join(' AND ')}
          ORDER BY a.scheduled_date DESC, a.scheduled_time DESC
          LIMIT ?`,
        [...appointmentParams, safeLimit],
      ),
      db.query(
        `SELECT 'Attendance' AS activity_type, sh.clock_in_at::date::text AS activity_date,
                TO_CHAR(sh.clock_in_at, 'HH24:MI') AS start_time,
                CASE WHEN sh.clock_out_at IS NULL THEN NULL ELSE TO_CHAR(sh.clock_out_at, 'HH24:MI') END AS end_time,
                COALESCE(sh.duration_minutes, 0) AS duration_minutes, sh.status,
                b.name AS branch_name, 'Clocked shift' AS description
           FROM staff_shifts sh
           JOIN branches b ON b.branch_id = sh.branch_id AND b.tenant_id = sh.tenant_id
          WHERE ${shiftConditions.join(' AND ')}
          ORDER BY sh.clock_in_at DESC
          LIMIT ?`,
        [...shiftParams, safeLimit],
      ),
      db.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE a.status = 'completed') AS completed FROM appointments a WHERE ${appointmentConditions.join(' AND ')}`, appointmentParams),
      db.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE sh.status IN ('closed','edited')) AS attended, COALESCE(SUM(sh.duration_minutes), 0) AS minutes FROM staff_shifts sh WHERE ${shiftConditions.join(' AND ')}`, shiftParams),
    ]);
    const mergedRows = [...appointments, ...shifts].sort((a, b) => String(b.activity_date).localeCompare(String(a.activity_date)) || String(b.start_time || '').localeCompare(String(a.start_time || '')));
    const rows = format === 'csv' ? mergedRows : mergedRows.slice(offset, offset + pageLimit);
    const total = Number(appointmentStats.total || 0) + Number(shiftStats.total || 0);
    return {
      summary: {
        appointmentCount: Number(appointmentStats.total || 0),
        completedAppointments: Number(appointmentStats.completed || 0),
        attendedShifts: Number(shiftStats.attended || 0),
        workedMinutes: Number(shiftStats.minutes || 0),
      },
      rows,
      total,
      page: Number(page),
      limit: pageLimit,
    };
  }

  if (role === 'dispatch_officer') {
    const orderConditions = ['o.tenant_id = ?', '(o.assigned_dispatch_id = ? OR o.dispatched_by = ?)'];
    const orderParams = [tenantId, userId, userId];
    addBranchFilter(orderConditions, orderParams, 'o.branch_id', { branchId, branchIds });
    if (from) { orderConditions.push('o.created_at::date >= ?'); orderParams.push(from); }
    if (to) { orderConditions.push('o.created_at::date <= ?'); orderParams.push(to); }
    if (status) { orderConditions.push('o.status = ?'); orderParams.push(status); }

    const transferConditions = ['tr.tenant_id = ?', '(tr.created_by = ? OR tr.dispatched_by = ?)'];
    const transferParams = [tenantId, userId, userId];
    if (branchIds !== null && branchIds !== undefined) {
      if (!branchIds.length) transferConditions.push('1 = 0');
      else {
        transferConditions.push(`(tr.from_branch_id IN (${branchIds.map(() => '?').join(',')}) OR tr.to_branch_id IN (${branchIds.map(() => '?').join(',')}))`);
        transferParams.push(...branchIds, ...branchIds);
      }
    } else if (branchId) {
      transferConditions.push('(tr.from_branch_id = ? OR tr.to_branch_id = ?)');
      transferParams.push(branchId, branchId);
    }
    if (from) { transferConditions.push('tr.created_at::date >= ?'); transferParams.push(from); }
    if (to) { transferConditions.push('tr.created_at::date <= ?'); transferParams.push(to); }
    if (status) { transferConditions.push('tr.status = ?'); transferParams.push(status); }

    const [orders, transfers, [orderStats = {}], [transferStats = {}]] = await Promise.all([
      db.query(
        `SELECT 'Order' AS activity_type, o.created_at::date::text AS activity_date,
                o.dispatched_at::text AS start_time, o.completed_at::text AS end_time,
                o.status, b.name AS branch_name,
                COALESCE(o.courier_name, o.order_type, 'Order') AS description
           FROM orders o
           JOIN branches b ON b.branch_id = o.branch_id AND b.tenant_id = o.tenant_id
          WHERE ${orderConditions.join(' AND ')}
          ORDER BY o.created_at DESC
          LIMIT ?`,
        [...orderParams, safeLimit],
      ),
      db.query(
        `SELECT 'Stock transfer' AS activity_type, tr.created_at::date::text AS activity_date,
                tr.dispatched_at::text AS start_time, tr.received_at::text AS end_time,
                tr.status, COALESCE(src.name, 'Warehouse') || ' → ' || dst.name AS branch_name,
                COUNT(ti.item_id)::text || ' items' AS description
           FROM stock_transfers tr
           LEFT JOIN branches src ON src.branch_id = tr.from_branch_id AND src.tenant_id = tr.tenant_id
           JOIN branches dst ON dst.branch_id = tr.to_branch_id AND dst.tenant_id = tr.tenant_id
           LEFT JOIN stock_transfer_items ti ON ti.transfer_id = tr.transfer_id
          WHERE ${transferConditions.join(' AND ')}
          GROUP BY tr.transfer_id, src.name, dst.name
          ORDER BY tr.created_at DESC
          LIMIT ?`,
        [...transferParams, safeLimit],
      ),
      db.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE o.status = 'completed') AS completed FROM orders o WHERE ${orderConditions.join(' AND ')}`, orderParams),
      db.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE tr.status IN ('received','closed')) AS completed FROM stock_transfers tr WHERE ${transferConditions.join(' AND ')}`, transferParams),
    ]);
    const mergedRows = [...orders, ...transfers].sort((a, b) => String(b.activity_date).localeCompare(String(a.activity_date)) || String(b.start_time || '').localeCompare(String(a.start_time || '')));
    const rows = format === 'csv' ? mergedRows : mergedRows.slice(offset, offset + pageLimit);
    const total = Number(orderStats.total || 0) + Number(transferStats.total || 0);
    return {
      summary: {
        orderCount: Number(orderStats.total || 0),
        completedOrders: Number(orderStats.completed || 0),
        transferCount: Number(transferStats.total || 0),
        completedTransfers: Number(transferStats.completed || 0),
      },
      rows,
      total,
      page: Number(page),
      limit: pageLimit,
    };
  }

  return { summary: {}, rows: [], total: 0, page: Number(page), limit: pageLimit };
}

function getPrevMonthStart() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().split("T")[0];
}

function getPrevMonthEnd() {
  const d = new Date();
  d.setDate(0); // last day of prev month
  return d.toISOString().split("T")[0];
}

module.exports = {
  getRevenueSummary,
  getRevenueTrend,
  getRevenueByService,
  getRevenueByBranch,
  getAppointmentSummary,
  getAppointmentTrend,
  getPeakHours,
  getStaffPerformance,
  getCustomerSummary,
  getTopCustomers,
  getRetentionRate,
  getInventorySummary,
  getInventoryMovementSummary,
  getTopSellingProducts,
  getRatingsSummary,
  getServiceRatings,
  getDashboardKPIs,
  getMyReport,
};
