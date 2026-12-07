import { createComparison } from '../services/comparisonService.js';

export async function createComparisonController(req, res) {
    const result = await createComparison(req.user.uid, req.body);
    res.status(201).json({ data: result });
}
