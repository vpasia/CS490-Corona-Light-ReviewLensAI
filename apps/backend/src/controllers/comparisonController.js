import {
    createComparison,
    getComparison,
    deleteComparison,
} from '../services/comparisonService.js';

export async function createComparisonController(req, res) {
    const result = await createComparison(req.user.uid, req.body);
    res.status(201).json({ data: result });
}

export async function getComparisonController(req, res) {
    const result = await getComparison(req.user.uid, req.params.comparisonId);
    res.status(200).json({ data: result });
}

export async function deleteComparisonController(req, res) {
    const result = await deleteComparison(
        req.user.uid,
        req.params.comparisonId
    );
    res.status(200).json({ data: result });
}
