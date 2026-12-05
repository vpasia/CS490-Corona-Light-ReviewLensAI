import { jest, describe, it, expect } from '@jest/globals';
import { memoryDb } from '../helpers/memoryDb.js';

jest.unstable_mockModule('../../src/config/firebaseAdmin.js', () => ({
    getDb: () => {
        throw new Error('Unexpected live access');
    },
}));
jest.unstable_mockModule('firebase-admin/firestore', () => ({
    FieldValue: {
        serverTimestamp: () => 'SERVER_TIME',
        delete: () => 'DELETE_FIELD',
    },
}));
const { copyAnalysis } =
    await import('../../src/services/analysisCopyService.js');
const { getReviewDataset } =
    await import('../../src/services/reviewService.js');
const { REVIEW_TTL_MS } = await import('../../src/services/reviewCache.js');
const asin = 'B07PRVS98X';
const url = `https://www.amazon.com/dp/${asin}`;

function readyDb() {
    const now = Date.now();
    return memoryDb({
        products: {
            A: {
                productId: 'A',
                userId: 'a',
                productName: 'Original',
                platform: 'amazon',
                amazonUrl: url,
                asin,
            },
        },
        reviewCaches: {
            [asin]: {
                asin,
                version: 'v1',
                reviewCount: 1,
                fetchedAtMs: now,
                expiresAtMs: now + REVIEW_TTL_MS,
            },
        },
        reviews: {
            R1: {
                asin,
                cacheVersion: 'v1',
                text: 'Original review',
                rating: 5,
            },
        },
    });
}

describe('Save As analysis', () => {
    it('copies the ready reviews to a new owned target and preserves the original after cache change', async () => {
        const db = readyDb();
        const { productId } = await copyAnalysis('a', 'A', 'Copy', db);
        expect((await getReviewDataset('a', 'A', db)).datasetVersion).toBe(
            'v1'
        );
        expect(productId).not.toBe('A');
        expect(db.data('products', productId)).toMatchObject({
            userId: 'a',
            productName: 'Copy',
            amazonUrl: url,
        });
        expect(
            (await getReviewDataset('a', productId, db)).reviews.map(
                (r) => r.text
            )
        ).toEqual(['Original review']);
        await db.collection('reviewCaches').doc(asin).update({ version: 'v2' });
        expect(
            (await getReviewDataset('a', 'A', db)).reviews.map((r) => r.text)
        ).toEqual(['Original review']);
        expect(
            (await getReviewDataset('a', productId, db)).reviews.map(
                (r) => r.text
            )
        ).toEqual(['Original review']);
    });
    it('does not reveal a foreign source or copy reviews', async () => {
        const db = readyDb();
        await expect(
            copyAnalysis('b', 'A', 'Stolen', db)
        ).rejects.toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
        expect(db.docs('analysisReviews')).toHaveLength(0);
    });
    it('requires ready imported reviews', async () => {
        const db = readyDb();
        const old = Date.now() - REVIEW_TTL_MS - 1;
        await db
            .collection('reviewCaches')
            .doc(asin)
            .update({ fetchedAtMs: old, expiresAtMs: old + REVIEW_TTL_MS });
        await expect(copyAnalysis('a', 'A', 'Copy', db)).rejects.toMatchObject({
            code: 'REVIEWS_NOT_READY',
        });
        expect(db.docs('products')).toHaveLength(1);
    });
    it('copies a dataset larger than one write batch', async () => {
        const db = readyDb();
        const cache = db.data('reviewCaches', asin);
        await db
            .collection('reviewCaches')
            .doc(asin)
            .update({ ...cache, reviewCount: 401 });
        for (let index = 1; index < 401; index += 1)
            await db
                .collection('reviews')
                .doc(`R${index + 1}`)
                .set({
                    asin,
                    cacheVersion: 'v1',
                    text: `Review ${index + 1}`,
                    rating: 4,
                });
        const { productId } = await copyAnalysis('a', 'A', 'Large copy', db);
        expect(
            (await getReviewDataset('a', productId, db)).reviews
        ).toHaveLength(401);
    });
    it('does not expose a copy when staging fails', async () => {
        const db = readyDb();
        db.controls.failBatch = true;
        await expect(
            copyAnalysis('a', 'A', 'Failed copy', db)
        ).rejects.toThrow();
        expect(db.docs('products')).toHaveLength(1);
    });
    it('does not give old reviews the expiry of a newer cache generation', async () => {
        const db = readyDb();
        const originalTransaction = db.runTransaction.bind(db);
        let transactions = 0;
        db.runTransaction = async (callback) => {
            const result = await originalTransaction(callback);
            transactions += 1;
            if (transactions === 1) {
                await db.collection('reviews').doc('R2').set({
                    asin,
                    cacheVersion: 'v2',
                    text: 'New review',
                    rating: 2,
                });
                await db
                    .collection('reviewCaches')
                    .doc(asin)
                    .update({
                        version: 'v2',
                        fetchedAtMs: Date.now(),
                        expiresAtMs: Date.now() + REVIEW_TTL_MS,
                    });
            }
            return result;
        };
        await expect(copyAnalysis('a', 'A', 'Copy', db)).rejects.toMatchObject({
            code: 'REVIEW_DATASET_CHANGED',
        });
        expect(db.docs('products')).toHaveLength(1);
    });
    it('retains a published copy if the commit acknowledgement is lost', async () => {
        const db = readyDb();
        const run = db.runTransaction.bind(db);
        let lost = false;
        db.runTransaction = async (callback) => {
            const value = await run(callback);
            if (!lost && db.docs('products').length === 2) {
                lost = true;
                throw new Error('Lost acknowledgement');
            }
            return value;
        };
        const { productId } = await copyAnalysis('a', 'A', 'Copy', db);
        expect(
            (await getReviewDataset('a', productId, db)).reviews.map(
                (review) => review.text
            )
        ).toEqual(['Original review']);
    });
    it('retains source reviews if source conversion acknowledgement is lost', async () => {
        const db = readyDb();
        const run = db.runTransaction.bind(db);
        let lost = false;
        db.runTransaction = async (callback) => {
            const value = await run(callback);
            if (!lost && db.data('products', 'A').privateDataset) {
                lost = true;
                throw new Error('Lost acknowledgement');
            }
            return value;
        };
        const { productId } = await copyAnalysis('a', 'A', 'Copy', db);
        expect((await getReviewDataset('a', 'A', db)).reviews).toHaveLength(1);
        expect(
            (await getReviewDataset('a', productId, db)).reviews
        ).toHaveLength(1);
    });
    it('removes staged copy rows when a later write batch fails', async () => {
        const db = readyDb();
        await db
            .collection('reviewCaches')
            .doc(asin)
            .update({ reviewCount: 401 });
        for (let index = 1; index < 401; index += 1)
            await db
                .collection('reviews')
                .doc(`R${index + 1}`)
                .set({
                    asin,
                    cacheVersion: 'v1',
                    text: `Review ${index + 1}`,
                    rating: 4,
                });
        const originalBatch = db.batch.bind(db);
        let commits = 0;
        db.batch = () => {
            const batch = originalBatch();
            const commit = batch.commit.bind(batch);
            batch.commit = async () => {
                commits += 1;
                if (commits === 4) throw new Error('Second copy batch failed');
                return commit();
            };
            return batch;
        };
        await expect(copyAnalysis('a', 'A', 'Copy', db)).rejects.toThrow(
            'Second copy batch failed'
        );
        expect(db.docs('products')).toHaveLength(1);
        expect(db.docs('analysisReviews')).toHaveLength(401);
    });
});
