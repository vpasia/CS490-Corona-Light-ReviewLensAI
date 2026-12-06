import { describe, expect, it, jest } from '@jest/globals';
import { memoryDb } from '../helpers/memoryDb.js';
import { Timestamp } from 'firebase-admin/firestore';

jest.unstable_mockModule('../../src/config/firebaseAdmin.js', () => ({
    getDb: () => {
        throw new Error('Unexpected live access');
    },
}));
const { listQaHistory, saveQaExchange } =
    await import('../../src/services/qaHistoryService.js');

describe('owned Q&A history', () => {
    it('paginates without dropping exchanges that share a timestamp', async () => {
        const db = memoryDb({ products: { A: { userId: 'a' } } });
        for (let index = 0; index < 101; index++) {
            await db
                .collection('products/A/qaExchanges')
                .doc(`q${String(index).padStart(3, '0')}`)
                .set({
                    userId: 'a',
                    productId: 'A',
                    question: `Q${index}`,
                    answer: 'A',
                    datasetVersion: 'v1',
                    createdAt: new Date('2026-01-01T00:00:00Z'),
                });
        }
        const first = await listQaHistory('a', 'A', db);
        const second = await listQaHistory('a', 'A', db, first.nextCursor);
        expect(first.data).toHaveLength(100);
        expect(second.data).toHaveLength(1);
        expect(second.data[0].question).toBe('Q100');
    });
    it('stores completed exchanges and restores them only for their owner and analysis', async () => {
        const db = memoryDb({
            products: { A: { userId: 'a' }, B: { userId: 'b' } },
        });
        await saveQaExchange(
            'a',
            'A',
            {
                question: 'Q1',
                answer: 'A1',
                outOfScope: false,
                datasetVersion: 'v1',
            },
            db
        );
        await saveQaExchange(
            'a',
            'A',
            {
                question: 'Q2',
                answer: 'A2',
                outOfScope: true,
                datasetVersion: 'v1',
            },
            db
        );
        const history = await listQaHistory('a', 'A', db);
        expect(
            (
                await db
                    .collection('products/A/qaExchanges')
                    .orderBy('createdAt')
                    .get()
            ).docs
        ).toHaveLength(2);
        expect(
            history.data.map(({ question, answer }) => [question, answer])
        ).toEqual([
            ['Q1', 'A1'],
            ['Q2', 'A2'],
        ]);
        expect(history.data[1]).toMatchObject({
            outOfScope: true,
            datasetVersion: 'v1',
        });
        await expect(listQaHistory('b', 'A', db)).rejects.toMatchObject({
            code: 'PRODUCT_NOT_FOUND',
        });
        await expect(
            saveQaExchange(
                'a',
                'B',
                { question: 'Q', answer: 'A', datasetVersion: 'v' },
                db
            )
        ).rejects.toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
        expect(db.docs('products/A/qaExchanges')).toHaveLength(2);
    });
    it('orders Firestore timestamps and ignores malformed exchanges', async () => {
        const db = memoryDb({ products: { A: { userId: 'a' } } });
        await db
            .collection('products/A/qaExchanges')
            .doc('z')
            .set({
                userId: 'a',
                productId: 'A',
                question: 'Earlier',
                answer: 'A',
                datasetVersion: 'v1',
                createdAt: Timestamp.fromDate(new Date('2026-01-01')),
            });
        await db
            .collection('products/A/qaExchanges')
            .doc('a')
            .set({
                userId: 'a',
                productId: 'A',
                question: 'Later',
                answer: 'B',
                datasetVersion: 'v1',
                createdAt: Timestamp.fromDate(new Date('2026-01-02')),
            });
        await db
            .collection('products/A/qaExchanges')
            .doc('bad')
            .set({ userId: 'a', productId: 'A', question: 'Broken' });
        expect(
            (await listQaHistory('a', 'A', db)).data.map(
                ({ question }) => question
            )
        ).toEqual(['Earlier', 'Later']);
    });

    it('restores saved evidence and gives older entries empty evidence (S3-013, S3-014)', async () => {
        const db = memoryDb({ products: { A: { userId: 'a' } } });
        await db
            .collection('products/A/qaExchanges')
            .doc('old')
            .set({
                userId: 'a',
                productId: 'A',
                question: 'Old question',
                answer: 'Old answer',
                datasetVersion: 'v1',
                createdAt: new Date('2026-01-01T00:00:00Z'),
            });
        await saveQaExchange(
            'a',
            'A',
            {
                question: 'New question',
                answer: 'New answer',
                datasetVersion: 'v1',
                evidence: [
                    {
                        reviewId: 'r1',
                        rating: 4,
                        theme: 'Battery',
                        excerpt: 'lasts all day',
                    },
                    { reviewId: 42, excerpt: 'not a real ID' },
                ],
                matchingReviewIds: ['r1', 'r2', null],
            },
            db
        );

        const history = (await listQaHistory('a', 'A', db)).data;

        expect(history[0]).toMatchObject({
            question: 'Old question',
            evidence: [],
            matchingReviewIds: [],
        });
        expect(history[1]).toMatchObject({
            question: 'New question',
            evidence: [
                {
                    reviewId: 'r1',
                    rating: 4,
                    theme: 'Battery',
                    excerpt: 'lasts all day',
                },
            ],
            matchingReviewIds: ['r1', 'r2'],
        });
    });
});
