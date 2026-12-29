import {
  createSupportTicket,
  getSupportTicketsByUser,
  getAllSupportTickets,
  updateSupportTicketStatus,
} from '../models/ticketModel.js';
import { getBookingAccessById, getAdminUserIds } from '../models/bookingModel.js';
import { dispatchNotification } from '../services/notificationService.js';

const ALLOWED_CATEGORIES = ['damage_claim', 'payment_issue', 'driver_issue', 'general'];
const ALLOWED_STATUSES = ['open', 'in_review', 'resolved', 'closed'];

export const createTicketHandler = async (req, res) => {
  const { bookingId, category = 'general', subject, description } = req.body || {};

  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
  const cleanDescription = typeof description === 'string' ? description.trim() : '';
  const cleanCategory = ALLOWED_CATEGORIES.includes(category) ? category : 'general';

  if (cleanSubject.length < 4 || cleanDescription.length < 10) {
    return res.status(400).json({
      message: 'Please provide a brief subject (4+ chars) and issue description (10+ chars).',
    });
  }

  try {
    let validBookingId = null;
    if (bookingId !== undefined && bookingId !== null && bookingId !== '') {
      const parsedId = Number(bookingId);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        return res.status(400).json({ message: 'Invalid bookingId.' });
      }
      const access = await getBookingAccessById(parsedId);
      if (
        !access ||
        (req.user.role !== 'admin' &&
          Number(access.customer_id) !== Number(req.user.id) &&
          Number(access.driver_id) !== Number(req.user.id))
      ) {
        return res.status(403).json({
          message: 'You can only raise a ticket for your own bookings.',
        });
      }
      validBookingId = parsedId;
    }

    const ticket = await createSupportTicket({
      bookingId: validBookingId,
      userId: req.user.id,
      userRole: req.user.role,
      category: cleanCategory,
      subject: cleanSubject,
      description: cleanDescription,
    });

    const io = req.app.get('io');
    const adminIds = await getAdminUserIds().catch(() => []);
    for (const adminId of adminIds) {
      void dispatchNotification({
        io,
        userId: adminId,
        bookingId: validBookingId,
        eventType: 'support_ticket_created',
        title: `New ${cleanCategory.replace('_', ' ')} ticket #${ticket.id}`,
        body: cleanSubject,
        targetUrl: '/dashboard/admin',
      });
    }

    return res.status(201).json({
      message: `Support ticket #${ticket.id} submitted. Our team will review it shortly.`,
      ticket,
    });
  } catch (error) {
    console.error('Create Ticket Error:', error);
    return res.status(500).json({ message: 'Server error creating support ticket.' });
  }
};

export const getMyTicketsHandler = async (req, res) => {
  try {
    const tickets = await getSupportTicketsByUser(req.user.id);
    return res.status(200).json({ tickets });
  } catch (error) {
    console.error('Get My Tickets Error:', error);
    return res.status(500).json({ message: 'Server error fetching tickets.' });
  }
};

export const getAllTicketsAdminHandler = async (req, res) => {
  try {
    const tickets = await getAllSupportTickets();
    return res.status(200).json({ tickets });
  } catch (error) {
    console.error('Get Admin Tickets Error:', error);
    return res.status(500).json({ message: 'Server error fetching support tickets.' });
  }
};

export const updateTicketAdminHandler = async (req, res) => {
  const ticketId = Number(req.params.id);
  const { status, resolutionNote } = req.body || {};

  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return res.status(400).json({ message: 'Valid ticket ID is required.' });
  }
  if (!ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid ticket status.' });
  }

  const cleanNote =
    typeof resolutionNote === 'string' && resolutionNote.trim()
      ? resolutionNote.trim().slice(0, 1000)
      : null;

  try {
    const updated = await updateSupportTicketStatus(ticketId, {
      status,
      resolutionNote: cleanNote,
    });
    if (!updated) {
      return res.status(404).json({ message: 'Support ticket not found.' });
    }

    const io = req.app.get('io');
    void dispatchNotification({
      io,
      userId: updated.user_id,
      bookingId: updated.booking_id,
      eventType: 'support_ticket_updated',
      title: `Ticket #${updated.id} marked ${status.replace('_', ' ')}`,
      body: cleanNote || updated.subject,
      targetUrl: updated.user_role === 'driver' ? '/dashboard/driver' : '/dashboard/user',
    });

    return res.status(200).json({
      message: `Ticket #${updated.id} updated to ${status.replace('_', ' ')}.`,
      ticket: updated,
    });
  } catch (error) {
    console.error('Update Ticket Error:', error);
    return res.status(500).json({ message: 'Server error updating ticket.' });
  }
};
