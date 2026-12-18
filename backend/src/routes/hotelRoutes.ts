import { Router } from 'express';
import { HotelController } from '../controllers/hotelController.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

// Public customer routes
router.get('/', HotelController.getHotels);
router.get('/:id', HotelController.getHotelById);

// Authenticated customer booking route
router.post('/reserve', authenticate, HotelController.createHotelBooking);

// Partner hotel management routes
router.post('/partner', authenticate, requireRole(['partner', 'admin']), HotelController.createHotelPartner);
router.get('/partner/my', authenticate, requireRole(['partner', 'admin']), HotelController.getPartnerHotels);
router.post('/partner/room-types', authenticate, requireRole(['partner', 'admin']), HotelController.createRoomTypePartner);
router.get('/partner/room-types/:hotelId', authenticate, requireRole(['partner', 'admin']), HotelController.getPartnerRoomTypes);
router.get('/partner/reservations', authenticate, requireRole(['partner', 'admin']), HotelController.getPartnerReservations);

export default router;
