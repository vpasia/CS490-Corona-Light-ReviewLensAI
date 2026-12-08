import { beforeEach, expect, jest, test } from '@jest/globals';
import request from 'supertest';

import { memoryDb } from '../helpers/memoryDb.js';
let db = memoryDb({ products: {} });
let documents = db.maps.get('products');
const verifyIdToken = jest.fn();
const getFirebaseAuth = jest.fn();
const fetchSerpApiReviews = jest.fn();

jest.unstable_mockModule('../../src/config/firebaseAdmin.js', () => ({
    getDb: () => db,
    getFirebaseAuth,
}));
jest.unstable_mockModule('../../src/services/serpApiService.js', () => ({
    fetchSerpApiReviews,
}));

const { default: app } = await import('../../src/app.js');
const productInput = {
    productName: 'Example watch',
    amazonUrl: 'https://www.amazon.com/dp/B012345678',
};

beforeEach(() => {
    db = memoryDb({ products: {} });
    documents = db.maps.get('products');
    verifyIdToken.mockReset();
    getFirebaseAuth.mockReset();
    fetchSerpApiReviews.mockReset();
    getFirebaseAuth.mockReturnValue({ verifyIdToken });
});

test('Q&A history returns only the selected owner’s completed exchanges', async () => {
    db = memoryDb({
        products: { A: { userId: 'user-A' } },
        'products/A/qaExchanges': {
            Q1: {
                userId: 'user-A',
                productId: 'A',
                question: 'How is it?',
                answer: 'Good.',
                outOfScope: false,
                datasetVersion: 'v1',
                createdAt: new Date(),
            },
        },
    });
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));
    const owned = await request(app)
        .get('/api/products/A/qa-history')
        .set('Authorization', 'Bearer token-A');
    expect(owned.status).toBe(200);
    expect(owned.body.data[0]).toMatchObject({
        question: 'How is it?',
        answer: 'Good.',
    });
    const foreign = await request(app)
        .get('/api/products/A/qa-history')
        .set('Authorization', 'Bearer token-B');
    expect(foreign.status).toBe(404);
    const invalidCursor = await request(app).get('/api/products/A/qa-history?cursor[]=bad').set('Authorization', 'Bearer token-A');
    expect(invalidCursor.status).toBe(400);
});

test('Save As creates an owned copy and hides a foreign source', async () => {
    const asin = 'B012345678';
    const now = Date.now();
    db = memoryDb({
        products: {
            A: {
                productId: 'A',
                userId: 'user-A',
                productName: 'Original',
                platform: 'amazon',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
                asin,
            },
        },
        reviewCaches: {
            [asin]: {
                asin,
                version: 'v1',
                reviewCount: 1,
                fetchedAtMs: now,
                expiresAtMs: now + 14 * 24 * 60 * 60 * 1000,
            },
        },
        reviews: {
            R1: { asin, cacheVersion: 'v1', text: 'Example review', rating: 5 },
        },
    });
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));
    const foreign = await request(app)
        .post('/api/products/A/copies')
        .set('Authorization', 'Bearer token-B')
        .send({ name: 'Copy' });
    expect(foreign.status).toBe(404);
    const invalid = await request(app)
        .post('/api/products/A/copies')
        .set('Authorization', 'Bearer token-A')
        .send({ name: '  ' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details[0].field).toBe('name');
    const copied = await request(app)
        .post('/api/products/A/copies')
        .set('Authorization', 'Bearer token-A')
        .send({ name: ' Copy ' });
    expect(copied.status).toBe(201);
    expect(db.data('products', copied.body.data.productId)).toMatchObject({
        userId: 'user-A',
        productName: 'Copy',
    });
});

