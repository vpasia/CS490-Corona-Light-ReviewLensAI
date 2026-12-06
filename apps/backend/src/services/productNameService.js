import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '../config/firebaseAdmin.js';
import { AppError } from '../utils/AppError.js';
import { requireOwner } from './ownership.js';

const MAX_NAME_LENGTH = 200;

// Changes only the display name. The source URL, ASIN, owner and review dataset are never
// touched, so a rename cannot affect the saved reviews (S3-BR-002).
export async function renameProduct(uid, productId, productName, db = getDb()) {
    if (typeof uid !== 'string' || !uid.trim()) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
    }
    if (
        typeof productId !== 'string' ||
        !productId.trim() ||
        productId.includes('/')
    ) {
        throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Invalid product identifier.'
        );
    }
    const name = typeof productName === 'string' ? productName.trim() : '';
    if (!name || name.length > MAX_NAME_LENGTH) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Check the product name.', [
            {
                field: 'productName',
                message: name
                    ? 'Use 200 characters or fewer.'
                    : 'Enter a name for this product.',
            },
        ]);
    }

    const productRef = db.collection('products').doc(productId);
    await db.runTransaction(async (tx) => {
        // Missing, foreign and being-deleted products all become the same 404.
        requireOwner(await tx.get(productRef), uid);
        tx.update(productRef, {
            productName: name,
            updatedAt: FieldValue.serverTimestamp(),
        });
    });
    return { productId, productName: name };
}
