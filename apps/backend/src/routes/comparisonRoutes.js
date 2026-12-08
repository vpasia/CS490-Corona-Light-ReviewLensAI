import { Router } from 'express';
import {
    createComparisonController,
    deleteComparisonController,
    getComparisonController,
    listComparisonsController,
} from '../controllers/comparisonController.js';
import { validateComparison } from '../middleware/validateComparison.js';
import { validateComparisonId } from '../middleware/validateComparisonId.js';

const router = Router();
router.get('/', listComparisonsController);
router.post('/', validateComparison, createComparisonController);
router.get('/:comparisonId', validateComparisonId, getComparisonController);
router.delete('/:comparisonId', validateComparisonId, deleteComparisonController);

export default router;
