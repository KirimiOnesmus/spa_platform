"use strict";

const db = require("../config/database");
const { applyInFilter } = require("../utils/branchAccess");



function buildBaseFilters(tenantId, { branchId, from, to } = {}) {
  const conditions = ["tenant_id = ?"];
  const params = [tenantId];

  if (branchId) {
    conditions.push("branch_id = ?");
    params.push(branchId);
  }
  if (from) {
    conditions.push("DATE(created_at) >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("DATE(created_at) <= ?");
    params.push(to);
  }

  return { conditions, params };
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
      hourly: "%Y-%m-%d %H:00",
      daily: "%Y-%m-%d",
      weekly: "%Y-%u",
      monthly: "%Y-%m",
    }[granularity] ?? "%Y-%m-%d";

  return db.query(
    `SELECT
       DATE_FORMAT(created_at, ?) AS period,
       COUNT(*)                   AS payment_count,
       COALESCE(SUM(amount), 0)  AS revenue
     FROM payments ${where}
     GROUP BY period
     ORDER BY period ASC`,
    [dateFormat, ...params],
  );
}

async function getRevenueByService(tenantId, { branchId, from, to }) {
  const apptConditions = ["a.tenant_id = ?"];
  const apptParams = [tenantId];
  if (branchId) {
    apptConditions.push("a.branch_id = ?");
    apptParams.push(branchId);
  }
  if (from) {
    apptConditions.push("DATE(a.completed_at) >= ?");
    apptParams.push(from);
  }
  if (to) {
    apptConditions.push("DATE(a.completed_at) <= ?");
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
     JOIN services s             ON s.service_id  = a.service_id
     LEFT JOIN service_categories sc ON sc.category_id = s.category_id
     WHERE ${apptConditions.join(" AND ")} AND a.status = 'completed'
     GROUP BY s.service_id, s.name, sc.name
     ORDER BY total_revenue DESC`,
    apptParams,
  );
}

async function getRevenueByBranch(tenantId, { from, to }) {
  return db.query(
    `SELECT
       b.branch_id,
       b.name                          AS branch_name,
       COUNT(p.payment_id)             AS payment_count,
       COALESCE(SUM(p.amount), 0)      AS total_revenue
     FROM payments p
     JOIN branches b ON b.branch_id = p.branch_id
     WHERE p.tenant_id = ?
       AND p.status    = 'confirmed'
       AND (? IS NULL OR DATE(p.created_at) >= ?)
       AND (? IS NULL OR DATE(p.created_at) <= ?)
     GROUP BY b.branch_id, b.name
     ORDER BY total_revenue DESC`,
    [tenantId, from ?? null, from ?? null, to ?? null, to ?? null],
  );
}


async function getAppointmentSummary(
  tenantId,
  { branchId, staffId, from, to },
) {
  const conditions = ["tenant_id = ?"];
  const params = [tenantId];
  if (branchId) {
    conditions.push("branch_id = ?");
    params.push(branchId);
  }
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
  { branchId, from, to, granularity = "daily" },
) {
  const conditions = ["tenant_id = ?"];
  const params = [tenantId];
  if (branchId) {
    conditions.push("branch_id     = ?");
    params.push(branchId);
  }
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
      daily: "%Y-%m-%d",
      weekly: "%Y-%u",
      monthly: "%Y-%m",
    }[granularity] ?? "%Y-%m-%d";

  return db.query(
    `SELECT
       DATE_FORMAT(scheduled_date, ?) AS period,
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

async function getPeakHours(tenantId, { branchId, from, to }) {
  const conditions = ["a.tenant_id = ?", "a.status = 'completed'"];
  const params = [tenantId];
  if (branchId) {
    conditions.push("a.branch_id     = ?");
    params.push(branchId);
  }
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
       HOUR(a.scheduled_time)          AS hour_of_day,
       DAYOFWEEK(a.scheduled_date)     AS day_of_week,
       DAYNAME(a.scheduled_date)       AS day_name,
       COUNT(*)                        AS appointment_count,
       COALESCE(AVG(a.price), 0)       AS avg_revenue
     FROM appointments a
     WHERE ${conditions.join(" AND ")}
     GROUP BY hour_of_day, day_of_week, day_name
     ORDER BY appointment_count DESC`,
    params,
  );
}


async function getStaffPerformance(tenantId, { branchId, from, to }) {
  const conditions = ["a.tenant_id = ?", "a.staff_id IS NOT NULL"];
  const params = [tenantId];
  if (branchId) {
    conditions.push("a.branch_id     = ?");
    params.push(branchId);
  }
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
     JOIN users u               ON u.user_id    = a.staff_id
     LEFT JOIN ratings r        ON r.reference_id = a.appointment_id
                               AND r.rating_type  = 'service'
     WHERE ${conditions.join(" AND ")}
     GROUP BY u.user_id, u.name, u.role
     ORDER BY total_revenue DESC`,
    params,
  );
}


async function getCustomerSummary(tenantId, { branchId, from, to }) {
  const [summary] = await db.query(
    `SELECT
       COUNT(DISTINCT tc.tenant_customer_id)                          AS total_customers,
       SUM(CASE WHEN tc.first_visit_at >= ? THEN 1 ELSE 0 END)       AS new_customers,
       COUNT(DISTINCT CASE WHEN a.appointment_id IS NOT NULL
             THEN tc.tenant_customer_id END)                           AS active_customers,
       ROUND(AVG(customer_appts.appt_count), 2)                       AS avg_appointments_per_customer
     FROM tenant_customers tc
     LEFT JOIN appointments a ON a.tenant_customer_id = tc.tenant_customer_id
                             AND a.status = 'completed'
                             AND (? IS NULL OR DATE(a.scheduled_date) >= ?)
                             AND (? IS NULL OR DATE(a.scheduled_date) <= ?)
     LEFT JOIN (
       SELECT tenant_customer_id, COUNT(*) AS appt_count
       FROM appointments
       WHERE tenant_id = ? AND status = 'completed'
       GROUP BY tenant_customer_id
     ) customer_appts ON customer_appts.tenant_customer_id = tc.tenant_customer_id
     WHERE tc.tenant_id = ?
       AND tc.status    = 'active'`,
    [
      from ?? "1970-01-01",
      from ?? null,
      from ?? null,
      to ?? null,
      to ?? null,
      tenantId,
      tenantId,
    ],
  );

  return summary;
}

async function getTopCustomers(tenantId, { branchId, from, to, limit = 20 }) {
  const conditions = ["a.tenant_id = ?", "a.status = 'completed'"];
  const params = [tenantId];
  if (branchId) {
    conditions.push("a.branch_id     = ?");
    params.push(branchId);
  }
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
     JOIN tenant_customers tc    ON tc.tenant_customer_id = a.tenant_customer_id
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

async function getRetentionRate(tenantId, { from, to }) {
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
       WHERE tenant_id = ? AND status = 'completed'
         AND (? IS NULL OR scheduled_date >= ?)
         AND (? IS NULL OR scheduled_date <= ?)
     ) all_customers
     LEFT JOIN (
       SELECT tenant_customer_id
       FROM appointments
       WHERE tenant_id = ? AND status = 'completed'
       GROUP BY tenant_customer_id
       HAVING COUNT(*) > 1
     ) returning_customers ON returning_customers.tenant_customer_id = all_customers.tenant_customer_id`,
    [tenantId, from ?? null, from ?? null, to ?? null, to ?? null, tenantId],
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

async function getInventoryMovementSummary(tenantId, { branchId, from, to }) {
  const conditions = ["sm.tenant_id = ?"];
  const params = [tenantId];
  if (branchId) {
    conditions.push("sm.branch_id    = ?");
    params.push(branchId);
  }
  if (from) {
    conditions.push("DATE(sm.created_at) >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("DATE(sm.created_at) <= ?");
    params.push(to);
  }

  return db.query(
    `SELECT
       sm.movement_type,
       COUNT(*)                       AS movement_count,
       SUM(ABS(sm.quantity))          AS total_units,
       COALESCE(SUM(ABS(sm.quantity) * p.unit_price), 0) AS total_value
     FROM stock_movements sm
     JOIN products p ON p.product_id = sm.product_id
     WHERE ${conditions.join(" AND ")}
     GROUP BY sm.movement_type
     ORDER BY total_units DESC`,
    params,
  );
}

async function getTopSellingProducts(
  tenantId,
  { branchId, from, to, limit = 20 },
) {
  const conditions = ["sm.tenant_id = ?", "sm.movement_type = 'sale'"];
  const params = [tenantId];
  if (branchId) {
    conditions.push("sm.branch_id    = ?");
    params.push(branchId);
  }
  if (from) {
    conditions.push("DATE(sm.created_at) >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("DATE(sm.created_at) <= ?");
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
     JOIN products p            ON p.product_id  = sm.product_id
     LEFT JOIN product_categories pc ON pc.category_id = p.category_id
     LEFT JOIN inventory i      ON i.product_id  = p.product_id AND i.tenant_id = p.tenant_id
     WHERE ${conditions.join(" AND ")}
     GROUP BY p.product_id, p.name, p.sku, pc.name, i.quantity
     ORDER BY units_sold DESC
     LIMIT ?`,
    [...params, limit],
  );
}


