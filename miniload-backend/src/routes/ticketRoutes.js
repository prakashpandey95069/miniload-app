import express from 'express';
import {
  createTicketHandler,
  getMyTicketsHandler,
  getAllTicketsAdminHandler,
  updateTicketAdminHandler,
} from '../controllers/ticketController.js';
import { authenticateUser, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/', authenticateUser, createTicketHandler);
router.get('/my', authenticateUser, getMyTicketsHandler);
router.get('/', authenticateUser, authorizeRoles('admin'), getAllTicketsAdminHandler);
router.patch('/:id', authenticateUser, authorizeRoles('admin'), updateTicketAdminHandler);

export default router;
