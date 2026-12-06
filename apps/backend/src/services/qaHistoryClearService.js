import { getDb } from '../config/firebaseAdmin.js';
import { AppError } from '../utils/AppError.js';
import { getOwnedProduct } from './ownership.js';

const BATCH_SIZE = 400;

// Removes the saved questions and answers of one product (S3-BR-012). Only the
// products/{productId}/qaExchanges documents are deleted; the product, its source URL, the
// shared reviews and the import history are never touched.
export async function clearQaHistory(uid, productId, db = getDb()) {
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

    // Ownership first: a missing, foreign or being-deleted product is the same 404 and nothing
    // below runs.
    await getOwnedProduct(uid, productId, db);

    const exchanges = db.collection(`products/${productId}/qaExchanges`);
    let deletedCount = 0;
    // Bounded batches, repeated until the history is empty, so a long history is fully
    // cleared and a retry after a partial failure finishes the job.
    for (;;) {
        const page = await exchanges.limit(BATCH_SIZE).get();
        if (!page.docs.length) break;
        const batch = db.batch();
        for (const doc of page.docs) batch.delete(doc.ref);
        await batch.commit();
        deletedCount += page.docs.length;
    }
    return { productId, deletedCount };
}
