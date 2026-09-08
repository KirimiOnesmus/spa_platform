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
  MAIN:      'main',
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

const APPOINTMENT_SOURCE = Object.freeze({
  WALK_IN: 'walk_in',
  PHONE:   'phone',
  ONLINE:  'online',
});

const PACKAGE_TYPE = Object.freeze({
  WEDDING:        'wedding',
  RURACIO:        'ruracio',
  BRIDAL_SHOWER:  'bridal_shower',
  BIRTHDAY:       'birthday',
  CORPORATE:      'corporate',
  OTHER:          'other',
});


const ORDER_STATUS = Object.freeze({
  PENDING_PAYMENT:   'pending_payment',
  CONFIRMED:         'confirmed',
  PREPARING:         'preparing',
  READY_FOR_PICKUP:  'ready_for_pickup',
  OUT_FOR_DELIVERY:  'out_for_delivery',
  IN_TRANSIT:        'in_transit',
  COMPLETED:         'completed',
  CANCELLED:         'cancelled',
  REFUNDED:          'refunded',
  RETURNED:          'returned',
});


const PAYMENT_STATUS = Object.freeze({
  PENDING:        'pending',
  CONFIRMED:      'confirmed',
  REFUNDED:       'refunded',
  PARTIAL_REFUND: 'partial_refund',
  FAILED:         'failed',
});

const PAYMENT_VERIFICATION = Object.freeze({
  UNVERIFIED: 'unverified',
  VERIFIED:   'verified',
  REJECTED:   'rejected',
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
  BOOKING_HOLD:    'booking_hold',
});