test('user B cannot retrieve user A target reviews through the authenticated route', async () => {
    const asin = 'B012345678';
    db = memoryDb({
        products: {
            'target-A': {
                productId: 'target-A',
                userId: 'user-A',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
            },
        },
        reviewCaches: {
            [asin]: {
                asin,
                version: 'generation-1',
                fetchedAtMs: Date.now(),
                expiresAtMs: Date.now() + 60_000,
                reviewCount: 1,
            },
        },
        reviews: {
            review1: {
                asin,
                cacheVersion: 'generation-1',
                text: 'Private test fixture',
                rating: 5,
            },
        },
    });
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));

    const foreign = await request(app)
        .get('/api/products/target-A/reviews')
        .set('Authorization', 'Bearer token-B');
    const missing = await request(app)
        .get('/api/products/missing/reviews')
        .set('Authorization', 'Bearer token-B');

    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
    expect(JSON.stringify(foreign.body)).not.toContain('Private test fixture');
    expect(JSON.stringify(foreign.body)).not.toContain('summary');
});

test('user B cannot import reviews or create review records under user A target', async () => {
    const asin = 'B012345678';
    db = memoryDb({
        products: {
            'target-A': {
                productId: 'target-A',
                userId: 'user-A',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
            },
        },
        reviews: {
            existing: {
                asin,
                cacheVersion: 'old',
                text: 'Existing',
                rating: 3,
            },
        },
        reviewCaches: {
            [asin]: { asin, version: 'old', reviewCount: 1 },
        },
        ingestionRuns: {},
    });
    const beforeReviews = db.docs('reviews');
    const beforeCache = db.docs('reviewCaches');
    verifyIdToken.mockResolvedValue({ uid: 'user-B' });

    const response = await request(app)
        .post('/api/products/target-A/import-reviews')
        .set('Authorization', 'Bearer token-B')
        .send({ userId: 'user-A', asin, refresh: true });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PRODUCT_NOT_FOUND');
    expect(fetchSerpApiReviews).not.toHaveBeenCalled();
    expect(db.docs('ingestionRuns')).toHaveLength(0);
    expect(db.docs('reviews')).toEqual(beforeReviews);
    expect(db.docs('reviewCaches')).toEqual(beforeCache);
});

test('owner can read reviews and initiate synchronous import', async () => {
    const asin = 'B012345678';
    const amazonUrl = `https://www.amazon.com/dp/${asin}`;
    db = memoryDb({
        products: {
            'target-A': { productId: 'target-A', userId: 'user-A', amazonUrl },
        },
    });
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    fetchSerpApiReviews.mockResolvedValue([
        { reviewId: 'source-1', text: 'Owner review', rating: 5 },
    ]);

    const imported = await request(app)
        .post('/api/products/target-A/import-reviews')
        .set('Authorization', 'Bearer token-A');
    const reviews = await request(app)
        .get('/api/products/target-A/reviews')
        .set('Authorization', 'Bearer token-A');

    expect(imported.status).toBe(200);
    expect(imported.body.data).toMatchObject({ status: 'succeeded' });
    expect(reviews.status).toBe(200);
    expect(reviews.body.data).toHaveLength(1);
    expect(reviews.body.data[0].text).toBe('Owner review');
    expect(reviews.body.status).toBe('ready');
    expect(reviews.body.summary).toEqual({ reviewCount: 1, averageRating: 5 });
});

