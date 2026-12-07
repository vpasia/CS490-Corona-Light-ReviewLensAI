import { AppError } from '../utils/AppError.js';

export function validateQaHistoryCursor(req, _res, next) {
    const keys = Object.keys(req.query);
    const cursor = req.query.cursor;
    if (keys.some((key) => key !== 'cursor') ||
        (cursor !== undefined && (typeof cursor !== 'string' || !cursor || cursor.length > 256 || cursor.includes('/')))) {
        return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid history cursor.', [
            { field: 'cursor', message: 'Use a valid history cursor.' },
        ]));
    }
    next();
}
