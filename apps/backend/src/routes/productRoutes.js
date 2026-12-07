import { Router } from 'express';
import {
    addProduct,
    getProduct,
    getProducts,
    getProductReviews,
    importProductReviews,
    getProductIngestionRun,
    getProductIngestionRuns,
    removeProduct,
    renameProductName,
    analyzeProduct,
    copyProductAnalysis,
    getProductQaHistory,
} from '../controllers/productController.js';
import { validateProductId } from '../middleware/validateProductId.js';
import { clearProductQaHistory } from '../controllers/productQaHistoryClearController.js';
import { validateProductRename } from '../middleware/validateProductRename.js';
import { validateProductInput } from '../middleware/validateProductInput.js';
import { validateIngestionRunId } from '../middleware/validateIngestionRunId.js';
import { validateQuestion } from '../middleware/validateQuestion.js';
import { validateCopyName } from '../middleware/validateCopyName.js';
import { validateQaHistoryCursor } from '../middleware/validateQaHistoryCursor.js';

const router = Router();
router.get('/', getProducts);
router.post('/', validateProductInput, addProduct);
router.post(
    '/:productId/copies',
    validateProductId,
    validateCopyName,
    copyProductAnalysis
);
router.get('/:productId', validateProductId, getProduct);
router.delete('/:productId', validateProductId, removeProduct);
router.delete(
    '/:productId/qa-history',
    validateProductId,
    clearProductQaHistory
);
router.patch(
    '/:productId',
    validateProductId,
    validateProductRename,
    renameProductName
);
router.get('/:productId/reviews', validateProductId, getProductReviews);
router.get('/:productId/qa-history', validateProductId, validateQaHistoryCursor, getProductQaHistory);
router.post(
    '/:productId/analyze',
    validateProductId,
    validateQuestion,
    analyzeProduct
);
router.post(
    '/:productId/import-reviews',
    validateProductId,
    importProductReviews
);
router.get(
    '/:productId/ingestion-runs',
    validateProductId,
    getProductIngestionRuns
);
router.get(
    '/:productId/ingestion-runs/:ingestionRunId',
    validateProductId,
    validateIngestionRunId,
    getProductIngestionRun
);

export default router;
