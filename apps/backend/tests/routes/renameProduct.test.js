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
const AMAZON_URL = `https://www.amazon.com/dp/${ASIN}`;

function rename(productId, body, token = 'token-A') {
    return request(app)
        .patch(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);
}

beforeEach(() => {
    db = memoryDb({
        products: {
            'target-A': {
                productId: 'target-A',
                userId: 'user-A',
                productName: 'Echo Dot',
                platform: 'amazon',
                amazonUrl: AMAZON_URL,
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
        reviews: {
            r1: { asin: ASIN, cacheVersion: 'v1', text: 'Great', rating: 5 },
        },
        reviewCaches: {
            [ASIN]: {
                asin: ASIN,
                version: 'v1',
                reviewCount: 1,
                fetchedAtMs: 1,
                expiresAtMs: 2,
            },
        },
        ingestionRuns: {
            run1: {
                ingestionRunId: 'run1',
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

describe('PATCH /api/products/:productId', () => {
    test('renames the owner product and returns the new name', async () => {
        const response = await rename('target-A', {
            productName: '  Kitchen speaker  ',
        });

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            data: { productId: 'target-A', productName: 'Kitchen speaker' },
        });
        expect(db.data('products', 'target-A')).toMatchObject({
            productName: 'Kitchen speaker',
            userId: 'user-A',
            amazonUrl: AMAZON_URL,
            asin: ASIN,
            platform: 'amazon',
            updatedAt: 'SERVER_TIME',
        });
    });

    test('accepts a name of exactly 200 characters', async () => {
        const response = await rename('target-A', {
            productName: 'a'.repeat(200),
        });

        expect(response.status).toBe(200);
        expect(db.data('products', 'target-A').productName).toHaveLength(200);
    });

    test('leaves the review dataset and import history untouched', async () => {
        const reviews = db.docs('reviews');
        const caches = db.docs('reviewCaches');
        const runs = db.docs('ingestionRuns');

        const response = await rename('target-A', { productName: 'New name' });

        expect(response.status).toBe(200);
        expect(db.docs('reviews')).toEqual(reviews);
        expect(db.docs('reviewCaches')).toEqual(caches);
        expect(db.docs('ingestionRuns')).toEqual(runs);
    });

    test('ignores forged owner, source and platform fields in the body', async () => {
        const response = await rename('target-A', {
            productName: 'Kitchen speaker',
            userId: 'user-B',
            amazonUrl: 'https://www.amazon.com/dp/B07PRVS98X',
            asin: 'B07PRVS98X',
            platform: 'ebay',
        });

        expect(response.status).toBe(200);
        expect(db.data('products', 'target-A')).toMatchObject({
            userId: 'user-A',
            amazonUrl: AMAZON_URL,
            asin: ASIN,
            platform: 'amazon',
        });
    });

    test('returns the same 404 for another user product as for a missing one, and changes nothing', async () => {
        const foreign = await rename(
            'target-A',
            { productName: 'Hijacked' },
            'token-B'
        );
        const missing = await rename(
            'missing',
            { productName: 'Hijacked' },
            'token-B'
        );

        expect(foreign.status).toBe(404);
        expect(foreign.body.error.code).toBe('PRODUCT_NOT_FOUND');
        expect(foreign.body).toEqual(missing.body);
        expect(db.data('products', 'target-A').productName).toBe('Echo Dot');
    });

    test('returns 404 for a product that is being deleted', async () => {
        await db
            .collection('products')
            .doc('target-A')
            .update({ deleting: true });

        const response = await rename('target-A', { productName: 'New name' });

        expect(response.status).toBe(404);
        expect(db.data('products', 'target-A').productName).toBe('Echo Dot');
    });

    test.each([
        ['a missing name', {}],
        ['a blank name', { productName: '   ' }],
        ['a non-string name', { productName: 42 }],
        ['a name over 200 characters', { productName: 'a'.repeat(201) }],
    ])('rejects %s and changes nothing', async (_case, body) => {
        const response = await rename('target-A', body);

        expect(response.status).toBe(400);
        expect(response.body.error).toMatchObject({
            code: 'VALIDATION_ERROR',
            details: [{ field: 'productName', message: expect.any(String) }],
        });
        expect(db.data('products', 'target-A').productName).toBe('Echo Dot');
    });

    test('rejects a missing token without touching the product', async () => {
        const response = await request(app)
            .patch('/api/products/target-A')
            .send({ productName: 'New name' });

        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe('UNAUTHENTICATED');
        expect(verifyIdToken).not.toHaveBeenCalled();
        expect(db.data('products', 'target-A').productName).toBe('Echo Dot');
    });

    test('rejects an invalid token without touching the product', async () => {
        verifyIdToken.mockRejectedValueOnce(new Error('bad token'));

        const response = await rename('target-A', { productName: 'New name' });

        expect(response.status).toBe(401);
        expect(db.data('products', 'target-A').productName).toBe('Echo Dot');
    });

    test('rejects a product ID containing a slash', async () => {
        const response = await rename('bad%2Fid', { productName: 'New name' });

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
});
