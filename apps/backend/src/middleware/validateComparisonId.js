import { AppError } from '../utils/AppError.js';
import { isValidDocumentId } from '../utils/utils.js';

export function validateComparisonId(req, _res, next) {
    const comparisonId = req.params.comparisonId;
    if (!isValidDocumentId(comparisonId)) {
        return next(
            new AppError(400, 'VALIDATION_ERROR', 'Invalid comparison ID.', [
                {
                    field: 'comparisonId',
                    message: 'Comparison ID is not valid.',
                },
            ])
        );
    }
    next();
}
