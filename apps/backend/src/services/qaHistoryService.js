import { getDb } from '../config/firebaseAdmin.js';
import { AppError } from '../utils/AppError.js';
import { getOwnedProduct, requireOwner } from './ownership.js';

const PAGE_SIZE = 100;

function cleanEvidence(value) {
    if (!Array.isArray(value)) return [];
    return value
        .filter(
            (item) =>
                typeof item?.reviewId === 'string' &&
                typeof item?.excerpt === 'string'
        )
        .map((item) => ({
            reviewId: item.reviewId,
            rating: typeof item.rating === 'number' ? item.rating : null,
            theme: typeof item.theme === 'string' ? item.theme : '',
            excerpt: item.excerpt,
        }));
}

function cleanReviewIds(value) {
    return Array.isArray(value)
        ? value.filter((reviewId) => typeof reviewId === 'string')
        : [];
}

function asExchange(snapshot) {
    const data = snapshot.data();
    return {
        exchangeId: snapshot.id,
        question: data.question,
        answer: data.answer,
        outOfScope: data.outOfScope === true,
        datasetVersion: data.datasetVersion,
        evidence: cleanEvidence(data.evidence),
        matchingReviewIds: cleanReviewIds(data.matchingReviewIds),
        createdAt:
            data.createdAt.toDate?.().toISOString() ??
            new Date(data.createdAt).toISOString(),
    };
}

function isValidExchange(snapshot, uid, productId) {
    const data = snapshot.data();
    return (
        data.userId === uid &&
        data.productId === productId &&
        typeof data.question === 'string' &&
        typeof data.answer === 'string' &&
        typeof data.datasetVersion === 'string' &&
        (typeof data.createdAt?.toISOString === 'function' ||
            typeof data.createdAt?.toDate === 'function')
    );
}

export async function listQaHistory(
    uid,
    productId,
    db = getDb(),
    cursor = null
) {
    await getOwnedProduct(uid, productId, db);
    const collection = db.collection(`products/${productId}/qaExchanges`);
    let query = collection.orderBy('createdAt');
    if (cursor) {
        const previous = await collection.doc(cursor).get();
        if (!previous.exists || !isValidExchange(previous, uid, productId))
            throw new AppError(
                400,
                'VALIDATION_ERROR',
                'Invalid history cursor.'
            );
        query = query.startAfter(previous);
    }
    const snapshot = await query.limit(PAGE_SIZE + 1).get();
    const page = snapshot.docs.slice(0, PAGE_SIZE);
    const data = page
        .filter((doc) => isValidExchange(doc, uid, productId))
        .map(asExchange);
    return {
        data,
        count: data.length,
        nextCursor: snapshot.docs.length > PAGE_SIZE ? page.at(-1).id : null,
    };
}

export async function saveQaExchange(uid, productId, exchange, db = getDb()) {
    if (
        typeof exchange?.question !== 'string' ||
        !exchange.question.trim() ||
        typeof exchange?.answer !== 'string' ||
        !exchange.answer.trim() ||
        typeof exchange?.datasetVersion !== 'string' ||
        !exchange.datasetVersion
    ) {
        throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Invalid question or answer.'
        );
    }
    const ref = db.collection(`products/${productId}/qaExchanges`).doc();
    const createdAt = new Date();
    const evidence = cleanEvidence(exchange.evidence);
    const matchingReviewIds = cleanReviewIds(exchange.matchingReviewIds);
    await db.runTransaction(async (tx) => {
        requireOwner(
            await tx.get(db.collection('products').doc(productId)),
            uid
        );
        tx.set(ref, {
            userId: uid,
            productId,
            question: exchange.question,
            answer: exchange.answer,
            outOfScope: exchange.outOfScope === true,
            datasetVersion: exchange.datasetVersion,
            evidence,
            matchingReviewIds,
            createdAt,
        });
    });
    return {
        exchangeId: ref.id,
        question: exchange.question,
        answer: exchange.answer,
        outOfScope: exchange.outOfScope === true,
        datasetVersion: exchange.datasetVersion,
        evidence,
        matchingReviewIds,
        createdAt: createdAt.toISOString(),
    };
}
