import { Router } from 'express';
import { createComparisonController } from '../controllers/comparisonController.js';
import { validateComparison } from '../middleware/validateComparison.js';

const router = Router();
router.post('/', validateComparison, createComparisonController);

export default router;
