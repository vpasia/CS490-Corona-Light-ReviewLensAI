import { requireOwner } from './ownership.js';
import { getDb } from '../config/firebaseAdmin.js';
import { AppError } from '../utils/AppError.js';
import { productAsin, isFresh, isExpired, cacheQuery } from './reviewCache.js';
import { readPrivateDataset } from './analysisDatasetService.js';

export function validateReviewIdentity(uid, productId) {
    if (typeof uid !== 'string' || !uid.trim())
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
    if (
        typeof productId !== 'string' ||
        !productId.trim() ||
        productId.includes('/')
    )
        throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Invalid product identifier.'
        );
}

// Shared datasets must be published with their metadata and run atomically.
// Retain the old export so old callers fail explicitly instead of making partial writes.
export async function saveReviews(uid, productId) {
    validateReviewIdentity(uid, productId);
    throw new AppError(
        409,
        'USE_INGESTION_SERVICE',
        'Save reviews through the ingestion coordinator.'
    );
}

export async function getReviewDataset(uid, productId, db) {
    validateReviewIdentity(uid, productId);
    const database = db ?? getDb();
    return database.runTransaction(async (tx) => {
        const product = requireOwner(
            await tx.get(database.collection('products').doc(productId)),
            uid
        );
        const dataset = await readReviewDatasetInTransaction(
            tx,
            database,
            uid,
            productId,
            product
        );
        delete dataset.expiresAtMs;
        return dataset;
    });
}

export async function readReviewDatasetInTransaction(
    tx,
    database,
    uid,
    productId,
    product
) {
    if (product.privateDataset) {
        const dataset = await readPrivateDataset(
            tx,
            database,
            uid,
            productId,
            product.privateDataset
        );
        return {
            ...dataset,
            expiresAtMs: product.privateDataset.expiresAtMs,
            datasetVersion:
                product.privateDataset.importVersion ??
                product.privateDataset.version,
        };
    }
    const asin = productAsin(product);
    const cache = (
        await tx.get(database.collection('reviewCaches').doc(asin))
    ).data();
    if (!cache) return { reviews: [], status: 'notImported', summary: null };
    const now = Date.now();
    if (!isFresh(cache, now)) {
        if (isExpired(cache, now))
            return {
                reviews: [],
                status: 'expired',
                summary: null,
                datasetVersion: cache.version,
            };
        throw new AppError(
            503,
            'REVIEW_CACHE_UNAVAILABLE',
            'Review data needs to be refreshed.'
        );
    }
    const snapshot = await tx.get(cacheQuery(database, asin, cache.version));
    if (snapshot.docs.length !== cache.reviewCount)
        throw new AppError(
            503,
            'REVIEW_CACHE_INCOMPLETE',
            'Review data needs to be refreshed.'
        );
    const reviews = snapshot.docs.map((doc) => ({
        reviewId: doc.id,
        ...doc.data(),
    }));
    const averageRating =
        reviews.reduce((sum, review) => sum + review.rating, 0) /
        reviews.length;
    return {
        reviews,
        status: 'ready',
        summary: { reviewCount: reviews.length, averageRating },
        datasetVersion: cache.version,
        expiresAtMs: cache.expiresAtMs,
    };
}

export async function getReviews(uid, productId, db) {
    return (await getReviewDataset(uid, productId, db)).reviews;
}
