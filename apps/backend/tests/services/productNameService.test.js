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

const { renameProduct } =
    await import('../../src/services/productNameService.js');

const URL_A = 'https://www.amazon.com/dp/B07PRVS98X';
const setup = () =>
    memoryDb({
        products: {
            A: {
                userId: 'a',
                productName: 'Echo Dot',
                amazonUrl: URL_A,
                asin: 'B07PRVS98X',
            },
        },
    });

describe('renameProduct', () => {
    it('changes only the name and records when it changed', async () => {
        const db = setup();

        await expect(
            renameProduct('a', 'A', '  Kitchen speaker  ', db)
        ).resolves.toEqual({ productId: 'A', productName: 'Kitchen speaker' });

        expect(db.data('products', 'A')).toEqual({
            userId: 'a',
            productName: 'Kitchen speaker',
            amazonUrl: URL_A,
            asin: 'B07PRVS98X',
            updatedAt: 'SERVER_TIME',
        });
    });

    it.each([
        ['an empty user id', '', 'A', 'New', 401, 'UNAUTHENTICATED'],
        ['an empty product id', 'a', '', 'New', 400, 'VALIDATION_ERROR'],
        [
            'a product id with a slash',
            'a',
            'x/y',
            'New',
            400,
            'VALIDATION_ERROR',
        ],
        ['a blank name', 'a', 'A', '   ', 400, 'VALIDATION_ERROR'],
        ['a non-string name', 'a', 'A', 42, 400, 'VALIDATION_ERROR'],
        [
            'a name over 200 characters',
            'a',
            'A',
            'x'.repeat(201),
            400,
            'VALIDATION_ERROR',
        ],
    ])(
        'rejects %s and changes nothing',
        async (_case, uid, id, name, status, code) => {
            const db = setup();

            await expect(
                renameProduct(uid, id, name, db)
            ).rejects.toMatchObject({
                status,
                code,
            });
            expect(db.data('products', 'A').productName).toBe('Echo Dot');
        }
    );

    it('returns 404 for another user product and for a missing product', async () => {
        const db = setup();

        for (const [uid, id] of [
            ['b', 'A'],
            ['a', 'missing'],
        ]) {
            await expect(
                renameProduct(uid, id, 'New', db)
            ).rejects.toMatchObject({
                status: 404,
                code: 'PRODUCT_NOT_FOUND',
            });
        }
        expect(db.data('products', 'A').productName).toBe('Echo Dot');
    });
});
