import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '../config/firebaseAdmin.js';
import { AppError } from '../utils/AppError.js';
import { readReviewDatasetInTransaction } from './reviewService.js';
import { requireOwner } from './ownership.js';

export async function createComparison(uid, input, db = getDb()) {
    if (typeof uid !== 'string' || !uid.trim())
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const firstAnalysisId = input?.firstAnalysisId;
    const secondAnalysisId = input?.secondAnalysisId;
    if (
        !name ||
        name.length > 200 ||
        typeof firstAnalysisId !== 'string' ||
        !firstAnalysisId.trim() ||
        firstAnalysisId.includes('/') ||
        typeof secondAnalysisId !== 'string' ||
        !secondAnalysisId.trim() ||
        secondAnalysisId.includes('/') ||
        firstAnalysisId === secondAnalysisId
    )
        throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Check the comparison details.'
        );

    const comparisonRef = db.collection('comparisons').doc();
    await db.runTransaction(async (tx) => {
        const productIds = [firstAnalysisId, secondAnalysisId];
        const products = [];
        const deadlines = [];
        for (const productId of productIds) {
            products.push(
                requireOwner(
                    await tx.get(db.collection('products').doc(productId)),
                    uid
                )
            );
        }
        for (let index = 0; index < productIds.length; index += 1) {
            const dataset = await readReviewDatasetInTransaction(
                tx,
                db,
                uid,
                productIds[index],
                products[index]
            );
            if (dataset.status !== 'ready' || dataset.reviews.length === 0)
                throw new AppError(
                    409,
                    'REVIEWS_NOT_READY',
                    'Import or reimport reviews for both analyses before saving a comparison.'
                );
            deadlines.push(dataset.expiresAtMs);
        }
        if (
            deadlines.some(
                (deadline) =>
                    !Number.isFinite(deadline) || deadline <= Date.now()
            )
        )
            throw new AppError(
                409,
                'REVIEWS_NOT_READY',
                'Import or reimport reviews for both analyses before saving a comparison.'
            );
        tx.set(comparisonRef, {
            comparisonId: comparisonRef.id,
            userId: uid,
            name,
            firstAnalysisId,
            secondAnalysisId,
            createdAt: FieldValue.serverTimestamp(),
        });
    });
    return {
        comparisonId: comparisonRef.id,
        name,
        firstAnalysisId,
        secondAnalysisId,
    };
}