test('owner refreshes a fresh dataset and reads the promoted union', async () => {
    const asin = 'B012345678';
    db = memoryDb({
        products: {
            'target-A': {
                userId: 'user-A',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
            },
            'target-B': {
                userId: 'user-B',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
            },
        },
    });
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    fetchSerpApiReviews
        .mockResolvedValueOnce([
            { sourceReviewId: 'R1', text: 'Original', rating: 5 },
            { sourceReviewId: 'R2', text: 'Retained', rating: 3 },
        ])
        .mockResolvedValueOnce([
            { sourceReviewId: 'R1', text: 'Edited', rating: 4 },
            { sourceReviewId: 'R3', text: 'Added', rating: 2 },
        ]);

    const path = '/api/products/target-A';
    const initial = await request(app)
        .post(`${path}/import-reviews`)
        .set('Authorization', 'Bearer token-A');
    expect(initial.status).toBe(200);

    const anonymous = await request(app)
        .post(`${path}/import-reviews`)
        .send({ refresh: true });
    expect(anonymous.status).toBe(401);

    const refreshed = await request(app)
        .post(`${path}/import-reviews`)
        .set('Authorization', 'Bearer token-A')
        .send({ refresh: true });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data).toMatchObject({
        status: 'succeeded',
        reused: false,
        savedCount: 2,
        reviewCount: 3,
    });
    expect(refreshed.body.data.ingestionRunId).not.toBe(
        initial.body.data.ingestionRunId
    );

    const current = await request(app)
        .get(`${path}/reviews`)
        .set('Authorization', 'Bearer token-A');
    expect(current.body.summary).toEqual({ reviewCount: 3, averageRating: 3 });
    expect(current.body.datasetVersion).toBe(refreshed.body.data.ingestionRunId);
    expect(current.body.data.map(({ text }) => text).sort()).toEqual([
        'Added',
        'Edited',
        'Retained',
    ]);

    verifyIdToken.mockResolvedValue({ uid: 'user-B' });
    const other = await request(app)
        .get('/api/products/target-B/reviews')
        .set('Authorization', 'Bearer token-B');
    expect(other.body.data.map(({ text }) => text).sort()).toEqual([
        'Original',
        'Retained',
    ]);
    expect(fetchSerpApiReviews).toHaveBeenCalledTimes(2);
});

test('review route distinguishes expired from never imported data', async () => {
    const asin = 'B012345678';
    const fetchedAtMs = Date.now() - 15 * 24 * 60 * 60 * 1000;
    db = memoryDb({
        products: {
            A: {
                userId: 'user-A',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
            },
        },
        reviewCaches: {
            [asin]: {
                version: 'v1',
                reviewCount: 1,
                fetchedAtMs,
                expiresAtMs: fetchedAtMs + 14 * 24 * 60 * 60 * 1000,
            },
        },
    });
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    const expired = await request(app)
        .get('/api/products/A/reviews')
        .set('Authorization', 'Bearer token-A');
    expect(expired.status).toBe(200);
    expect(expired.body).toEqual({
        data: [],
        status: 'expired',
        summary: null,
        datasetVersion: 'v1',
    });
    await db.collection('reviewCaches').doc(asin).delete();
    const initial = await request(app)
        .get('/api/products/A/reviews')
        .set('Authorization', 'Bearer token-A');
    expect(initial.body).toEqual({
        data: [],
        status: 'notImported',
        summary: null,
        datasetVersion: null,
    });
});

test('review route rejects invalid identity and incomplete saved data', async () => {
    const asin = 'B012345678';
    const now = Date.now();
    db = memoryDb({
        products: {
            A: {
                userId: 'user-A',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
            },
        },
        reviewCaches: {
            [asin]: {
                version: 'v1',
                reviewCount: 2,
                fetchedAtMs: now,
                expiresAtMs: now + 14 * 24 * 60 * 60 * 1000,
            },
        },
        reviews: {
            R1: { asin, cacheVersion: 'v1', text: 'Only one', rating: 3 },
        },
    });
    const missingToken = await request(app).get('/api/products/A/reviews');
    expect(missingToken.status).toBe(401);
    verifyIdToken.mockRejectedValueOnce(new Error('bad token'));
    const invalidToken = await request(app)
        .get('/api/products/A/reviews')
        .set('Authorization', 'Bearer invalid');
    expect(invalidToken.status).toBe(401);
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    const malformedId = await request(app)
        .get('/api/products/bad%2Fid/reviews')
        .set('Authorization', 'Bearer token-A');
    expect(malformedId.status).toBe(400);
    expect(malformedId.body.error.code).toBe('VALIDATION_ERROR');
    const incomplete = await request(app)
        .get('/api/products/A/reviews')
        .set('Authorization', 'Bearer token-A');
    expect(incomplete.status).toBe(503);
    expect(incomplete.body.error.code).toBe('REVIEW_CACHE_INCOMPLETE');
    expect(incomplete.body.summary).toBeUndefined();
});

