import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import request from 'supertest';

import { memoryDb } from '../helpers/memoryDb.js';

let db;
const verifyIdToken = jest.fn();

jest.unstable_mockModule('../../src/config/firebaseAdmin.js', () => ({
    getDb: () => db,
    getFirebaseAuth: () => ({ verifyIdToken }),
}));
jest.unstable_mockModule('firebase-admin/firestore', () => ({
    FieldValue: {
        serverTimestamp: () => 'SERVER_TIME',
        delete: () => 'DELETE_FIELD',
    },
}));

const { default: app } = await import('../../src/app.js');

const ASIN = 'B012345678';
const exchange = (userId, productId, question) => ({
    userId,
    productId,
    question,
    answer: 'An answer',
    outOfScope: false,
});

function clear(productId, token = 'token-A') {
    return request(app)
        .delete(`/api/products/${productId}/qa-history`)
        .set('Authorization', `Bearer ${token}`);
}

beforeEach(() => {
    db = memoryDb({
        products: {
            'target-A': {
                productId: 'target-A',
                userId: 'user-A',
                productName: 'Echo Dot',
                platform: 'amazon',
                amazonUrl: `https://www.amazon.com/dp/${ASIN}`,
                asin: ASIN,
            },
            'target-B': {
                productId: 'target-B',
                userId: 'user-B',
                productName: 'Private kettle',
                platform: 'amazon',
                amazonUrl: 'https://www.amazon.com/dp/B07PRVS98X',
                asin: 'B07PRVS98X',
            },
        },
        'products/target-A/qaExchanges': {
            e1: exchange('user-A', 'target-A', 'First question'),
            e2: exchange('user-A', 'target-A', 'Second question'),
        },
        'products/target-B/qaExchanges': {
            e3: exchange('user-B', 'target-B', 'Private question'),
        },
        reviews: {
            r1: { asin: ASIN, cacheVersion: 'v1', text: 'Great', rating: 5 },
        },
        reviewCaches: {
            [ASIN]: { asin: ASIN, version: 'v1', reviewCount: 1 },
        },
        ingestionRuns: {
            run1: {
                userId: 'user-A',
                productId: 'target-A',
                status: 'succeeded',
            },
        },
    });
    verifyIdToken.mockReset();
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));
});

describe('DELETE /api/products/:productId/qa-history', () => {
    test('clears the owner history and reports the count', async () => {
        const response = await clear('target-A');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            data: { productId: 'target-A', deletedCount: 2 },
        });
        expect(db.docs('products/target-A/qaExchanges')).toHaveLength(0);
    });

    test('leaves the product, reviews, cache and import history untouched', async () => {
        const before = {
            products: db.docs('products'),
            reviews: db.docs('reviews'),
            caches: db.docs('reviewCaches'),
            runs: db.docs('ingestionRuns'),
        };

        const response = await clear('target-A');

        expect(response.status).toBe(200);
        expect(db.docs('products')).toEqual(before.products);
        expect(db.docs('reviews')).toEqual(before.reviews);
        expect(db.docs('reviewCaches')).toEqual(before.caches);
        expect(db.docs('ingestionRuns')).toEqual(before.runs);
    });

    test('does not touch another product history', async () => {
        await clear('target-A');

        expect(db.docs('products/target-B/qaExchanges')).toHaveLength(1);
    });

    test('is safe to repeat and reports zero the second time', async () => {
        await clear('target-A');
        const second = await clear('target-A');

        expect(second.status).toBe(200);
        expect(second.body.data.deletedCount).toBe(0);
    });

    test('returns the same 404 for another user product as for a missing one, and deletes nothing', async () => {
        const foreign = await clear('target-A', 'token-B');
        const missing = await clear('missing', 'token-B');

        expect(foreign.status).toBe(404);
        expect(foreign.body.error.code).toBe('PRODUCT_NOT_FOUND');
        expect(foreign.body).toEqual(missing.body);
        expect(db.docs('products/target-A/qaExchanges')).toHaveLength(2);
    });

    test('returns 404 for a product that is being deleted', async () => {
        await db
            .collection('products')
            .doc('target-A')
            .update({ deleting: true });

        const response = await clear('target-A');

        expect(response.status).toBe(404);
        expect(db.docs('products/target-A/qaExchanges')).toHaveLength(2);
    });

    test('rejects a missing token without deleting anything', async () => {
        const response = await request(app).delete(
            '/api/products/target-A/qa-history'
        );

        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe('UNAUTHENTICATED');
        expect(verifyIdToken).not.toHaveBeenCalled();
        expect(db.docs('products/target-A/qaExchanges')).toHaveLength(2);
    });

    test('rejects an invalid token without deleting anything', async () => {
        verifyIdToken.mockRejectedValueOnce(new Error('bad token'));

        const response = await clear('target-A');

        expect(response.status).toBe(401);
        expect(db.docs('products/target-A/qaExchanges')).toHaveLength(2);
    });

    test('rejects a product ID containing a slash', async () => {
        const response = await clear('bad%2Fid');

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
});