async function getRatingsSummary(tenantId, { branchId, from, to }) {
  const conditions = ["r.tenant_id = ?"];
  const params = [tenantId];
  if (from) {
    conditions.push("DATE(r.created_at) >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("DATE(r.created_at) <= ?");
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

async function getServiceRatings(tenantId, { from, to, limit = 20 }) {
  return db.query(
    `SELECT
       s.service_id,
       s.name                        AS service_name,
       COUNT(r.rating_id)            AS rating_count,
       ROUND(AVG(r.score), 2)        AS avg_score,
       SUM(CASE WHEN r.score >= 4 THEN 1 ELSE 0 END) AS positive_ratings
     FROM ratings r
     JOIN appointments a ON a.appointment_id = r.reference_id AND r.rating_type = 'service'
     JOIN services s     ON s.service_id     = a.service_id
     WHERE r.tenant_id = ?
       AND (? IS NULL OR DATE(r.created_at) >= ?)
       AND (? IS NULL OR DATE(r.created_at) <= ?)
     GROUP BY s.service_id, s.name
     ORDER BY avg_score DESC, rating_count DESC
     LIMIT ?`,
    [tenantId, from ?? null, from ?? null, to ?? null, to ?? null, limit],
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
          AND DATE(created_at) >= ? ${branchFilter}`,
      [tenantId, monthStart, ...branchParams],
    ),

    
    db.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS revenue FROM payments
        WHERE tenant_id = ? AND status = 'confirmed'
          AND DATE(created_at) BETWEEN ? AND ? ${branchFilter}`,
      [tenantId, prevMonthStart, prevMonthEnd, ...branchParams],
    ),


    db.queryOne(
      `SELECT COUNT(*) AS count FROM orders
        WHERE tenant_id = ? AND status IN ('pending_payment','confirmed','preparing') ${branchFilter}`,
      [tenantId, ...branchParams],
    ),


    db.queryOne(
      `SELECT COUNT(*) AS count FROM inventory i
         JOIN products p ON p.product_id = i.product_id
        WHERE i.tenant_id = ? AND p.is_active = 1
          AND i.quantity <= i.low_stock_threshold`,
      [tenantId],
    ),


    db.queryOne(
      `SELECT ROUND(AVG(score), 2) AS avg_score FROM ratings
        WHERE tenant_id = ? AND DATE(created_at) >= ?`,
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
};
