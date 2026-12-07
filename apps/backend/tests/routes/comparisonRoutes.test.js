import { beforeEach, expect, jest, test } from '@jest/globals';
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
const asinA = 'B07PRVS98X';
const asinB = 'B07PRVS99Y';
const body = {
    name: '  Headphones and speaker  ',
    firstAnalysisId: 'A',
    secondAnalysisId: 'B',
};

beforeEach(() => {
    const now = Date.now();
    db = memoryDb({
        products: {
            A: {
                productId: 'A',
                userId: 'user-A',
                asin: asinA,
                amazonUrl: `https://www.amazon.com/dp/${asinA}`,
            },
            B: {
                productId: 'B',
                userId: 'user-A',
                asin: asinB,
                amazonUrl: `https://www.amazon.com/dp/${asinB}`,
            },
        },
        reviewCaches: {
            [asinA]: {
                asin: asinA,
                version: 'v1',
                reviewCount: 1,
                fetchedAtMs: now,
                expiresAtMs: now + 14 * 24 * 60 * 60 * 1000,
            },
            [asinB]: {
                asin: asinB,
                version: 'v2',
                reviewCount: 1,
                fetchedAtMs: now,
                expiresAtMs: now + 14 * 24 * 60 * 60 * 1000,
            },
        },
        reviews: {
            R1: {
                asin: asinA,
                cacheVersion: 'v1',
                text: 'Fake review A',
                rating: 5,
            },
            R2: {
                asin: asinB,
                cacheVersion: 'v2',
                text: 'Fake review B',
                rating: 4,
            },
        },
    });
    verifyIdToken.mockReset();
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));
});

test('POST /api/comparisons saves a named pair under the verified owner', async () => {
    const response = await request(app)
        .post('/api/comparisons')
        .set('Authorization', 'Bearer token-A')
        .send({ ...body, userId: 'user-B' });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
        data: {
            comparisonId: expect.any(String),
            name: 'Headphones and speaker',
            firstAnalysisId: 'A',
            secondAnalysisId: 'B',
        },
    });
    expect(db.data('comparisons', response.body.data.comparisonId).userId).toBe(
        'user-A'
    );
});

test.each([
    [{ name: ' ' }, 'name'],
    [{ name: 'x'.repeat(201) }, 'name'],
    [{ firstAnalysisId: '' }, 'firstAnalysisId'],
    [{ firstAnalysisId: 'A/B' }, 'firstAnalysisId'],
    [{ firstAnalysisId: '.' }, 'firstAnalysisId'],
    [{ firstAnalysisId: '__reserved__' }, 'firstAnalysisId'],
    [{ firstAnalysisId: 'x'.repeat(1501) }, 'firstAnalysisId'],
    [{ secondAnalysisId: null }, 'secondAnalysisId'],
    [{ secondAnalysisId: 'A' }, 'secondAnalysisId'],
])('POST /api/comparisons validates %j', async (change, field) => {
    const response = await request(app)
        .post('/api/comparisons')
        .set('Authorization', 'Bearer token-A')
        .send({ ...body, ...change });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toContainEqual({
        field,
        message: expect.any(String),
    });
    expect(db.docs('comparisons')).toHaveLength(0);
});

test('POST /api/comparisons requires authentication', async () => {
    const response = await request(app).post('/api/comparisons').send(body);
    expect(response.status).toBe(401);
    expect(db.docs('comparisons')).toHaveLength(0);
});

test('POST /api/comparisons hides either foreign analysis', async () => {
    await db.collection('products').doc('B').update({ userId: 'user-B' });
    const response = await request(app)
        .post('/api/comparisons')
        .set('Authorization', 'Bearer token-A')
        .send(body);
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PRODUCT_NOT_FOUND');
    expect(db.docs('comparisons')).toHaveLength(0);
});

test('POST /api/comparisons rejects an owned analysis without reviews', async () => {
    await db.collection('reviewCaches').doc(asinB).delete();
    const response = await request(app)
        .post('/api/comparisons')
        .set('Authorization', 'Bearer token-A')
        .send(body);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('REVIEWS_NOT_READY');
    expect(db.docs('comparisons')).toHaveLength(0);
});
