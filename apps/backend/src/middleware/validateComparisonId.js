import { AppError } from '../utils/AppError.js';

export function validateComparisonId(req, _res, next) {
    const comparisonId = req.params.comparisonId;
    if (
        !comparisonId.trim() ||
        comparisonId.includes('/') ||
        comparisonId === '.' ||
        comparisonId === '..' ||
        /^__.*__$/.test(comparisonId)
    ) {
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
