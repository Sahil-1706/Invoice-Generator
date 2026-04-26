const express = require('express');
const auth = require('../middleware/auth');
const Invoice = require('../models/Invoice');
const { buildInvoicePdf } = require('../services/pdfService');

const router = express.Router();

router.use(auth);

router.get('/', async (req, res) => {
  const invoices = await Invoice.find({ user: req.user.id })
    .sort({ createdAt: -1 })
    .select('invoiceNumber clientName total currency createdAt updatedAt');

  res.json({ invoices });
});

router.post('/', async (req, res) => {
  try {
    const invoiceData = normalizeInvoice(req.body);
    const pdfBuffer = await buildInvoicePdf(invoiceData);

    const invoice = await Invoice.create({
      user: req.user.id,
      invoiceNumber: invoiceData.invoiceNumber,
      clientName: invoiceData.client.name,
      total: invoiceData.totals.total,
      currency: invoiceData.currency,
      invoiceData,
      pdf: {
        data: pdfBuffer,
        contentType: 'application/pdf'
      }
    });

    res.status(201).json({
      invoice: {
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        clientName: invoice.clientName,
        total: invoice.total,
        currency: invoice.currency,
        createdAt: invoice.createdAt
      }
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.get('/:id/download', async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, user: req.user.id });

  if (!invoice || !invoice.pdf || !invoice.pdf.data) {
    return res.status(404).json({ message: 'Invoice PDF not found.' });
  }

  const fileName = `${invoice.invoiceNumber || 'invoice'}.pdf`.replace(/[^a-z0-9_.-]/gi, '_');
  res.setHeader('Content-Type', invoice.pdf.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  return res.send(invoice.pdf.data);
});

router.delete('/:id', async (req, res) => {
  const deleted = await Invoice.findOneAndDelete({ _id: req.params.id, user: req.user.id });

  if (!deleted) {
    return res.status(404).json({ message: 'Invoice not found.' });
  }

  return res.json({ ok: true });
});

function normalizeInvoice(body) {
  const items = Array.isArray(body.items) ? body.items : [];
  const cleanItems = items
    .map((item) => ({
      description: String(item.description || '').trim(),
      quantity: Number(item.quantity || 0),
      price: Number(item.price || 0)
    }))
    .filter((item) => item.description && item.quantity > 0 && item.price >= 0);

  if (!body.invoiceNumber) throw new Error('Invoice number is required.');
  if (!body.client?.name) throw new Error('Client name is required.');
  if (!cleanItems.length) throw new Error('At least one invoice item is required.');

  const subtotal = cleanItems.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const taxRate = Number(body.taxRate || 0);
  const discount = Number(body.discount || 0);
  const tax = subtotal * (taxRate / 100);
  const total = Math.max(subtotal + tax - discount, 0);

  return {
    invoiceNumber: String(body.invoiceNumber).trim(),
    issueDate: body.issueDate || new Date().toISOString().slice(0, 10),
    dueDate: body.dueDate || '',
    currency: String(body.currency || 'USD').trim().toUpperCase(),
    sender: {
      name: String(body.sender?.name || '').trim(),
      email: String(body.sender?.email || '').trim(),
      address: String(body.sender?.address || '').trim()
    },
    client: {
      name: String(body.client.name).trim(),
      email: String(body.client?.email || '').trim(),
      address: String(body.client?.address || '').trim()
    },
    items: cleanItems,
    taxRate,
    discount,
    notes: String(body.notes || '').trim(),
    totals: {
      subtotal,
      tax,
      discount,
      total
    }
  };
}

module.exports = router;
