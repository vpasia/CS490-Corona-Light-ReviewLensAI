import {
    createComparison,
    deleteComparison,
    getComparison,
    listComparisons,
} from '../services/comparisonService.js';

export async function createComparisonController(req, res) {
    const result = await createComparison(req.user.uid, req.body);
    res.status(201).json({ data: result });
}

export async function listComparisonsController(req, res) {
    const comparisons = await listComparisons(req.user.uid);
    res.json({ data: comparisons });
}

export async function getComparisonController(req, res) {
    const comparison = await getComparison(
        req.user.uid,
        req.params.comparisonId
    );
    res.json({ data: comparison });
}

export async function deleteComparisonController(req, res) {
    const result = await deleteComparison(req.user.uid, req.params.comparisonId);
    res.json({ data: result });
}
