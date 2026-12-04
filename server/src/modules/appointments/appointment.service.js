'use strict';

const db              = require('../../config/database');
const { ROLES, AUDIT_ACTION, BOOKING_HOLD_STATUS, APPOINTMENT_SOURCE }  = require('../../config/constants');
const appointmentRepo = require('../../repositories/appointment.repository');
const customerRepo    = require('../../repositories/customer.repository');
const serviceRepo     = require('../../repositories/service.repository');
const holdRepo        = require('../../repositories/bookingHold.repository');
const notifyEvents    = require('../../utils/notifyEvents');
const { resolvePrice } = require('../../utils/pricingEngine');
const { hasBranchAccess, resolveScopedBranchIds } = require('../../utils/branchAccess');
const { evaluateSlot, listStaffForSlot, normalizeTime } = require('../../utils/availabilityEngine');

async function listAppointments(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxQuery } = ctx;
  const { branchId, staffId, status, date, from, to, search, sort, page, limit } = ctxQuery;
  const resolvedStaffId = ctxRole === ROLES.STAFF ? ctxUserId : staffId;
  const branchIds = resolveScopedBranchIds(branchId, ctxUserBranches);

  const { rows, total, summary } = await appointmentRepo.findByTenant(ctxTenantId, {
    branchIds, staffId: resolvedStaffId, status, date, from, to, search, sort, page, limit,
  });
  return { success: true, data: rows, meta: { total, page, limit, summary } };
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
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxBody } = ctx;

  const { branchId, serviceId, staffId, scheduledDate, scheduledTime,
          customerPhone, customerName, customerEmail, notes, bookingSource, holdId } = ctxBody;

  if (!hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_1' };

  const result = await db.withTransaction(async (conn) => {
    let slotBranchId = branchId;
    let slotServiceId = serviceId;
    let slotStaffId = staffId ?? null;
    let slotDate = scheduledDate;
    let slotTime = scheduledTime;
    let hold = null;

    if (holdId) {
      await holdRepo.expireDue(conn);
      hold = await holdRepo.findLiveById(holdId, ctxTenantId, conn);
      if (!hold) {
        const existing = await holdRepo.findById(holdId, ctxTenantId, conn);
        return { success: false, reason: existing ? 'HOLD_EXPIRED' : 'HOLD_NOT_FOUND' };
      }
      if (!hasBranchAccess(hold.branch_id, ctxUserBranches)) {
        return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_1' };
      }
      slotBranchId = hold.branch_id;
      slotServiceId = hold.service_id;
      slotStaffId = hold.staff_id;
      slotDate = hold.scheduled_date;
      slotTime = hold.scheduled_time;
    }

    const branchServices = await serviceRepo.findByBranch(slotBranchId, ctxTenantId);
    const branchService  = branchServices.find((s) => s.service_id === slotServiceId);
    if (!branchService) return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_BADREQUEST_2' };

    const slot = await evaluateSlot({
      tenantId: ctxTenantId,
      branchId: slotBranchId,
      serviceId: slotServiceId,
      staffId: slotStaffId,
      date: slotDate instanceof Date ? slotDate.toISOString().slice(0, 10) : String(slotDate).slice(0, 10),
      time: normalizeTime(slotTime),
      durationMinutes: hold?.duration_minutes || branchService.effective_duration,
      bookingSource: bookingSource || (holdId ? APPOINTMENT_SOURCE.ONLINE : APPOINTMENT_SOURCE.WALK_IN),
      excludeHoldId: holdId || null,
      lock: true,
      conn,
    });
    if (!slot.ok) return { success: false, reason: slot.reason };

    const priceResult   = await resolvePrice({
      tenantId: ctxTenantId, serviceId: slotServiceId, branchId: slotBranchId,
      date: slotDate, time: slotTime,
    });
    const price         = priceResult.effectivePrice;
    const depositAmount = branchService.deposit_required ? (branchService.deposit_amount ?? 0) : 0;

    const identity = await customerRepo.findOrCreateGlobalIdentity({
      name: customerName, phone: customerPhone, email: customerEmail,
    });
    const tc = await customerRepo.findOrCreateTenantCustomer({ tenantId: ctxTenantId, customerId: identity.customer_id });
    if (tc.status === 'blocked') return { success: false, reason: 'APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_4' };

    const appointmentId = await appointmentRepo.create({
      tenantId: ctxTenantId,
      branchId: slotBranchId,
      tenantCustomerId: tc.tenant_customer_id,
      serviceId: slotServiceId,
      staffId: slotStaffId,
      scheduledDate: slotDate,
      scheduledTime: normalizeTime(slotTime),
      durationMinutes: slot.durationMinutes,
      price,
      depositAmount,
      notes,
      bookingSource: bookingSource ?? 'online',
      createdBy: ctxUserId,
      bookingHoldId: holdId || null,
    }, conn);

    if (holdId) {
      await holdRepo.setStatus(holdId, ctxTenantId, {
        status: BOOKING_HOLD_STATUS.CONVERTED,
        appointmentId,
      }, conn);
    }

    return {
      success: true,
      appointmentId,
      tenantCustomerId: tc.tenant_customer_id,
      audit: {
        action: holdId ? AUDIT_ACTION.BOOKING_HOLD_CONVERTED : AUDIT_ACTION.APPOINTMENT_CREATED,
        targetType: 'appointment',
        targetId: appointmentId,
        changes: { serviceId: slotServiceId, scheduledDate: slotDate, scheduledTime: slotTime, branchId: slotBranchId, holdId: holdId || null },
      },
    };
  });

  if (!result.success) return result;

  appointmentRepo.findById(result.appointmentId).then((created) => {
    if (created) {
      notifyEvents.onAppointmentBooked({
        appointmentId: result.appointmentId,
        tenantCustomerId: result.tenantCustomerId,
        serviceName:   created.service_name,
        branchName:    created.branch_name,
        staffName:     created.staff_name,
        scheduledDate: created.scheduled_date,
        scheduledTime: created.scheduled_time,
        price:         created.price,
      }, ctxTenantId).catch(() => {});
    }
  }).catch(() => {});

  return { success: true, data: { appointmentId: result.appointmentId }, audit: result.audit };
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

  const nextStaffId = fields.staff_id !== undefined ? fields.staff_id : appt.staff_id;
  const nextDate = fields.scheduled_date || appt.scheduled_date;
  const nextTime = fields.scheduled_time || appt.scheduled_time;
  if (fields.staff_id !== undefined || fields.scheduled_date || fields.scheduled_time) {
    const slot = await evaluateSlot({
      tenantId: ctxTenantId,
      branchId: appt.branch_id,
      serviceId: appt.service_id,
      staffId: nextStaffId,
      date: nextDate instanceof Date ? nextDate.toISOString().slice(0, 10) : String(nextDate).slice(0, 10),
      time: normalizeTime(nextTime),
      durationMinutes: appt.duration_minutes,
      bookingSource: APPOINTMENT_SOURCE.WALK_IN,
      excludeAppointmentId: appointmentId,
      lock: false,
    });
    if (!slot.ok) return { success: false, reason: slot.reason };
  }

  await appointmentRepo.update(appointmentId, ctxTenantId, fields);

  const audit = { action: AUDIT_ACTION.APPOINTMENT_UPDATED, targetType: 'appointment', targetId: appointmentId, changes: fields };
  return { success: true, data: { appointmentId, updated: true }, audit };
}