test('review route treats damaged cache metadata as an error, not expiry', async () => {
    const asin = 'B012345678';
    db = memoryDb({
        products: {
            A: {
                userId: 'user-A',
                amazonUrl: `https://www.amazon.com/dp/${asin}`,
            },
        },
        reviewCaches: {
            [asin]: { version: 'v1', reviewCount: 1, deleting: true },
        },
    });
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    const response = await request(app)
        .get('/api/products/A/reviews')
        .set('Authorization', 'Bearer token-A');
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('REVIEW_CACHE_UNAVAILABLE');
    expect(response.body.summary).toBeUndefined();
});

test('owner can list and retrieve only their target ingestion runs', async () => {
    db = memoryDb({
        products: {
            'target-A': { productId: 'target-A', userId: 'user-A' },
            'target-B': { productId: 'target-B', userId: 'user-B' },
        },
        ingestionRuns: {
            'run-A': {
                ingestionRunId: 'run-A',
                userId: 'user-A',
                productId: 'target-A',
                status: 'succeeded',
            },
            'run-B': {
                ingestionRunId: 'run-B',
                userId: 'user-B',
                productId: 'target-B',
                status: 'succeeded',
            },
        },
    });
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));

    const list = await request(app)
        .get('/api/products/target-A/ingestion-runs')
        .set('Authorization', 'Bearer token-A');
    const detail = await request(app)
        .get('/api/products/target-A/ingestion-runs/run-A')
        .set('Authorization', 'Bearer token-A');
    const foreign = await request(app)
        .get('/api/products/target-A/ingestion-runs/run-A')
        .set('Authorization', 'Bearer token-B');

    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].ingestionRunId).toBe('run-A');
    expect(list.body.count).toBe(1);
    expect(detail.status).toBe(200);
    expect(detail.body.data.userId).toBe('user-A');
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe('PRODUCT_NOT_FOUND');
});

test('ingestion-run routes reject malformed identifiers', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    const badTarget = await request(app)
        .get('/api/products/bad%2Fid/ingestion-runs')
        .set('Authorization', 'Bearer token-A');
    const badRun = await request(app)
        .get('/api/products/target-A/ingestion-runs/bad%2Fid')
        .set('Authorization', 'Bearer token-A');

    expect(badTarget.status).toBe(400);
    expect(badTarget.body.error.code).toBe('VALIDATION_ERROR');
    expect(badRun.status).toBe(400);
    expect(badRun.body.error.code).toBe('VALIDATION_ERROR');
});

test('creates one product owned by the verified user', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });

    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer token-A')
        .send(productInput);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ data: { productId: 'auto-1' } });
    expect(documents.size).toBe(1);
    expect(documents.get('auto-1')).toMatchObject({
        productId: 'auto-1',
        userId: 'user-A',
        asin: 'B012345678',
        ...productInput,
    });
    expect(verifyIdToken).toHaveBeenCalledWith('token-A');
});

test('owner can read a target while another user gets the same 404 as a missing ID', async () => {
    documents.set('target-A', { productId: 'target-A', userId: 'user-A' });
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));

    const owner = await request(app)
        .get('/api/products/target-A')
        .set('Authorization', 'Bearer token-A');
    const foreign = await request(app)
        .get('/api/products/target-A')
        .set('Authorization', 'Bearer token-B');
    const missing = await request(app)
        .get('/api/products/missing')
        .set('Authorization', 'Bearer token-B');

    expect(owner.status).toBe(200);
    expect(owner.body.data).toMatchObject({ productId: 'target-A' });
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
});

test('foreign delete cannot change a target, review, or ingestion run', async () => {
    const target = {
        productId: 'target-A',
        userId: 'user-A',
        asin: 'B012345678',
        amazonUrl: productInput.amazonUrl,
    };
    documents.set('target-A', target);
    db.maps.set('reviews', new Map([['review-1', { asin: target.asin }]]));
    db.maps.set(
        'ingestionRuns',
        new Map([['run-1', { userId: 'user-A', productId: 'target-A' }]])
    );
    verifyIdToken.mockResolvedValue({ uid: 'user-B' });

    const foreign = await request(app)
        .delete('/api/products/target-A')
        .set('Authorization', 'Bearer token-B');
    const missing = await request(app)
        .delete('/api/products/missing')
        .set('Authorization', 'Bearer token-B');

    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
    expect(documents.get('target-A')).toEqual(target);
    expect(db.docs('reviews')).toHaveLength(1);
    expect(db.docs('ingestionRuns')).toHaveLength(1);
});

