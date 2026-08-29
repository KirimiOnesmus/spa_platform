'use strict';


const ROLES = Object.freeze({
  SYSTEM_ADMIN:     'system_admin',
  OWNER:            'owner',
  MANAGER:          'manager',
  DISPATCH_OFFICER: 'dispatch_officer',
  STAFF:            'staff',
  CUSTOMER:         'customer',
});


const MFA_REQUIRED_ROLES = Object.freeze([
  ROLES.SYSTEM_ADMIN,
  ROLES.OWNER,
  ROLES.MANAGER,
]);


const TENANT_ROLES = Object.freeze([
  ROLES.OWNER,
  ROLES.MANAGER,
  ROLES.DISPATCH_OFFICER,
  ROLES.STAFF,
]);


const TENANT_STATUS = Object.freeze({
  TRIAL:     'trial',
  ACTIVE:    'active',
  SUSPENDED: 'suspended',
  CLOSED:    'closed',
});


const BRANCH_TYPE = Object.freeze({
  BRANCH:    'branch',
  WAREHOUSE: 'warehouse',
});


const USER_STATUS = Object.freeze({
  ACTIVE:    'active',
  INACTIVE:  'inactive',
  SUSPENDED: 'suspended',
});


const APPOINTMENT_STATUS = Object.freeze({
  SCHEDULED:   'scheduled',
  CONFIRMED:   'confirmed',
  IN_PROGRESS: 'in_progress',
  COMPLETED:   'completed',
  CANCELLED:   'cancelled',
  NO_SHOW:     'no_show',
});


const ORDER_STATUS = Object.freeze({
  PENDING_PAYMENT:   'pending_payment',
  CONFIRMED:         'confirmed',
  PREPARING:         'preparing',
  READY_FOR_PICKUP:  'ready_for_pickup',
  OUT_FOR_DELIVERY:  'out_for_delivery',
  COMPLETED:         'completed',
  CANCELLED:         'cancelled',
  REFUNDED:          'refunded',
});


const PAYMENT_STATUS = Object.freeze({
  PENDING:        'pending',
  CONFIRMED:      'confirmed',
  REFUNDED:       'refunded',
  PARTIAL_REFUND: 'partial_refund',
  FAILED:         'failed',
});


const PAYMENT_METHOD = Object.freeze({
  MPESA:   'mpesa',
  KCB:     'kcb',
  EQUITY:  'equity',
  IM_BANK: 'im_bank',
  CASH:    'cash',
});


const PAYMENT_PURPOSE = Object.freeze({
  FULL:    'full',
  DEPOSIT: 'deposit',
  BALANCE: 'balance',
});


const PAYMENT_REFERENCE_TYPE = Object.freeze({
  APPOINTMENT:     'appointment',
  ORDER:           'order',
  PACKAGE_INQUIRY: 'package_inquiry',
});


const TRANSFER_STATUS = Object.freeze({
  DRAFT:               'draft',
  DISPATCHED:          'dispatched',
  PARTIALLY_RECEIVED:  'partially_received',
  RECEIVED:            'received',
  DISCREPANCY_FLAGGED: 'discrepancy_flagged',
  CLOSED:              'closed',
});


const PRODUCT_UNIT_STATUS = Object.freeze({
  REGISTERED: 'registered',
  SOLD:       'sold',
  DELIVERED:  'delivered',
  RETURNED:   'returned',
  BLOCKED:    'blocked',
});


const TOKEN_ACTION = Object.freeze({
  BOOKING_VIEW:    'booking_view',
  ORDER_VIEW:      'order_view',
  PACKAGE_VIEW:    'package_view',
  SERVICE_RATING:  'service_rating',
  PRODUCT_RATING:  'product_rating',
  PRODUCT_VERIFY:  'product_verify',
});


const TENANT_CUSTOMER_STATUS = Object.freeze({
  ACTIVE:  'active',
  BLOCKED: 'blocked',
  DELETED: 'deleted',
});


const PACKAGE_INQUIRY_STATUS = Object.freeze({
  PENDING:   'pending',
  QUOTED:    'quoted',
  ACCEPTED:  'accepted',
  DEPOSIT:   'deposit_paid',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});


