import { FieldValue } from 'firebase-admin/firestore';
import { AppError } from '../utils/AppError.js';
import { getOwnedProduct, requireOwner } from './ownership.js';
import {
    cacheQuery,
    deleteQuery,
    isFresh,
    productAsin,
} from './reviewCache.js';

export function datasetKey(productId, version) {
    return `${productId}:${version}`;
}

export function privateReviewQuery(db, productId, version) {
    return db
        .collection('analysisReviews')
        .where('datasetKey', '==', datasetKey(productId, version));
}

export async function stageAnalysisDataset(db, productId, userId, reviews) {
    const version = db.collection('analysisReviews').doc().id;
    try {
        for (let index = 0; index < reviews.length; index += 400) {
            const batch = db.batch();
            for (const review of reviews.slice(index, index + 400)) {
                const ref = db.collection('analysisReviews').doc();
                batch.set(ref, {
                    ...review,
                    reviewId: review.reviewId ?? ref.id,
                    userId,
                    productId,
                    datasetKey: datasetKey(productId, version),
                });
            }
            await batch.commit();
        }
    } catch (error) {
        try {
            await deleteAnalysisDataset(db, productId, version);
        } catch {
            /* Retryable orphan cleanup. */
        }
        throw error;
    }
    return version;
}

export async function deleteAnalysisDataset(db, productId, version) {
    await deleteQuery(db, privateReviewQuery(db, productId, version));
}

export async function deleteAnalysisDatasets(db, productId) {
    await deleteQuery(
        db,
        db.collection('analysisReviews').where('productId', '==', productId)
    );
}

export async function readPrivateDataset(tx, db, uid, productId, metadata) {
    const now = Date.now();
    if (metadata.expiresAtMs <= now)
        return { reviews: [], status: 'expired', summary: null };
    const snapshot = await tx.get(
        privateReviewQuery(db, productId, metadata.version)
    );
    if (snapshot.docs.length !== metadata.reviewCount)
        throw new AppError(
            503,
            'REVIEW_DATASET_INCOMPLETE',
            'Review data needs to be refreshed.'
        );
    const reviews = snapshot.docs.map((doc) => {
        const review = { ...doc.data() };
        if (review.userId !== uid || review.productId !== productId)
            throw new AppError(
                503,
                'REVIEW_DATASET_INCOMPLETE',
                'Review data needs to be refreshed.'
            );
        delete review.datasetKey;
        delete review.userId;
        delete review.productId;
        return review;
    });
    const averageRating =
        reviews.reduce((sum, review) => sum + review.rating, 0) /
        reviews.length;
    return {
        reviews,
        status: 'ready',
        summary: { reviewCount: reviews.length, averageRating },
    };
}

export async function ensurePrivateDataset(uid, productId, db) {
    const product = await getOwnedProduct(uid, productId, db);
    if (product.privateDataset) return;
    const pinned = await db.runTransaction(async (tx) => {
        const source = requireOwner(
            await tx.get(db.collection('products').doc(productId)),
            uid
        );
        if (source.privateDataset) return null;
        const asin = productAsin(source);
        const cache = (
            await tx.get(db.collection('reviewCaches').doc(asin))
        ).data();
        if (!isFresh(cache))
            throw new AppError(
                409,
                'REVIEWS_NOT_READY',
                'Import reviews before saving a copy.'
            );
        const rows = await tx.get(cacheQuery(db, asin, cache.version));
        if (rows.docs.length !== cache.reviewCount)
            throw new AppError(
                409,
                'REVIEWS_NOT_READY',
                'Import reviews before saving a copy.'
            );
        return {
            asin,
            cache,
            reviews: rows.docs.map((doc) => ({
                reviewId: doc.id,
                ...doc.data(),
            })),
        };
    });
    if (!pinned) return;
    const { asin, cache, reviews } = pinned;
    const version = await stageAnalysisDataset(db, productId, uid, reviews);
    try {
        await db.runTransaction(async (tx) => {
            const current = (
                await tx.get(db.collection('products').doc(productId))
            ).data();
            const currentCache = (
                await tx.get(db.collection('reviewCaches').doc(asin))
            ).data();
            if (
                current?.userId !== uid ||
                current.deleting ||
                current.privateDataset ||
                currentCache?.version !== cache?.version ||
                currentCache?.expiresAtMs <= Date.now()
            )
                throw new AppError(
                    409,
                    'REVIEW_DATASET_CHANGED',
                    'Review data changed. Please try again.'
                );
            tx.update(db.collection('products').doc(productId), {
                privateDataset: {
                    version,
                    importVersion: cache.version,
                    reviewCount: reviews.length,
                    fetchedAtMs: cache.fetchedAtMs,
                    expiresAtMs: cache.expiresAtMs,
                },
                privateDatasetUpdatedAt: FieldValue.serverTimestamp(),
            });
        });
    } catch (error) {
        const current = await getOwnedProduct(uid, productId, db);
        if (current.privateDataset?.version === version) return;
        await deleteAnalysisDataset(db, productId, version);
        throw error;
    }
}

export async function getPrivateSnapshot(uid, productId, db) {
    return db.runTransaction(async (tx) => {
        const source = requireOwner(
            await tx.get(db.collection('products').doc(productId)),
            uid
        );
        const metadata = source.privateDataset;
        if (!metadata)
            throw new AppError(
                409,
                'REVIEWS_NOT_READY',
                'Import reviews before saving a copy.'
            );
        const dataset = await readPrivateDataset(
            tx,
            db,
            uid,
            productId,
            metadata
        );
        if (dataset.status !== 'ready' || !dataset.reviews.length)
            throw new AppError(
                409,
                'REVIEWS_NOT_READY',
                'Import reviews before saving a copy.'
            );
        return { source, metadata, reviews: dataset.reviews };
    });
}