test('owner delete keeps shared reviews while another target references the ASIN', async () => {
    const asin = 'B012345678';
    documents.set('target-A', {
        productId: 'target-A',
        userId: 'user-A',
        asin,
        amazonUrl: productInput.amazonUrl,
    });
    documents.set('target-B', {
        productId: 'target-B',
        userId: 'user-B',
        asin,
        amazonUrl: productInput.amazonUrl,
    });
    db.maps.set('reviews', new Map([['review-1', { asin }]]));
    db.maps.set(
        'ingestionRuns',
        new Map([
            ['run-A', { userId: 'user-A', productId: 'target-A' }],
            ['run-B', { userId: 'user-B', productId: 'target-B' }],
        ])
    );
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });

    const response = await request(app)
        .delete('/api/products/target-A')
        .set('Authorization', 'Bearer token-A');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { productId: 'target-A' } });
    expect(documents.has('target-A')).toBe(false);
    expect(documents.has('target-B')).toBe(true);
    expect(db.docs('reviews')).toHaveLength(1);
    expect(db.data('ingestionRuns', 'run-A')).toBeUndefined();
    expect(db.data('ingestionRuns', 'run-B')).toBeDefined();
});

test('GET hides a deleting target and DELETE can retry its cleanup', async () => {
    documents.set('target-A', {
        productId: 'target-A',
        userId: 'user-A',
        asin: 'B012345678',
        amazonUrl: productInput.amazonUrl,
        deleting: true,
    });
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });

    const read = await request(app)
        .get('/api/products/target-A')
        .set('Authorization', 'Bearer token-A');
    const deletion = await request(app)
        .delete('/api/products/target-A')
        .set('Authorization', 'Bearer token-A');

    expect(read.status).toBe(404);
    expect(deletion.status).toBe(200);
    expect(documents.has('target-A')).toBe(false);
});

test('owner delete rejects an active import and keeps the target', async () => {
    documents.set('target-A', {
        productId: 'target-A',
        userId: 'user-A',
        asin: 'B012345678',
        amazonUrl: productInput.amazonUrl,
        activeIngestionRunId: 'run-A',
        ingestionLockUntil: Date.now() + 60_000,
    });
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });

    const response = await request(app)
        .delete('/api/products/target-A')
        .set('Authorization', 'Bearer token-A');

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INGESTION_IN_PROGRESS');
    expect(documents.get('target-A').deleting).toBeUndefined();
});

test.each(['get', 'delete'])(
    '%s requires a valid bearer token',
    async (method) => {
        const missing = await request(app)[method]('/api/products/target-A');
        verifyIdToken.mockRejectedValue(new Error('invalid token'));
        const invalid = await request(app)
            [method]('/api/products/target-A')
            .set('Authorization', 'Bearer invalid');
        expect(missing.status).toBe(401);
        expect(invalid.status).toBe(401);
        expect(invalid.body.error.code).toBe('UNAUTHENTICATED');
    }
);

test.each(['get', 'delete'])(
    '%s rejects a decoded product ID containing a slash',
    async (method) => {
        verifyIdToken.mockResolvedValue({ uid: 'user-A' });
        const response = await request(app)
            [method]('/api/products/target%2FA')
            .set('Authorization', 'Bearer token-A');
        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
);

test('ignores a forged userId and saves the verified user B as owner', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'user-B' });

    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer token-B')
        .send({ ...productInput, userId: 'user-A' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ data: { productId: 'auto-1' } });
    expect(documents.size).toBe(1);
    expect(documents.get('auto-1').userId).toBe('user-B');
    expect(verifyIdToken).toHaveBeenCalledWith('token-B');
});

