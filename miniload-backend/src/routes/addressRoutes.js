import express from 'express';
import { authenticateUser } from '../middlewares/authMiddleware.js';
import {
  listMySavedAddresses,
  addSavedAddress,
  editSavedAddress,
  removeSavedAddress,
} from '../controllers/addressController.js';

const router = express.Router();

router.use(authenticateUser);

router.get('/', listMySavedAddresses);
router.post('/', addSavedAddress);
router.put('/:id', editSavedAddress);
router.delete('/:id', removeSavedAddress);

export default router;
