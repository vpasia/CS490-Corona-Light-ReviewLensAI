import { AppError } from '../utils/AppError.js';
import { isValidDocumentId } from '../utils/utils.js';

export function validateComparisonId(req, _res, next) {
    if (!isValidDocumentId(req.params.comparisonId)) {
        return next(
            new AppError(400, 'VALIDATION_ERROR', 'Invalid comparison ID.', [
                {
                    field: 'comparisonId',
                    message: 'Provide a valid comparison ID.',
                },
            ])
        );
    }
    next();
}

export function validateComparison(req, _res, next) {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const firstAnalysisId =
        typeof req.body?.firstAnalysisId === 'string'
            ? req.body.firstAnalysisId.trim()
            : '';
    const secondAnalysisId =
        typeof req.body?.secondAnalysisId === 'string'
            ? req.body.secondAnalysisId.trim()
            : '';
    const details = [];
    if (!name || name.length > 200)
        details.push({
            field: 'name',
            message: 'Enter a comparison name of 200 characters or fewer.',
        });
    if (!isValidDocumentId(firstAnalysisId))
        details.push({
            field: 'firstAnalysisId',
            message: 'Choose the first analysis.',
        });
    if (
        !isValidDocumentId(secondAnalysisId) ||
        secondAnalysisId === firstAnalysisId
    )
        details.push({
            field: 'secondAnalysisId',
            message: 'Choose a different second analysis.',
        });
    if (details.length)
        return next(
            new AppError(
                400,
                'VALIDATION_ERROR',
                'Check the comparison details.',
                details
            )
        );
    req.body = { name, firstAnalysisId, secondAnalysisId };
    next();
}
