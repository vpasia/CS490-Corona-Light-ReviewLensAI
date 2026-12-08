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

async function saveComparison() {
    const response = await request(app)
        .post('/api/comparisons')
        .set('Authorization', 'Bearer token-A')
        .send(body);
    expect(response.status).toBe(201);
    return response.body.data;
}

test('GET and DELETE operate on the persisted comparison without changing its analyses', async () => {
    const saved = await saveComparison();
    const path = `/api/comparisons/${saved.comparisonId}`;
    await request(app)
        .get(path)
        .set('Authorization', 'Bearer token-A')
        .expect(200, { data: { ...saved, createdAt: null } });
    await request(app)
        .delete(path)
        .set('Authorization', 'Bearer token-A')
        .expect(200, { data: { comparisonId: saved.comparisonId } });
    expect(db.docs('comparisons')).toHaveLength(0);
    expect(db.docs('products')).toHaveLength(2);
    expect(db.docs('reviews')).toHaveLength(2);
    const missing = await request(app)
        .get(path)
        .set('Authorization', 'Bearer token-A');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('COMPARISON_NOT_FOUND');
});

test.each(['get', 'delete'])(
    '%s requires comparison ownership even with access to both analyses',
    async (method) => {
        const saved = await saveComparison();
        for (const id of ['A', 'B'])
            await db
                .collection('products')
                .doc(id)
                .update({ userId: 'user-B' });
        const path = `/api/comparisons/${saved.comparisonId}`;
        await request(app)[method](path).expect(401);
        const denied = await request(app)
            [method](path)
            .set('Authorization', 'Bearer token-B');
        const missing = await request(app)
            [method]('/api/comparisons/missing')
            .set('Authorization', 'Bearer token-B');
        expect(denied.status).toBe(404);
        expect(denied.body).toEqual(missing.body);
        expect(denied.body.error.code).toBe('COMPARISON_NOT_FOUND');
        expect(db.data('comparisons', saved.comparisonId)).toMatchObject(saved);
    }
);

test.each([
    ['deleted first analysis', 'A', null],
    ['deleting second analysis', 'B', { deleting: true }],
    ['archived first analysis', 'A', { archived: true }],
    ['archived second analysis', 'B', { archivedAt: 'SERVER_TIME' }],
    ['inaccessible second analysis', 'B', { userId: 'different-owner' }],
])(
    'returns comparison metadata for a %s and still allows owner deletion',
    async (_label, id, update) => {
        const saved = await saveComparison();
        const ref = db.collection('products').doc(id);
        if (update) await ref.update(update);
        else await ref.delete();

        const path = `/api/comparisons/${saved.comparisonId}`;
        const unavailableSide = id === 'A' ? 'firstAnalysisId' : 'secondAnalysisId';
        const summary = { ...saved, [unavailableSide]: null, createdAt: null };
        await request(app)
            .get(path)
            .set('Authorization', 'Bearer token-A')
            .expect(200, { data: summary });
        await request(app)
            .get('/api/comparisons')
            .set('Authorization', 'Bearer token-A')
            .expect(200, { data: [summary] });
        if (!update || update.deleting || update.userId) {
            for (const suffix of ['', '/reviews', '/qa-history']) {
                await request(app)
                    .get(`/api/products/${id}${suffix}`)
                    .set('Authorization', 'Bearer token-A')
                    .expect(404);
            }
        }
        expect(db.data('comparisons', saved.comparisonId)).toMatchObject(saved);
        await request(app)
            .delete(path)
            .set('Authorization', 'Bearer token-A')
            .expect(200);
        expect(db.docs('comparisons')).toHaveLength(0);
    }
);

test.each(['get', 'delete'])('%s validates comparison IDs', async (method) => {
    const invalid = await request(app)
        [method]('/api/comparisons/a%2Fb')
        .set('Authorization', 'Bearer token-A');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details).toContainEqual(
        expect.objectContaining({ field: 'comparisonId' })
    );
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