const AUDIT_ACTION = Object.freeze({
 
  LOGIN:                   'auth.login',
  LOGOUT:                  'auth.logout',
  LOGIN_FAILED:            'auth.login_failed',
  TOKEN_REFRESHED:         'auth.token_refreshed',
  MFA_ENABLED:             'auth.mfa_enabled',
  MFA_DISABLED:            'auth.mfa_disabled',
  PASSWORD_CHANGED:        'auth.password_changed',
  PASSWORD_RESET:          'auth.password_reset',


  TENANT_CREATED:          'tenant.created',
  TENANT_UPDATED:          'tenant.updated',
  TENANT_SUSPENDED:        'tenant.suspended',
  TENANT_ACTIVATED:        'tenant.activated',
  TENANT_CLOSED:           'tenant.closed',
  TENANT_PROVISIONED:      'tenant.provisioned',


  USER_CREATED:            'user.created',
  USER_UPDATED:            'user.updated',
  USER_DEACTIVATED:        'user.deactivated',
  USER_ROLE_CHANGED:       'user.role_changed',
  USER_BRANCH_ASSIGNED:    'user.branch_assigned',
  USER_BRANCH_REMOVED:     'user.branch_removed',


  BRANCH_CREATED:          'branch.created',
  BRANCH_UPDATED:          'branch.updated',
  BRANCH_DEACTIVATED:      'branch.deactivated',


  PAYMENT_ACCOUNT_CREATED: 'payment.account_created',
  PAYMENT_ACCOUNT_UPDATED: 'payment.account_updated',
  PAYMENT_CONFIRMED:       'payment.confirmed',
  PAYMENT_REFUNDED:        'payment.refunded',


  STOCK_ADJUSTED:          'inventory.stock_adjusted',
  TRANSFER_CREATED:        'inventory.transfer_created',
  TRANSFER_DISPATCHED:     'inventory.transfer_dispatched',
  TRANSFER_RECEIVED:       'inventory.transfer_received',
  DISCREPANCY_FLAGGED:     'inventory.discrepancy_flagged',


  PRICE_CHANGED:           'pricing.changed',


  PROMOTION_CREATED:       'promotion.created',
  PROMOTION_UPDATED:       'promotion.updated',


  PLATFORM_SETTING_CHANGED:'platform.setting_changed',
  API_CLIENT_CREATED:      'platform.api_client_created',
  API_CLIENT_REVOKED:      'platform.api_client_revoked',

 
  STORE_SYNC_DEAD_LETTER:  'store.sync_dead_letter',
  STORE_SYNC_RECONCILED:   'store.sync_reconciled',
});


const RATE_LIMIT_KEY = Object.freeze({
  AUTH_LOGIN:         'auth:login',
  AUTH_REGISTER:      'auth:register',
  AUTH_REFRESH:       'auth:refresh',
  AUTH_PASSWORD_RESET:'auth:password_reset',
  PUBLIC_API:         'public:api',
  ADMIN_API:          'admin:api',
});


const LIMITS = Object.freeze({
  PASSWORD_MIN_LENGTH:       12,
  PASSWORD_MAX_LENGTH:       128,
  NAME_MAX_LENGTH:           150,
  SLUG_MAX_LENGTH:           100,
  ADDRESS_MAX_LENGTH:        255,
  PHONE_MAX_LENGTH:          20,
  EMAIL_MAX_LENGTH:          150,
  NOTE_MAX_LENGTH:           2000,
  PAGINATION_MAX_PAGE_SIZE:  100,
  PAGINATION_DEFAULT_SIZE:   20,
  FILE_MAX_SIZE_BYTES:       5 * 1024 * 1024, // 5MB
  TOKEN_BYTES:               32,
  MAX_LOGIN_ATTEMPTS:        5,
  LOCKOUT_DURATION_MINUTES:  15,
  REFRESH_TOKEN_FAMILY_LIMIT:5,   
});


const HTTP = Object.freeze({
  OK:                    200,
  CREATED:               201,
  NO_CONTENT:            204,
  BAD_REQUEST:           400,
  UNAUTHORIZED:          401,
  FORBIDDEN:             403,
  NOT_FOUND:             404,
  CONFLICT:              409,
  UNPROCESSABLE_ENTITY:  422,
  TOO_MANY_REQUESTS:     429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE:   503,
});


const STORE_SYNC = Object.freeze({
  QUEUE_NAME:       'store-sync',
  MAX_RETRIES:      5,
  BACKOFF_BASE_MS:  5000,     
  DEAD_LETTER_AFTER:5,        
  PROXY_PORT:       3001,
  PROXY_HOST:       '127.0.0.1',
});

module.exports = {
  ROLES,
  MFA_REQUIRED_ROLES,
  TENANT_ROLES,
  TENANT_STATUS,
  BRANCH_TYPE,
  USER_STATUS,
  APPOINTMENT_STATUS,
  ORDER_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHOD,
  PAYMENT_PURPOSE,
  PAYMENT_REFERENCE_TYPE,
  TRANSFER_STATUS,
  PRODUCT_UNIT_STATUS,
  TOKEN_ACTION,
  TENANT_CUSTOMER_STATUS,
  PACKAGE_INQUIRY_STATUS,
  AUDIT_ACTION,
  RATE_LIMIT_KEY,
  LIMITS,
  HTTP,
  STORE_SYNC,
};