async function updateAppointmentStatus(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { appointmentId } = ctxParams;
  const { status, reason, notes } = ctxBody;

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

  if (status === 'completed' && notes) {
    await appointmentRepo.update(appointmentId, ctxTenantId, { internal_notes: notes });
  }

 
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

async function listStaffAvailability(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxQuery } = ctx;
  const { branchId, date, time, durationMinutes, serviceId, bookingSource, excludeAppointmentId } = ctxQuery;
  if (!hasBranchAccess(branchId, ctxUserBranches)) {
    return { success: false, reason: 'APPOINTMENTS_STAFFAVAILABILITY_FORBIDDEN_1' };
  }

  const now = new Date();
  const scheduledDate = date || now.toISOString().slice(0, 10);
  const scheduledTime = time || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00`;

  if (serviceId) {
    const staff = await listStaffForSlot({
      tenantId: ctxTenantId,
      branchId,
      serviceId,
      date: scheduledDate,
      time: scheduledTime,
      durationMinutes: durationMinutes || undefined,
      bookingSource: bookingSource || APPOINTMENT_SOURCE.WALK_IN,
      excludeAppointmentId: excludeAppointmentId || null,
    });
    return {
      success: true,
      data: { branchId, date: scheduledDate, time: scheduledTime, serviceId, staff },
    };
  }

  const rows = await appointmentRepo.listStaffAvailability({
    tenantId: ctxTenantId,
    branchId,
    date: scheduledDate,
    time: scheduledTime,
    durationMinutes: durationMinutes || 60,
  });

  const byStaff = new Map();
  for (const row of rows) {
    const existing = byStaff.get(row.user_id) || {
      userId: row.user_id,
      name: row.name,
      jobTitle: row.job_title,
      photoUrl: row.photo_url,
      role: row.role,
      isFree: true,
      current: null,
    };
    if (row.busy_appointment_id) {
      existing.isFree = false;
      existing.current = {
        appointmentId: row.busy_appointment_id,
        from: row.busy_from,
        serviceName: row.busy_service_name,
        customerName: row.busy_customer_name,
      };
    }
    byStaff.set(row.user_id, existing);
  }

  return {
    success: true,
    data: {
      branchId,
      date: scheduledDate,
      time: scheduledTime,
      staff: [...byStaff.values()],
    },
  };
}

module.exports = {
  listAppointments,
  getAppointment,
  createAppointment,
  updateAppointment,
  updateAppointmentStatus,
  listStaffAvailability,
};
