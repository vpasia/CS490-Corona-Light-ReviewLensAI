import { beforeEach, expect, jest, test } from '@jest/globals';
import request from 'supertest';
import { memoryDb } from '../helpers/memoryDb.js';

let db;
const verifyIdToken = jest.fn();
jest.unstable_mockModule('../../src/config/firebaseAdmin.js', () => ({
    getDb: () => db,
    getFirebaseAuth: () => ({ verifyIdToken }),
}));

const { default: app } = await import('../../src/app.js');

function fakeTimestamp(iso) {
    const date = new Date(iso);
    return { toDate: () => date, toMillis: () => date.getTime() };
}

function comparison(id, userId, createdAt) {
    return {
        comparisonId: id,
        userId,
        name: `Comparison ${id}`,
        firstAnalysisId: 'A',
        secondAnalysisId: 'B',
        createdAt: fakeTimestamp(createdAt),
    };
}

beforeEach(() => {
    db = memoryDb({
        products: { A: { userId: 'user-A' }, B: { userId: 'user-A' } },
        comparisons: {
            OLD: comparison('OLD', 'user-A', '2026-01-01T00:00:00.000Z'),
            NEW: comparison('NEW', 'user-A', '2026-03-01T00:00:00.000Z'),
            FOREIGN: comparison(
                'FOREIGN',
                'user-B',
                '2026-02-01T00:00:00.000Z'
            ),
        },
    });
    verifyIdToken.mockReset();
    verifyIdToken.mockImplementation(async (token) => ({
        uid: token === 'token-A' ? 'user-A' : 'user-B',
    }));
});

test('GET /api/comparisons lists only my comparisons, newest first', async () => {
    const response = await request(app)
        .get('/api/comparisons')
        .set('Authorization', 'Bearer token-A');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
        data: [
            {
                comparisonId: 'NEW',
                name: 'Comparison NEW',
                firstAnalysisId: 'A',
                secondAnalysisId: 'B',
                createdAt: '2026-03-01T00:00:00.000Z',
            },
            {
                comparisonId: 'OLD',
                name: 'Comparison OLD',
                firstAnalysisId: 'A',
                secondAnalysisId: 'B',
                createdAt: '2026-01-01T00:00:00.000Z',
            },
        ],
    });
    expect(JSON.stringify(response.body)).not.toContain('userId');
});

test('GET /api/comparisons returns an empty list when I have none', async () => {
    db = memoryDb({});
    const response = await request(app)
        .get('/api/comparisons')
        .set('Authorization', 'Bearer token-A');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [] });
});

test('GET /api/comparisons/:comparisonId returns my comparison', async () => {
    const response = await request(app)
        .get('/api/comparisons/NEW')
        .set('Authorization', 'Bearer token-A');
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
        comparisonId: 'NEW',
        name: 'Comparison NEW',
        firstAnalysisId: 'A',
        secondAnalysisId: 'B',
        createdAt: '2026-03-01T00:00:00.000Z',
    });
});

test.each(['FOREIGN', 'MISSING'])(
    'GET /api/comparisons/%s hides comparisons I do not own as 404',
    async (id) => {
        const response = await request(app)
            .get(`/api/comparisons/${id}`)
            .set('Authorization', 'Bearer token-A');
        expect(response.status).toBe(404);
        expect(response.body.error.code).toBe('COMPARISON_NOT_FOUND');
    }
);

test.each(['__reserved__', '..', '%20'])(
    'GET /api/comparisons/%s rejects an invalid ID',
    async (id) => {
        const response = await request(app)
            .get(`/api/comparisons/${id}`)
            .set('Authorization', 'Bearer token-A');
        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
);

test.each(['/api/comparisons', '/api/comparisons/NEW'])(
    'GET %s requires authentication',
    async (path) => {
        const response = await request(app).get(path);
        expect(response.status).toBe(401);
    }
);
