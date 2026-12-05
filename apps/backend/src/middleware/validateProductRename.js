import { AppError } from '../utils/AppError.js';

// Same rules as product creation: a name is required and at most 200 characters.
export function validateProductRename(req, _res, next) {
    const value = req.body?.productName;
    const name = typeof value === 'string' ? value.trim() : '';
    let message;
    if (!name) message = 'Enter a name for this product.';
    else if (name.length > 200) message = 'Use 200 characters or fewer.';

    if (message) {
        return next(
            new AppError(400, 'VALIDATION_ERROR', 'Check the product name.', [
                { field: 'productName', message },
            ])
        );
    }
    req.body.productName = name;
    next();
}
