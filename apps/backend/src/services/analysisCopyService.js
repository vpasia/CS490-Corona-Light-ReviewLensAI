import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '../config/firebaseAdmin.js';
import { AppError } from '../utils/AppError.js';
import { getOwnedProduct } from './ownership.js';
import { productAsin } from './reviewCache.js';
import {
    ensurePrivateDataset,
    getPrivateSnapshot,
    stageAnalysisDataset,
    deleteAnalysisDataset,
} from './analysisDatasetService.js';

export async function copyAnalysis(uid, sourceProductId, name, db = getDb()) {
    await getOwnedProduct(uid, sourceProductId, db);
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 200)
        throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Enter a name of 200 characters or fewer.',
            [
                {
                    field: 'name',
                    message: 'Enter a name of 200 characters or fewer.',
                },
            ]
        );
    await ensurePrivateDataset(uid, sourceProductId, db);
    const pinned = await getPrivateSnapshot(uid, sourceProductId, db);
    const sourceVersion = pinned.metadata.version;
    const copyRef = db.collection('products').doc();
    const version = await stageAnalysisDataset(
        db,
        copyRef.id,
        uid,
        pinned.reviews
    );
    try {
        await db.runTransaction(async (tx) => {
            const latest = (
                await tx.get(db.collection('products').doc(sourceProductId))
            ).data();
            if (
                latest?.userId !== uid ||
                latest.deleting ||
                latest.privateDataset?.version !== sourceVersion ||
                latest.privateDataset.expiresAtMs <= Date.now()
            )
                throw new AppError(
                    409,
                    'REVIEW_DATASET_CHANGED',
                    'Review data changed. Please try again.'
                );
            tx.set(copyRef, {
                productId: copyRef.id,
                userId: uid,
                asin: productAsin(pinned.source),
                amazonUrl: pinned.source.amazonUrl,
                platform: pinned.source.platform,
                productName: name.trim(),
                privateDataset: {
                    ...pinned.metadata,
                    version,
                    reviewCount: pinned.reviews.length,
                },
                createdAt: FieldValue.serverTimestamp(),
            });
        });
    } catch (error) {
        const published = (await copyRef.get()).data();
        if (
            published?.userId === uid &&
            published.privateDataset?.version === version
        )
            return { productId: copyRef.id };
        await deleteAnalysisDataset(db, copyRef.id, version);
        throw error;
    }
    return { productId: copyRef.id };
}
