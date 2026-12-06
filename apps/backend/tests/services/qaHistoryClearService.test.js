import { describe, expect, it, jest } from '@jest/globals';

import { memoryDb } from '../helpers/memoryDb.js';

jest.unstable_mockModule('../../src/config/firebaseAdmin.js', () => ({
    getDb: () => {
        throw new Error('Unexpected live access');
    },
}));

const { clearQaHistory } =
    await import('../../src/services/qaHistoryClearService.js');

const exchange = (userId, productId, question) => ({
    userId,
    productId,
    question,
    answer: 'An answer',
    outOfScope: false,
});

const setup = (extra = {}) =>
    memoryDb({
        products: {
            A: { userId: 'a', productName: 'Echo Dot' },
            B: { userId: 'b', productName: 'Kettle' },
        },
        'products/A/qaExchanges': {
            e1: exchange('a', 'A', 'First question'),
            e2: exchange('a', 'A', 'Second question'),
        },
        'products/B/qaExchanges': {
            e3: exchange('b', 'B', 'Private question'),
        },
        ...extra,
    });

describe('clearQaHistory', () => {
    it('removes only that product history and reports how many were removed', async () => {
        const db = setup();

        await expect(clearQaHistory('a', 'A', db)).resolves.toEqual({
            productId: 'A',
            deletedCount: 2,
        });

        expect(db.docs('products/A/qaExchanges')).toHaveLength(0);
        expect(db.docs('products/B/qaExchanges')).toHaveLength(1);
    });

    it('keeps the product and everything else the product owns', async () => {
        const db = setup({
            reviews: { r1: { asin: 'B012345678', text: 'Great', rating: 5 } },
            reviewCaches: { B012345678: { version: 'v1', reviewCount: 1 } },
            ingestionRuns: { run1: { userId: 'a', productId: 'A' } },
        });
        const before = {
            products: db.docs('products'),
            reviews: db.docs('reviews'),
            caches: db.docs('reviewCaches'),
            runs: db.docs('ingestionRuns'),
        };

        await clearQaHistory('a', 'A', db);

        expect(db.docs('products')).toEqual(before.products);
        expect(db.docs('reviews')).toEqual(before.reviews);
        expect(db.docs('reviewCaches')).toEqual(before.caches);
        expect(db.docs('ingestionRuns')).toEqual(before.runs);
    });

    it('clears a history longer than one batch', async () => {
        const many = Object.fromEntries(
            Array.from({ length: 450 }, (_, index) => [
                `e${index}`,
                exchange('a', 'A', `Question ${index}`),
            ])
        );
        const db = setup({ 'products/A/qaExchanges': many });

        const result = await clearQaHistory('a', 'A', db);

        expect(result.deletedCount).toBe(450);
        expect(db.docs('products/A/qaExchanges')).toHaveLength(0);
    });

    it('succeeds with nothing to delete when the history is already empty', async () => {
        const db = setup({ 'products/A/qaExchanges': {} });

        await expect(clearQaHistory('a', 'A', db)).resolves.toEqual({
            productId: 'A',
            deletedCount: 0,
        });
    });

    it.each([
        ['an empty user id', '', 'A', 401, 'UNAUTHENTICATED'],
        ['an empty product id', 'a', '', 400, 'VALIDATION_ERROR'],
        ['a product id with a slash', 'a', 'x/y', 400, 'VALIDATION_ERROR'],
    ])(
        'rejects %s and deletes nothing',
        async (_case, uid, id, status, code) => {
            const db = setup();

            await expect(clearQaHistory(uid, id, db)).rejects.toMatchObject({
                status,
                code,
            });
            expect(db.docs('products/A/qaExchanges')).toHaveLength(2);
        }
    );

    it('returns 404 for another user product, a missing one and one being deleted, deleting nothing', async () => {
        const db = setup();
        await db.collection('products').doc('B').update({ deleting: true });

        for (const [uid, id] of [
            ['b', 'A'],
            ['a', 'missing'],
            ['b', 'B'],
        ]) {
            await expect(clearQaHistory(uid, id, db)).rejects.toMatchObject({
                status: 404,
                code: 'PRODUCT_NOT_FOUND',
            });
        }
        expect(db.docs('products/A/qaExchanges')).toHaveLength(2);
        expect(db.docs('products/B/qaExchanges')).toHaveLength(1);
    });
});
