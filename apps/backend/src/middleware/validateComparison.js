import { AppError } from '../utils/AppError.js';

function validId(value) {
    return (
        typeof value === 'string' &&
        !!value.trim() &&
        Buffer.byteLength(value, 'utf8') <= 1500 &&
        !value.includes('/') &&
        value !== '.' &&
        value !== '..' &&
        !/^__.*__$/.test(value)
    );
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
    if (!validId(firstAnalysisId))
        details.push({
            field: 'firstAnalysisId',
            message: 'Choose the first analysis.',
        });
    if (!validId(secondAnalysisId) || secondAnalysisId === firstAnalysisId)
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
