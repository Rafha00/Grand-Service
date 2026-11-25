// Inventory Service: /api/admin/inventory + /internal/inventory
import express from 'express';
import { verifyToken } from '../../Middlewares/authMiddleware.js';
import { staffOnly, managerOnly, audit } from '../../Middlewares/adminAccess.js';
import { internalOnly } from '../../Services/internal.js';
import { createInventory, updateInventory } from '../../Controllers/inventoryController.js';
import { deleteInventory, internalStats, internalCount, internalAvailable } from '../../Controllers/admin/inventoryAdmin.js';
import { createSale, getSales, internalSalesStats } from '../../Controllers/admin/salesAdmin.js';

const router = express.Router();
router.use('/inventory', verifyToken, staffOnly);
router.post('/inventory', audit('inventory', 'CREATE'), createInventory);
router.put('/inventory/:id', audit('inventory', 'UPDATE'), updateInventory);
router.delete('/inventory/:id', managerOnly, audit('inventory', 'DELETE'), deleteInventory);

// ชำระเงินหน้าร้าน: พนักงานทุกระดับ
router.use('/sales', verifyToken, staffOnly);
router.get('/sales', getSales);
router.post('/sales', audit('sales', 'CREATE'), createSale);

export const internal = express.Router();
internal.use(internalOnly);
internal.get('/stats', internalStats);
internal.get('/count', internalCount);
internal.get('/available', internalAvailable);
internal.get('/sales-stats', internalSalesStats);

export default router;
