import { describe, expect, it, jest } from '@jest/globals';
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

const { createComparison, deleteComparison } =
    await import('../../src/services/comparisonService.js');
const { REVIEW_TTL_MS } = await import('../../src/services/reviewCache.js');
const asin = 'B07PRVS98X';
const secondAsin = 'B07PRVS99Y';
const url = `https://www.amazon.com/dp/${asin}`;
const secondUrl = `https://www.amazon.com/dp/${secondAsin}`;

function readyDb() {
    const now = Date.now();
    return memoryDb({
        products: {
            A: { productId: 'A', userId: 'a', amazonUrl: url, asin },
            B: {
                productId: 'B',
                userId: 'a',
                amazonUrl: secondUrl,
                asin: secondAsin,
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
            [secondAsin]: {
                asin: secondAsin,
                version: 'v2',
                reviewCount: 1,
                fetchedAtMs: now,
                expiresAtMs: now + REVIEW_TTL_MS,
            },
        },
        reviews: {
            R1: { asin, cacheVersion: 'v1', text: 'Fake review', rating: 5 },
            R2: {
                asin: secondAsin,
                cacheVersion: 'v2',
                text: 'Another fake review',
                rating: 4,
            },
        },
    });
}

describe('comparison creation', () => {
    it('saves only an owned named relationship for two ready analyses', async () => {
        const db = readyDb();
        const created = await createComparison(
            'a',
            {
                name: '  Winter comparison  ',
                firstAnalysisId: 'A',
                secondAnalysisId: 'B',
            },
            db
        );
        expect(created).toEqual({
            comparisonId: expect.any(String),
            name: 'Winter comparison',
            firstAnalysisId: 'A',
            secondAnalysisId: 'B',
        });
        expect(db.data('comparisons', created.comparisonId)).toEqual({
            ...created,
            userId: 'a',
            createdAt: 'SERVER_TIME',
        });
        expect(db.docs('comparisons')).toHaveLength(1);
    });

    it('allows the same pair in reverse order with another name', async () => {
        const db = readyDb();
        await createComparison(
            'a',
            { name: 'First', firstAnalysisId: 'A', secondAnalysisId: 'B' },
            db
        );
        await createComparison(
            'a',
            { name: 'Second', firstAnalysisId: 'B', secondAnalysisId: 'A' },
            db
        );
        expect(db.docs('comparisons').map((item) => item.name)).toEqual([
            'First',
            'Second',
        ]);
    });

    it.each(['missing', 'foreign', 'deleting', 'archived'])(
        'hides a %s referenced analysis',
        async (condition) => {
            const db = readyDb();
            if (condition === 'missing')
                await db.collection('products').doc('B').delete();
            if (condition === 'foreign')
                await db
                    .collection('products')
                    .doc('B')
                    .update({ userId: 'b' });
            if (condition === 'deleting')
                await db
                    .collection('products')
                    .doc('B')
                    .update({ deleting: true });
            if (condition === 'archived')
                await db
                    .collection('products')
                    .doc('B')
                    .update({ archived: true });
            await expect(
                createComparison(
                    'a',
                    {
                        name: 'Pair',
                        firstAnalysisId: 'A',
                        secondAnalysisId: 'B',
                    },
                    db
                )
            ).rejects.toMatchObject({ status: 404, code: 'PRODUCT_NOT_FOUND' });
            expect(db.docs('comparisons')).toHaveLength(0);
        }
    );

    it('checks both owners before accessing either dataset', async () => {
        const db = readyDb();
        await db.collection('products').doc('B').update({ userId: 'b' });
        await db
            .collection('reviewCaches')
            .doc(asin)
            .update({ deleting: true });
        await expect(
            createComparison(
                'a',
                { name: 'Pair', firstAnalysisId: 'A', secondAnalysisId: 'B' },
                db
            )
        ).rejects.toMatchObject({ status: 404, code: 'PRODUCT_NOT_FOUND' });
        expect(db.docs('comparisons')).toHaveLength(0);
    });

    it.each(['notImported', 'expired', 'empty'])(
        'rejects a %s dataset',
        async (condition) => {
            const db = readyDb();
            if (condition === 'notImported')
                await db.collection('reviewCaches').doc(secondAsin).delete();
            if (condition === 'expired') {
                const old = Date.now() - REVIEW_TTL_MS - 1;
                await db
                    .collection('reviewCaches')
                    .doc(secondAsin)
                    .update({
                        fetchedAtMs: old,
                        expiresAtMs: old + REVIEW_TTL_MS,
                    });
            }
            if (condition === 'empty')
                await db
                    .collection('products')
                    .doc('B')
                    .update({
                        privateDataset: {
                            version: 'empty',
                            reviewCount: 0,
                            fetchedAtMs: Date.now(),
                            expiresAtMs: Date.now() + REVIEW_TTL_MS,
                        },
                    });
            await expect(
                createComparison(
                    'a',
                    {
                        name: 'Pair',
                        firstAnalysisId: 'A',
                        secondAnalysisId: 'B',
                    },
                    db
                )
            ).rejects.toMatchObject({ status: 409 });
            expect(db.docs('comparisons')).toHaveLength(0);
        }
    );

    it('does not save a comparison when an owned dataset is incomplete', async () => {
        const db = readyDb();
        await db
            .collection('reviewCaches')
            .doc(secondAsin)
            .update({ reviewCount: 2 });
        await expect(
            createComparison(
                'a',
                { name: 'Pair', firstAnalysisId: 'A', secondAnalysisId: 'B' },
                db
            )
        ).rejects.toMatchObject({ code: 'REVIEW_CACHE_INCOMPLETE' });
        expect(db.docs('comparisons')).toHaveLength(0);
    });

    it('does not save when the first dataset expires while the second is read', async () => {
        const db = readyDb();
        const start = Date.now();
        await db
            .collection('reviewCaches')
            .doc(asin)
            .update({
                fetchedAtMs: start + 1000 - REVIEW_TTL_MS,
                expiresAtMs: start + 1000,
            });
        let clock = start;
        const now = jest.spyOn(Date, 'now').mockImplementation(() => clock);
        const runTransaction = db.runTransaction.bind(db);
        db.runTransaction = (callback) =>
            runTransaction((tx) =>
                callback({
                    ...tx,
                    async get(ref) {
                        const result = await tx.get(ref);
                        if (
                            ref.name === 'reviews' &&
                            ref.filters?.some(
                                ([field, value]) =>
                                    field === 'asin' && value === secondAsin
                            )
                        )
                            clock = start + 1001;
                        return result;
                    },
                })
            );
        try {
            await expect(
                createComparison(
                    'a',
                    {
                        name: 'Pair',
                        firstAnalysisId: 'A',
                        secondAnalysisId: 'B',
                    },
                    db
                )
            ).rejects.toMatchObject({ status: 409, code: 'REVIEWS_NOT_READY' });
            expect(db.docs('comparisons')).toHaveLength(0);
        } finally {
            now.mockRestore();
        }
    });

    it('keeps the comparison when deletion cannot commit', async () => {
        const db = readyDb();
        const saved = await createComparison(
            'a',
            { name: 'Pair', firstAnalysisId: 'A', secondAnalysisId: 'B' },
            db
        );
        db.controls.failCommit = () => true;
        await expect(
            deleteComparison('a', saved.comparisonId, db)
        ).rejects.toThrow('Commit unavailable');
        expect(db.data('comparisons', saved.comparisonId)).toMatchObject(saved);
    });

    it('does not save a comparison when its transaction cannot commit', async () => {
        const db = readyDb();
        db.controls.failCommit = () => true;
        await expect(
            createComparison(
                'a',
                { name: 'Pair', firstAnalysisId: 'A', secondAnalysisId: 'B' },
                db
            )
        ).rejects.toThrow('Commit unavailable');
        expect(db.docs('comparisons')).toHaveLength(0);
    });
});
