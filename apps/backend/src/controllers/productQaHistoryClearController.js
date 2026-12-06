import { clearQaHistory } from '../services/qaHistoryClearService.js';

export async function clearProductQaHistory(req, res) {
    const result = await clearQaHistory(req.user.uid, req.params.productId);
    res.status(200).json({ data: result });
}
