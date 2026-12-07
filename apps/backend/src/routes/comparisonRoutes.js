import { Router } from 'express';
import {
    createComparisonController,
    getComparisonController,
    listComparisonsController,
} from '../controllers/comparisonController.js';
import { validateComparison } from '../middleware/validateComparison.js';
import { validateComparisonId } from '../middleware/validateComparisonId.js';

const router = Router();
router.get('/', listComparisonsController);
router.post('/', validateComparison, createComparisonController);
router.get('/:comparisonId', validateComparisonId, getComparisonController);

export default router;