const PAYMENT_EXCEPTION_STATUS = Object.freeze({
  OPEN:     'open',
  RESOLVED: 'resolved',
  REFUNDED: 'refunded',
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
  CHECKOUT:        'checkout',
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


const ID_CARD_STATUS = Object.freeze({
  ACTIVE:   'active',
  INACTIVE: 'inactive',
  LOST:     'lost',
  REPLACED: 'replaced',
});


const QR_TOKEN_PURPOSE = Object.freeze({
  STAFF_ID: 'staff_id',
});


const ATTENDANCE_DEVICE_STATUS = Object.freeze({
  ACTIVE:  'active',
  REVOKED: 'revoked',
});


const SHIFT_STATUS = Object.freeze({
  OPEN:      'open',
  CLOSED:    'closed',
  AUTO_CLOSED: 'auto_closed',
  EDITED:    'edited',
});


const SHIFT_SOURCE = Object.freeze({
  SCAN:   'scan',
  MANUAL: 'manual',
  APP:    'app',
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
  PASSWORD_RESET_REQUESTED:'auth.password_reset_requested',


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


  APPOINTMENT_CREATED:        'appointment.created',
  APPOINTMENT_UPDATED:        'appointment.updated',
  APPOINTMENT_STATUS_CHANGED: 'appointment.status_changed',

  STAFF_SERVICE_ASSIGNED:     'staff.service_assigned',
  STAFF_SERVICE_UPDATED:      'staff.service_updated',
  STAFF_SCHEDULE_SAVED:       'staff.schedule_saved',
  STAFF_TIME_OFF_CREATED:     'staff.time_off_created',
  BOOKING_HOLD_CREATED:       'booking.hold_created',
  BOOKING_HOLD_RELEASED:      'booking.hold_released',
  BOOKING_HOLD_CONVERTED:     'booking.hold_converted',
  CONVERSATION_REPLIED:       'conversation.replied',
  CONVERSATION_HANDOFF:       'conversation.handoff',
  CHANNEL_WHATSAPP_SAVED:     'channel.whatsapp_saved',
  CHANNEL_EMAIL_SAVED:        'channel.email_saved',
  AI_TURN_COMPLETED:          'ai.turn_completed',


  ID_CARD_ISSUED:            'staff_id_card.issued',
  ID_CARD_REGENERATED:       'staff_id_card.regenerated',
  ID_CARD_DEACTIVATED:       'staff_id_card.deactivated',

  ATTENDANCE_DEVICE_PROVISIONED: 'attendance_device.provisioned',
  ATTENDANCE_DEVICE_REVOKED:     'attendance_device.revoked',

  ATTENDANCE_CLOCK_IN:       'attendance.clock_in',
  ATTENDANCE_CLOCK_OUT:      'attendance.clock_out',
  ATTENDANCE_SCAN_REJECTED:  'attendance.scan_rejected',
  ATTENDANCE_SHIFT_EDITED:   'attendance.shift_edited',


  PAYMENT_ACCOUNT_CREATED: 'payment.account_created',
  PAYMENT_ACCOUNT_UPDATED: 'payment.account_updated',
  PAYMENT_CONFIRMED:       'payment.confirmed',
  PAYMENT_REFUNDED:        'payment.refunded',
  PAYMENT_STK_REQUESTED:   'payment.stk_requested',
  PAYMENT_EXCEPTION_OPENED:'payment.exception_opened',
  PAYMENT_EXCEPTION_RESOLVED: 'payment.exception_resolved',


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
  API_CLIENT_UPDATED:      'platform.api_client_updated',
  API_CLIENT_REVOKED:      'platform.api_client_revoked',
  API_CLIENT_AUTH_FAILED:  'platform.api_client_auth_failed',

 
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
  ATTENDANCE_SCAN:    'attendance:scan',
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
  ATTENDANCE_SCAN_PER_MINUTE:30,
  // A scan within this window of the last one is treated as a duplicate read of the
  // same badge rather than an intentional clock out.
  ATTENDANCE_SCAN_DEBOUNCE_SECONDS: 60,
  // Safety net for staff who never scan out; the shift is closed and flagged.
  SHIFT_MAX_DURATION_HOURS:  16,
  ID_CARD_NUMBER_LENGTH:     10,
  BOOKING_HOLD_MINUTES:      10,
  PRODUCT_RESERVATION_MINUTES: 10,
});

const BOOKING_HOLD_STATUS = Object.freeze({
  ACTIVE:     'active',
  CONVERTED:  'converted',
  EXPIRED:    'expired',
  RELEASED:   'released',
  CANCELLED:  'cancelled',
});

const PRODUCT_RESERVATION_STATUS = Object.freeze({
  ACTIVE:     'active',
  CONVERTED:  'converted',
  EXPIRED:    'expired',
  RELEASED:   'released',
  CANCELLED:  'cancelled',
});

const STAFF_ASSIGNMENT_STATUS = Object.freeze({
  ACTIVE:   'active',
  INACTIVE: 'inactive',
});

const CONVERSATION_CHANNEL = Object.freeze({
  WHATSAPP: 'whatsapp',
  WEBSITE:  'website',
});

const CONVERSATION_MODE = Object.freeze({
  AI_ACTIVE:    'AI_ACTIVE',
  HUMAN_ACTIVE: 'HUMAN_ACTIVE',
});

const CONVERSATION_STATUS = Object.freeze({
  OPEN:               'open',
  HANDOFF_REQUESTED:  'handoff_requested',
  CLOSED:             'closed',
});

const CONVERSATION_SENDER = Object.freeze({
  CUSTOMER: 'customer',
  STAFF:    'staff',
  SYSTEM:   'system',
});

const CONTACT_METHOD_TYPE = Object.freeze({
  WHATSAPP: 'whatsapp',
  PHONE:    'phone',
  EMAIL:    'email',
});

const CONTACT_METHOD_PURPOSE = Object.freeze({
  CONVERSATION: 'conversation',
  BOOKING:      'booking',
  NOTIFICATION: 'notification',
  PAYMENT:      'payment',
});

const AI_TOOL_STATUS = Object.freeze({
  OK:     'ok',
  ERROR:  'error',
  DENIED: 'denied',
});

const AI_WORKFLOW_STATE = Object.freeze({
  NEW: 'NEW',
  DISCOVERY: 'DISCOVERY',
  SERVICE_SELECTED: 'SERVICE_SELECTED',
  BRANCH_SELECTED: 'BRANCH_SELECTED',
  TIME_SELECTED: 'TIME_SELECTED',
  HOLD_CREATED: 'HOLD_CREATED',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  PAYMENT_CONFIRMED: 'PAYMENT_CONFIRMED',
  BOOKING_CONFIRMED: 'BOOKING_CONFIRMED',
  PRODUCT_SELECTED: 'PRODUCT_SELECTED',
  PRODUCT_RESERVED: 'PRODUCT_RESERVED',
  ORDER_LOOKUP: 'ORDER_LOOKUP',
  HANDOFF: 'HANDOFF',
  CLOSED: 'CLOSED',
});

const AI_FIRST_TOOLS = Object.freeze([
  'search_services',
  'get_service_details',
  'get_branch_information',
  'check_staff_availability',
  'check_service_availability',
  'create_booking_hold',
  'get_booking_hold',
  'release_booking_hold',
  'request_human_handoff',
]);

const AI_PAYMENT_TOOLS = Object.freeze([
  'calculate_deposit',
  'generate_checkout_link',
  'check_payment_status',
  'get_payment_status',
]);

const AI_COMMERCE_TOOLS = Object.freeze([
  'search_products',
  'check_product_inventory',
  'create_product_reservation',
  'get_order_status',
]);

const AI_PLATFORM_TOOLS = Object.freeze([...AI_FIRST_TOOLS, ...AI_PAYMENT_TOOLS, ...AI_COMMERCE_TOOLS]);

const AI_BLOCKED_TOOLS = Object.freeze([
  'create_booking_payment',
  'create_booking',
  'create_order',
  'place_order',
  'create_payment_request',
]);


const HTTP = Object.freeze({
  OK:                    200,
  CREATED:               201,
  ACCEPTED:              202,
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
  APPOINTMENT_SOURCE,
  PACKAGE_TYPE,
  ORDER_STATUS,
  PAYMENT_STATUS,
  PAYMENT_VERIFICATION,
  PAYMENT_METHOD,
  PAYMENT_PURPOSE,
  PAYMENT_REFERENCE_TYPE,
  PAYMENT_EXCEPTION_STATUS,
  TRANSFER_STATUS,
  PRODUCT_UNIT_STATUS,
  TOKEN_ACTION,
  TENANT_CUSTOMER_STATUS,
  PACKAGE_INQUIRY_STATUS,
  ID_CARD_STATUS,
  QR_TOKEN_PURPOSE,
  ATTENDANCE_DEVICE_STATUS,
  SHIFT_STATUS,
  SHIFT_SOURCE,
  BOOKING_HOLD_STATUS,
  PRODUCT_RESERVATION_STATUS,
  STAFF_ASSIGNMENT_STATUS,
  CONVERSATION_CHANNEL,
  CONVERSATION_MODE,
  CONVERSATION_STATUS,
  CONVERSATION_SENDER,
  CONTACT_METHOD_TYPE,
  CONTACT_METHOD_PURPOSE,
  AI_TOOL_STATUS,
  AI_WORKFLOW_STATE,
  AI_FIRST_TOOLS,
  AI_PAYMENT_TOOLS,
  AI_COMMERCE_TOOLS,
  AI_PLATFORM_TOOLS,
  AI_BLOCKED_TOOLS,
  AUDIT_ACTION,
  RATE_LIMIT_KEY,
  LIMITS,
  HTTP,
  STORE_SYNC,
};
