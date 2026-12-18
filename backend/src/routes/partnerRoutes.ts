import { Router } from 'express';
import { PartnerController } from '../controllers/partnerController.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

// Partner onboarding & profile
router.post('/apply', authenticate, PartnerController.applyPartner);
router.get('/me', authenticate, requireRole(['partner', 'admin']), PartnerController.getPartnerProfile);

// Partner dashboard & statistics
router.get('/stats', authenticate, requireRole(['partner', 'admin']), PartnerController.getDashboard);
router.get('/dashboard', authenticate, requireRole(['partner', 'admin']), PartnerController.getDashboard);

// Partner listing management
router.get('/listings', authenticate, requireRole(['partner', 'admin']), PartnerController.getListings);
router.post('/listings', authenticate, requireRole(['partner', 'admin']), PartnerController.createListing);
router.put('/listings/:category/:id', authenticate, requireRole(['partner', 'admin']), PartnerController.updateListing);
router.delete('/listings/:category/:id', authenticate, requireRole(['partner', 'admin']), PartnerController.deleteListing);
router.patch('/listings/:category/:id/status', authenticate, requireRole(['partner', 'admin']), PartnerController.updateListingStatus);

// Partner bookings & revenue
router.get('/bookings', authenticate, requireRole(['partner', 'admin']), PartnerController.getPartnerBookings);
router.get('/revenue', authenticate, requireRole(['partner', 'admin']), PartnerController.getPartnerRevenue);

// Admin partner management
router.get('/admin/all', authenticate, requireRole(['admin']), PartnerController.getAllPartners);
router.patch('/admin/:partnerId/status', authenticate, requireRole(['admin']), PartnerController.updatePartnerStatus);
router.get('/admin/audit-logs', authenticate, requireRole(['admin']), PartnerController.getAuditLogs);

export default router;
