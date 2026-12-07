import { Router } from 'express';
import {
    createComparisonController,
    getComparisonController,
    deleteComparisonController,
} from '../controllers/comparisonController.js';
import {
    validateComparison,
    validateComparisonId,
} from '../middleware/validateComparison.js';

const router = Router();
router.post('/', validateComparison, createComparisonController);
router.get('/:comparisonId', validateComparisonId, getComparisonController);
router.delete(
    '/:comparisonId',
    validateComparisonId,
    deleteComparisonController
);

export default router;
