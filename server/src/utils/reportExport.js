'use strict';


function toCSV(rows, { columns, headers = {} } = {}) {
  if (!rows?.length) return '\uFEFF'; // BOM only

  const cols = columns ?? Object.keys(rows[0]);


  const headerRow = cols.map((col) => escapeCell(headers[col] ?? col)).join(',');


  const dataRows = rows.map((row) =>
    cols.map((col) => escapeCell(row[col])).join(','),
  );

  return '\uFEFF' + [headerRow, ...dataRows].join('\r\n');
}


function escapeCell(value) {
  if (value === null || value === undefined) return '';

  const str = String(value);


  const INJECTION_CHARS = ['=', '+', '-', '@', '\t', '\r'];
  const safe = INJECTION_CHARS.some((c) => str.startsWith(c)) ? `\t${str}` : str;


  if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }

  return safe;
}


function setCsvHeaders(res, filename) {
  const safeFilename = filename.replace(/[^a-z0-9_-]/gi, '_');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.csv"`);
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
}


const COLUMN_DEFS = {
  revenue_trend: {
    columns: ['period', 'payment_count', 'revenue'],
    headers: { period: 'Period', payment_count: 'Payments', revenue: 'Revenue (KES)' },
  },
  revenue_by_service: {
    columns: ['service_name', 'category_name', 'appointment_count', 'total_revenue', 'avg_price'],
    headers: { service_name: 'Service', category_name: 'Category', appointment_count: 'Appointments', total_revenue: 'Total Revenue (KES)', avg_price: 'Avg Price (KES)' },
  },
  revenue_by_branch: {
    columns: ['branch_name', 'payment_count', 'total_revenue'],
    headers: { branch_name: 'Branch', payment_count: 'Payments', total_revenue: 'Total Revenue (KES)' },
  },
  appointment_trend: {
    columns: ['period', 'total', 'completed', 'cancelled', 'no_shows'],
    headers: { period: 'Period', total: 'Total', completed: 'Completed', cancelled: 'Cancelled', no_shows: 'No Shows' },
  },
  peak_hours: {
    columns: ['day_name', 'hour_of_day', 'appointment_count', 'avg_revenue'],
    headers: { day_name: 'Day', hour_of_day: 'Hour', appointment_count: 'Appointments', avg_revenue: 'Avg Revenue (KES)' },
  },
  staff_performance: {
    columns: ['staff_name', 'role', 'total_appointments', 'completed', 'cancelled', 'completion_rate', 'total_revenue', 'avg_rating'],
    headers: { staff_name: 'Staff', role: 'Role', total_appointments: 'Total', completed: 'Completed', cancelled: 'Cancelled', completion_rate: 'Completion %', total_revenue: 'Revenue (KES)', avg_rating: 'Avg Rating' },
  },
  top_customers: {
    columns: ['customer_name', 'customer_phone', 'visit_count', 'total_spent', 'last_visit', 'avg_rating_given'],
    headers: { customer_name: 'Customer', customer_phone: 'Phone', visit_count: 'Visits', total_spent: 'Total Spent (KES)', last_visit: 'Last Visit', avg_rating_given: 'Avg Rating Given' },
  },
  top_products: {
    columns: ['product_name', 'sku', 'category_name', 'units_sold', 'total_revenue', 'current_stock'],
    headers: { product_name: 'Product', sku: 'SKU', category_name: 'Category', units_sold: 'Units Sold', total_revenue: 'Revenue (KES)', current_stock: 'Current Stock' },
  },
  service_ratings: {
    columns: ['service_name', 'rating_count', 'avg_score', 'positive_ratings'],
    headers: { service_name: 'Service', rating_count: 'Ratings', avg_score: 'Avg Score', positive_ratings: 'Positive (4-5★)' },
  },
  my_report: {
    columns: ['activity_type', 'activity_date', 'branch_name', 'status', 'description', 'start_time', 'end_time', 'duration_minutes'],
    headers: { activity_type: 'Activity', activity_date: 'Date', branch_name: 'Branch', status: 'Status', description: 'Details', start_time: 'Start', end_time: 'End', duration_minutes: 'Duration (minutes)' },
  },
};

module.exports = { toCSV, setCsvHeaders, escapeCell, COLUMN_DEFS };
