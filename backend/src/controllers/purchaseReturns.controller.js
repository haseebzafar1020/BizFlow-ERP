// This file records supplier returns and lists purchase return history.
// Purchase routes call these handlers to change inventory and supplier balances.
import pool from '../db/index.js';
import { HttpError, round2, computeStatus, pickMethod, handleError } from '../utils/common.js';

// ---------------------------------------------------------
// POST /api/purchases/:id/returns
// body: items [{ purchase_item_id, quantity }], refund_method, note
//
// - stock goes down (only possible while the goods are still in stock)
// - the purchase total goes down by the returned value (discount is shared)
// - if we already paid more than the new total, the extra comes back
//   from the supplier as a negative supplier payment
// ---------------------------------------------------------
// Read purchase id, returned item quantities, and optional refund details.
// Return the return total and updated purchase; all changes share one transaction.
export async function createPurchaseReturn(req, res) {
  const id = Number(req.params.id);
  const method = pickMethod(req.body.refund_method);
  const note = String(req.body.note || '').trim() || null;
  const reqItems = req.body.items;

  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });
  if (!Array.isArray(reqItems) || reqItems.length === 0) {
    return res.status(400).json({ error: 'items are required' });
  }

  const seen = new Set();
  for (const ri of reqItems) {
    const itemId = Number(ri.purchase_item_id);
    const qty = Number(ri.quantity);
    if (!Number.isInteger(itemId) || !Number.isInteger(qty) || qty <= 0) {
      return res
        .status(400)
        .json({ error: 'Each item needs purchase_item_id and a whole quantity above 0' });
    }
    if (seen.has(itemId)) {
      return res.status(400).json({ error: 'Same item added twice. Merge the quantity' });
    }
    seen.add(itemId);
  }

  const client = await pool.connect();
  try {
    // Keep returned stock, purchase totals, and any refund in one transaction.
    await client.query('BEGIN');

    const r = await client.query('SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
    if (r.rowCount === 0) throw new HttpError(404, 'Purchase not found');
    const pur = r.rows[0];

    if (pur.is_opening || pur.kind === 'opening') {
      throw new HttpError(409, 'An opening balance has no items to return');
    }
    if (pur.status === 'cancelled') {
      throw new HttpError(409, 'A cancelled purchase cannot take a return');
    }

    const itemsRes = await client.query(
      `SELECT it.*, pr.name AS product_name
       FROM purchase_items it
       JOIN products pr ON pr.id = it.product_id
       WHERE it.purchase_id = $1
       ORDER BY it.product_id
       FOR UPDATE OF it`,
      [id]
    );
    const byId = new Map(itemsRes.rows.map((x) => [x.id, x]));

    // Share the bill discount so returned goods use their paid value.
    const subtotal = Number(pur.subtotal);
    const ratio = subtotal > 0 ? (subtotal - Number(pur.discount)) / subtotal : 1;

    const lines = [];
    for (const ri of reqItems) {
      const it = byId.get(Number(ri.purchase_item_id));
      if (!it) {
        throw new HttpError(404, `Item ${ri.purchase_item_id} is not on this purchase`);
      }
      const qty = Number(ri.quantity);
      const canReturn = it.quantity - it.returned_qty;
      if (qty > canReturn) {
        throw new HttpError(
          409,
          `"${it.product_name}": only ${canReturn} can still be returned`
        );
      }
      lines.push({ it, qty, value: round2(Number(it.unit_cost) * qty * ratio) });
    }
    lines.sort((a, b) => a.it.product_id - b.it.product_id);

    // Return the remaining bill total on a full return to avoid rounding residue.
    const returnNow = new Map(lines.map((l) => [l.it.id, l.qty]));
    const leftAfter = itemsRes.rows.reduce(
      (s, it) => s + it.quantity - it.returned_qty - (returnNow.get(it.id) || 0),
      0
    );
    const currentTotal = round2(Number(pur.total));
    let returnTotal = round2(lines.reduce((s, l) => s + l.value, 0));
    if (leftAfter === 0) returnTotal = currentTotal;
    returnTotal = Math.min(returnTotal, currentTotal);

    const newTotal = round2(currentTotal - returnTotal);
    const paidNow = round2(Number(pur.amount_paid));
    const refund = Math.max(0, round2(paidNow - newTotal));
    const newPaid = round2(paidNow - refund);

    const ret = await client.query(
      `INSERT INTO purchase_returns (purchase_id, supplier_id, total, refund_amount, note)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, pur.supplier_id, returnTotal, refund, note]
    );
    const purchaseReturn = ret.rows[0];

    for (const l of lines) {
      // Only accept goods still in this warehouse; sold or moved units cannot be returned.
      const s = await client.query(
        'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2 FOR UPDATE',
        [l.it.product_id, pur.warehouse_id]
      );
      const have = s.rowCount ? s.rows[0].quantity : 0;
      if (have < l.qty) {
        throw new HttpError(
          409,
          `Cannot return ${l.qty} of "${l.it.product_name}": only ${have} in stock (the rest was sold or moved)`
        );
      }

      await client.query(
        `UPDATE stock SET quantity = quantity - $1, updated_at = NOW()
         WHERE product_id = $2 AND warehouse_id = $3`,
        [l.qty, l.it.product_id, pur.warehouse_id]
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
         VALUES ($1, $2, $3, 'purchase_return', $4)`,
        [l.it.product_id, pur.warehouse_id, -l.qty, `Return ${purchaseReturn.return_no} (${pur.purchase_no})`]
      );

      await client.query(
        'UPDATE purchase_items SET returned_qty = returned_qty + $1 WHERE id = $2',
        [l.qty, l.it.id]
      );

      await client.query(
        `INSERT INTO purchase_return_items
           (return_id, purchase_item_id, product_id, quantity, unit_cost, line_total)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [purchaseReturn.id, l.it.id, l.it.product_id, l.qty, l.it.unit_cost, l.value]
      );
    }

    // Record a refund as a negative payment so the supplier ledger nets correctly.
    if (refund > 0) {
      await client.query(
        `INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [pur.supplier_id, id, -refund, method, `Refund for return ${purchaseReturn.return_no}`]
      );
    }

    const updated = await client.query(
      `UPDATE purchases
       SET total = $1, amount_paid = $2, status = $3,
           returned_amount = returned_amount + $4, updated_at = NOW()
       WHERE id = $5 RETURNING *`,
      [newTotal, newPaid, computeStatus(newTotal, newPaid), returnTotal, id]
    );

    // COMMIT saves returned stock, the lower bill total, and any refund together.
    await client.query('COMMIT');
    res.status(201).json({
      return_no: purchaseReturn.return_no,
      return_total: returnTotal,
      refund,
      purchase: { ...updated.rows[0], balance: round2(newTotal - newPaid) },
    });
  } catch (err) {
    // Undo the entire return if stock, payment, or total updates fail.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// GET /api/purchases/:id/returns
// ---------------------------------------------------------
// Read the purchase id and return its return records with their item details.
export async function getPurchaseReturns(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const rets = await pool.query(
      'SELECT * FROM purchase_returns WHERE purchase_id = $1 ORDER BY id',
      [id]
    );
    const items = await pool.query(
      `SELECT ri.*, pr.name AS product_name, pr.sku
       FROM purchase_return_items ri
       JOIN purchase_returns r ON r.id = ri.return_id
       JOIN products pr ON pr.id = ri.product_id
       WHERE r.purchase_id = $1
       ORDER BY ri.id`,
      [id]
    );

    res.json(
      rets.rows.map((r) => ({
        ...r,
        items: items.rows.filter((i) => i.return_id === r.id),
      }))
    );
  } catch (err) {
    handleError(res, err);
  }
}