test.each([
    ['productName', { amazonUrl: productInput.amazonUrl }],
    ['amazonUrl', { productName: productInput.productName }],
])(
    'rejects missing %s with a field error and no write',
    async (field, body) => {
        verifyIdToken.mockResolvedValue({ uid: 'user-A' });

        const response = await request(app)
            .post('/api/products')
            .set('Authorization', 'Bearer token-A')
            .send(body);

        expect(response.status).toBe(400);
        expect(response.body.error).toMatchObject({
            code: 'VALIDATION_ERROR',
            details: [{ field, message: expect.any(String) }],
        });
        expect(documents.size).toBe(0);
    }
);

test('rejects a missing token before writing a product', async () => {
    const response = await request(app)
        .post('/api/products')
        .send(productInput);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
        error: {
            code: 'UNAUTHENTICATED',
            message: expect.any(String),
            details: [],
        },
    });
    expect(documents.size).toBe(0);
    expect(verifyIdToken).not.toHaveBeenCalled();
});

test('rejects an invalid token without exposing product data', async () => {
    verifyIdToken.mockRejectedValue(
        new Error('private token verification detail')
    );

    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer invalid-token')
        .send(productInput);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
        error: {
            code: 'UNAUTHENTICATED',
            message: expect.any(String),
            details: [],
        },
    });
    expect(JSON.stringify(response.body)).not.toContain(
        'private token verification detail'
    );
    expect(documents.size).toBe(0);
    expect(verifyIdToken).toHaveBeenCalledWith('invalid-token');
});

test.each([undefined, '', ' '])(
    'rejects verified claims without a usable uid (%s)',
    async (uid) => {
        verifyIdToken.mockResolvedValue({ uid });

        const response = await request(app)
            .post('/api/products')
            .set('Authorization', 'Bearer token-without-uid')
            .send(productInput);

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: {
                code: 'UNAUTHENTICATED',
                message: expect.any(String),
                details: [],
            },
        });
        expect(documents.size).toBe(0);
    }
);

test('returns a safe 400 for malformed JSON without writing a product', async () => {
    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer token-A')
        .set('Content-Type', 'application/json')
        .send('{invalid-json');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
        error: {
            code: 'VALIDATION_ERROR',
            message: expect.any(String),
            details: [],
        },
    });
    expect(documents.size).toBe(0);
});

test('returns a safe 413 for oversized JSON without writing a product', async () => {
    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer token-A')
        .send({
            productName: 'x'.repeat(110_000),
            amazonUrl: productInput.amazonUrl,
        });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
        error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: expect.any(String),
            details: [],
        },
    });
    expect(documents.size).toBe(0);
});

test('returns a safe 500 when Firebase Admin setup fails', async () => {
    getFirebaseAuth.mockImplementation(() => {
        throw new Error('Missing Firebase Admin configuration.');
    });

    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer token-A')
        .send(productInput);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
        error: {
            code: 'INTERNAL_ERROR',
            message: 'An unexpected error occurred.',
            details: [],
        },
    });
    expect(documents.size).toBe(0);
    expect(verifyIdToken).not.toHaveBeenCalled();
});

