'use strict';

const { ROLES, AUDIT_ACTION }  = require('../../config/constants');
const appointmentRepo = require('../../repositories/appointment.repository');
const customerRepo    = require('../../repositories/customer.repository');
const serviceRepo     = require('../../repositories/service.repository');
const notifyEvents    = require('../../utils/notifyEvents');
const { resolvePrice } = require('../../utils/pricingEngine');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listAppointments(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { branchId, staffId, status, date, page, limit } = ctxQuery;


  const resolvedStaffId = ctxRole === ROLES.STAFF ? ctxUserId : staffId;

 
  const resolvedBranchId = branchId && hasBranchAccess(branchId, ctxUserBranches) ? branchId : undefined;

  const { rows, total } = await appointmentRepo.findByTenant(ctxTenantId, {
    branchId: resolvedBranchId, staffId: resolvedStaffId, status, date, page, limit,
  });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function getAppointment(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const appt = await appointmentRepo.findById(ctxParams.appointmentId);
  if (!appt || appt.tenant_id !== ctxTenantId) return { success: false, reason: 'APPOINTMENTS_GETAPPOINTMENT_NOTFOUND_1' };


  if (ctxRole === ROLES.STAFF && appt.staff_id !== ctxUserId) {
    return { success: false, reason: 'APPOINTMENTS_GETAPPOINTMENT_FORBIDDEN_2' };
  }

  if (!hasBranchAccess(appt.branch_id, ctxUserBranches)) return { success: false, reason: 'APPOINTMENTS_GETAPPOINTMENT_FORBIDDEN_3' };
  return { success: true, data: appt };
}

async function createAppointment(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { branchId, serviceId, staffId, scheduledDate, scheduledTime,
          customerPhone, customerName, customerEmail, notes } = ctxBody;

  if (!hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_1' };


  const branchServices = await serviceRepo.findByBranch(branchId, ctxTenantId);
  const branchService  = branchServices.find(s => s.service_id === serviceId);
  if (!branchService) return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_BADREQUEST_2' };

  const durationMinutes = branchService.effective_duration;

  const priceResult   = await resolvePrice({
    ctxTenantId, serviceId, branchId,
    date: scheduledDate, time: scheduledTime,
  });
  const price         = priceResult.effectivePrice;
  const depositAmount = branchService.deposit_required ? (branchService.deposit_amount ?? 0) : 0;
  if (staffId) {
    const available = await appointmentRepo.checkStaffAvailability({
      staffId, branchId, date: scheduledDate, time: scheduledTime, durationMinutes,
    });
    if (!available) return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_CONFLICT_3' };
  }


  const identity = await customerRepo.findOrCreateGlobalIdentity({
    name: customerName, phone: customerPhone, email: customerEmail,
  });
  const tc = await customerRepo.findOrCreateTenantCustomer({ ctxTenantId, customerId: identity.customer_id });

  if (tc.status === 'blocked') return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_4' };

  const appointmentId = await appointmentRepo.create({
    ctxTenantId, branchId, tenantCustomerId: tc.tenant_customer_id, serviceId,
    staffId: staffId ?? null, scheduledDate, scheduledTime, durationMinutes,
    price, depositAmount, notes, createdBy: ctxUserId,
  });

  const audit = { action: AUDIT_ACTION.APPOINTMENT_CREATED, targetType: 'appointment', targetId: appointmentId, changes: { serviceId, scheduledDate, scheduledTime, branchId } };


  appointmentRepo.findById(appointmentId).then((created) => {
    if (created) {
      notifyEvents.onAppointmentBooked({
        appointmentId,
        tenantCustomerId: tc.tenant_customer_id,
        serviceName:   created.service_name,
        branchName:    created.branch_name,
        staffName:     created.staff_name,
        scheduledDate: created.scheduled_date,
        scheduledTime: created.scheduled_time,
        price:         created.price,
      }, ctxTenantId).catch(() => {});
    }
  }).catch(() => {});

  return { success: true, data: { appointmentId }, audit };
}

async function updateAppointment(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { appointmentId } = ctxParams;
  const appt = await appointmentRepo.findById(appointmentId);
  if (!appt || appt.tenant_id !== ctxTenantId) return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENT_NOTFOUND_1' };
  if (['completed','cancelled'].includes(appt.status)) return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENT_BADREQUEST_2', params: { appt: appt } };
  if (!hasBranchAccess(appt.branch_id, ctxUserBranches)) return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENT_FORBIDDEN_3' };

  const fieldMap = { staffId: 'staff_id', scheduledDate: 'scheduled_date',
                     scheduledTime: 'scheduled_time', notes: 'notes', internalNotes: 'internal_notes' };
  const fields = {};
  for (const [key, col] of Object.entries(fieldMap)) {
    if (ctxBody[key] !== undefined) fields[col] = ctxBody[key];
  }

  await appointmentRepo.update(appointmentId, ctxTenantId, fields);

  const audit = { action: AUDIT_ACTION.APPOINTMENT_UPDATED, targetType: 'appointment', targetId: appointmentId, changes: fields };
  return { success: true, data: { appointmentId, updated: true }, audit };
}

async function updateAppointmentStatus(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { appointmentId } = ctxParams;
  const { status, reason } = ctxBody;

  const appt = await appointmentRepo.findById(appointmentId);
  if (!appt || appt.tenant_id !== ctxTenantId) return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_NOTFOUND_1' };
  if (!hasBranchAccess(appt.branch_id, ctxUserBranches)) return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_FORBIDDEN_2' };

  if (ctxRole === ROLES.STAFF) {
    if (appt.staff_id !== ctxUserId) return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_FORBIDDEN_3' };
    if (!['in_progress', 'completed'].includes(status)) return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_FORBIDDEN_4' };
  }


  const transitions = {
    scheduled:   ['confirmed','cancelled','no_show'],
    confirmed:   ['in_progress','cancelled','no_show'],
    in_progress: ['completed','cancelled'],
    completed:   [],
    cancelled:   [],
    no_show:     [],
  };

  if (!transitions[appt.status]?.includes(status)) {
    return { success: false, reason: 'APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_BADREQUEST_5', params: { appt: appt, status: status } };
  }

  await appointmentRepo.updateStatus(appointmentId, ctxTenantId, {
    newStatus: status, changedBy: ctxUserId, reason,
  });

 
  if (status === 'completed') {
    await customerRepo.updateLastVisit(appt.tenant_customer_id);
  }

  appointmentRepo.findById(appointmentId).then((updated) => {
    if (!updated) return;
    const ctx = {
      appointmentId,
      tenantCustomerId: updated.tenant_customer_id,
      serviceName:   updated.service_name,
      branchName:    updated.branch_name,
      scheduledDate: updated.scheduled_date,
      scheduledTime: updated.scheduled_time,
    };
    if (status === 'confirmed')  notifyEvents.onAppointmentConfirmed(ctx, ctxTenantId).catch(() => {});
    if (status === 'cancelled')  notifyEvents.onAppointmentCancelled(ctx, ctxTenantId).catch(() => {});
    if (status === 'completed')  notifyEvents.onAppointmentCompleted(ctx, ctxTenantId).catch(() => {});
  }).catch(() => {});

  const audit = {
    action:     AUDIT_ACTION.APPOINTMENT_STATUS_CHANGED,
    targetType: 'appointment',
    targetId:   appointmentId,
    changes:    { from: appt.status, to: status, reason },
  };

  return { success: true, data: { appointmentId, status }, audit };
}

module.exports = {
  listAppointments,
  getAppointment,
  createAppointment,
  updateAppointment,
  updateAppointmentStatus,
};
