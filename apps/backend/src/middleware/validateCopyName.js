import { AppError } from '../utils/AppError.js';

export function validateCopyName(req, _res, next) {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 200)
        return next(
            new AppError(400, 'VALIDATION_ERROR', 'Check the analysis name.', [
                {
                    field: 'name',
                    message: 'Enter a name of 200 characters or fewer.',
                },
            ])
        );
    req.body.name = name;
    next();
}
