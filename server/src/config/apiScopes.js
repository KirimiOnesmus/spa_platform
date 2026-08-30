'use strict';

// Scopes granted to tenant API clients (machine callers), not to portal users.
// Portal users are governed by roles in `authorize.js`; these two systems are
// deliberately separate.
const API_SCOPES = Object.freeze({
  PUBLIC_CONFIG:   'public:config',
  SERVICES_READ:   'services:read',
  BRANCHES_READ:   'branches:read',
  BOOKING_CREATE:  'booking:create',
  BOOKING_READ:    'booking:read',
  PRODUCTS_READ:   'products:read',
  CUSTOMERS_READ:  'customers:read',
});

const API_SCOPE_DEFINITIONS = Object.freeze([
  { scope: API_SCOPES.PUBLIC_CONFIG,  label: 'Public configuration', description: 'Read public tenant configuration.' },
  { scope: API_SCOPES.SERVICES_READ,  label: 'Services',             description: 'Read services and service availability.' },
  { scope: API_SCOPES.BRANCHES_READ,  label: 'Branches',             description: 'Read tenant branches and locations.' },
  { scope: API_SCOPES.BOOKING_CREATE, label: 'Create bookings',      description: 'Create customer bookings.' },
  { scope: API_SCOPES.BOOKING_READ,   label: 'Read bookings',        description: 'Read booking status and details.' },
  { scope: API_SCOPES.PRODUCTS_READ,  label: 'Products',             description: 'Read products and catalogue data.' },
  { scope: API_SCOPES.CUSTOMERS_READ, label: 'Customers',            description: 'Read customer records.' },
]);

const ALL_API_SCOPES = Object.freeze(API_SCOPE_DEFINITIONS.map((item) => item.scope));

function isValidScope(scope) {
  return ALL_API_SCOPES.includes(scope);
}

function sanitizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return [...new Set(scopes.filter((scope) => isValidScope(scope)))];
}

module.exports = {
  API_SCOPES,
  API_SCOPE_DEFINITIONS,
  ALL_API_SCOPES,
  isValidScope,
  sanitizeScopes,
};
