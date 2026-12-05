import { renameProduct } from '../services/productNameService.js';

export async function renameProductName(req, res) {
    const product = await renameProduct(
        req.user.uid,
        req.params.productId,
        req.body.productName
    );
    res.status(200).json({ data: product });
}
