import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { AppError } from '../utils/AppError.js';
import { parseAmazonSource } from '../utils/amazonSource.js';

export const REVIEW_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const LEASE_MS = 5 * 60 * 1000;
export const clearLock = () => ({
    activeIngestionRunId: FieldValue.delete(),
    ingestionLockUntil: FieldValue.delete(),
});
export function productAsin(product) {
    const { asin } = parseAmazonSource(product.amazonUrl);
    if (product.asin && product.asin !== asin)
        throw new AppError(
            409,
            'PRODUCT_ASIN_MISMATCH',
            'Product source information needs updating.'
        );
    return asin;
}
function hasPublishedMetadata(cache, now) {
    return (
        !cache?.deleting &&
        typeof cache?.version === 'string' &&
        Number.isInteger(cache.reviewCount) &&
        cache.reviewCount > 0 &&
        Number.isFinite(cache.fetchedAtMs) &&
        Number.isFinite(cache.expiresAtMs) &&
        cache.fetchedAtMs <= now &&
        cache.expiresAtMs === cache.fetchedAtMs + REVIEW_TTL_MS
    );
}
export function isFresh(cache, now = Date.now()) {
    return hasPublishedMetadata(cache, now) && cache.expiresAtMs > now;
}
export function isExpired(cache, now = Date.now()) {
    return hasPublishedMetadata(cache, now) && cache.expiresAtMs <= now;
}
// Prefer a source ID. For ID-less rows, match the normalized review content.
function reviewKey(review) {
    return review.sourceReviewId
        ? `id:${review.sourceReviewId}`
        : `body:${createHash('sha256')
              .update(
                  JSON.stringify([
                      review.text,
                      review.rating,
                      review.title ?? '',
                      review.reviewerName ?? '',
                  ])
              )
              .digest('hex')}`;
}

export function reconcileReviews(previous, incoming) {
    const saved = new Map(
        previous.map((review) => [reviewKey(review), review])
    );
    const batch = new Map();
    for (const review of incoming) {
        const key = reviewKey(review);
        if (!batch.has(key)) {
            batch.set(key, { ...review, reviewId: saved.get(key)?.reviewId });
        }
    }
    return {
        accepted: [...batch.values()],
        merged: [...new Map([...saved, ...batch]).values()],
    };
}
export function cacheQuery(db, asin, version) {
    return db
        .collection('reviews')
        .where('asin', '==', asin)
        .where('cacheVersion', '==', version);
}
export async function deleteQuery(db, query) {
    // Repeat bounded batches so interrupted cleanup can be retried.
    for (;;) {
        const page = await query.limit(400).get();
        if (!page.docs.length) return;
        const batch = db.batch();
        for (const doc of page.docs) batch.delete(doc.ref);
        await batch.commit();
    }
}