test.each([
    ['blank name', { productName: '   ' }, 'productName'],
    ['non-string name', { productName: 42 }, 'productName'],
    [
        'name over 200 characters',
        { productName: 'a'.repeat(201) },
        'productName',
    ],
    ['non-string URL', { amazonUrl: 42 }, 'amazonUrl'],
    ['malformed URL', { amazonUrl: 'not a URL' }, 'amazonUrl'],
    ['bare ASIN', { amazonUrl: 'B0ABCDEF12' }, 'amazonUrl'],
    [
        'another store',
        { amazonUrl: 'https://www.ebay.com/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
    [
        'lookalike host',
        { amazonUrl: 'https://amazon.com.evil.example/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
    [
        'HTTP scheme',
        { amazonUrl: 'http://www.amazon.com/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
    [
        'regional Amazon domain',
        { amazonUrl: 'https://www.amazon.co.uk/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
    [
        'Amazon subdomain',
        { amazonUrl: 'https://smile.amazon.com/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
    [
        'URL credentials',
        { amazonUrl: 'https://user:pass@www.amazon.com/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
    [
        'nonstandard port',
        { amazonUrl: 'https://www.amazon.com:8443/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
    [
        'Amazon search page',
        { amazonUrl: 'https://www.amazon.com/s?k=watch' },
        'amazonUrl',
    ],
    [
        'short ASIN',
        { amazonUrl: 'https://www.amazon.com/dp/B0ABC' },
        'amazonUrl',
    ],
    [
        'long ASIN',
        { amazonUrl: 'https://www.amazon.com/dp/B0ABCDEF123' },
        'amazonUrl',
    ],
    [
        'punctuated ASIN',
        { amazonUrl: 'https://www.amazon.com/gp/product/B0ABCDE-12' },
        'amazonUrl',
    ],
    [
        'non-web protocol',
        { amazonUrl: 'ftp://www.amazon.com/dp/B0ABCDEF12' },
        'amazonUrl',
    ],
])('rejects %s before writing', async (_case, override, field) => {
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer token-A')
        .send({ ...productInput, ...override });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field, message: expect.any(String) }],
    });
    expect(response.body.error.details[0].message.length).toBeGreaterThan(0);
    expect(documents.size).toBe(0);
});

test('returns one detail for each invalid field', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'user-A' });
    const response = await request(app)
        .post('/api/products')
        .set('Authorization', 'Bearer token-A')
        .send({ productName: ' ', amazonUrl: 'no link' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [
            { field: 'productName', message: expect.any(String) },
            { field: 'amazonUrl', message: expect.any(String) },
        ],
    });
    expect(documents.size).toBe(0);
});

test.each(['\n', '\r', '\t'])(
    'rejects a product URL containing an embedded control character (%j)',
    async (character) => {
        verifyIdToken.mockResolvedValue({ uid: 'user-A' });
        const response = await request(app)
            .post('/api/products')
            .set('Authorization', 'Bearer token-A')
            .send({
                ...productInput,
                amazonUrl: `https://www.ama${character}zon.com/dp/B0ABCDEF12`,
            });

        expect(response.status).toBe(400);
        expect(response.body.error).toMatchObject({
            code: 'VALIDATION_ERROR',
            details: [{ field: 'amazonUrl', message: expect.any(String) }],
        });
        expect(documents.size).toBe(0);
    }
);

test.each([0, 1, 9, 10, 13, 31, 127])(
    'rejects boundary ASCII control characters in product URLs (code %i)',
    async (code) => {
        verifyIdToken.mockResolvedValue({ uid: 'user-A' });
        const character = String.fromCharCode(code);
        const response = await request(app)
            .post('/api/products')
            .set('Authorization', 'Bearer token-A')
            .send({
                ...productInput,
                amazonUrl: `${character}https://amazon.com/dp/B0ABCDEF12${character}`,
            });

        expect(response.status).toBe(400);
        expect(response.body.error).toMatchObject({
            code: 'VALIDATION_ERROR',
            details: [{ field: 'amazonUrl', message: expect.any(String) }],
        });
        expect(documents.size).toBe(0);
    }
);

test.each([
    ['an amazon.com /dp/ link', 'https://amazon.com/dp/B0ABCDEF12'],
    [
        'a /dp/ link with tracking',
        'https://www.amazon.com/Echo/dp/B0ABCDEF12/ref=abc?tag=example',
    ],
    ['a /gp/product/ link', 'https://amazon.com/gp/product/B0ABCDEF12'],
    [
        'a URL converted from a bare ASIN by S1-015',
        'https://www.amazon.com/dp/B0ABCDEF12',
    ],
])(
    'creates one product from %s with trimmed fields and verified ownership',
    async (_case, url) => {
        verifyIdToken.mockResolvedValue({ uid: 'user-B' });
        const response = await request(app)
            .post('/api/products')
            .set('Authorization', 'Bearer token-B')
            .send({
                productName: '  Example watch  ',
                amazonUrl: `  ${url}  `,
                userId: 'user-A',
            });

        expect(response.status).toBe(201);
        expect(response.body).toEqual({ data: { productId: 'auto-1' } });
        expect(documents.size).toBe(1);
        expect(documents.get('auto-1')).toMatchObject({
            productId: 'auto-1',
            userId: 'user-B',
            productName: 'Example watch',
            amazonUrl: url,
        });
    }
);
