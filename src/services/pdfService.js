const PDFDocument = require('pdfkit');

function buildInvoicePdf(invoice) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawInvoice(doc, invoice);
    doc.end();
  });
}

function drawInvoice(doc, invoice) {
  const money = (value) => `${invoice.currency} ${Number(value).toFixed(2)}`;

  doc
    .fontSize(28)
    .fillColor('#111827')
    .text('INVOICE', 48, 48)
    .fontSize(11)
    .fillColor('#6b7280')
    .text(`# ${invoice.invoiceNumber}`, 48, 84);

  doc
    .fontSize(10)
    .fillColor('#374151')
    .text(`Issue date: ${invoice.issueDate}`, 380, 54, { align: 'right' })
    .text(`Due date: ${invoice.dueDate || 'On receipt'}`, 380, 70, { align: 'right' });

  drawParty(doc, 'From', invoice.sender, 48, 132);
  drawParty(doc, 'Bill To', invoice.client, 330, 132);

  const tableTop = 256;
  doc
    .roundedRect(48, tableTop, 500, 28, 4)
    .fill('#111827')
    .fillColor('#ffffff')
    .fontSize(10)
    .text('Description', 60, tableTop + 9)
    .text('Qty', 330, tableTop + 9, { width: 45, align: 'right' })
    .text('Price', 385, tableTop + 9, { width: 70, align: 'right' })
    .text('Amount', 465, tableTop + 9, { width: 70, align: 'right' });

  let y = tableTop + 42;
  invoice.items.forEach((item, index) => {
    const amount = item.quantity * item.price;
    if (index % 2 === 0) {
      doc.rect(48, y - 8, 500, 28).fill('#f9fafb');
    }

    doc
      .fillColor('#111827')
      .fontSize(10)
      .text(item.description, 60, y, { width: 240 })
      .text(item.quantity.toString(), 330, y, { width: 45, align: 'right' })
      .text(money(item.price), 385, y, { width: 70, align: 'right' })
      .text(money(amount), 465, y, { width: 70, align: 'right' });

    y += 32;
  });

  y += 20;
  drawTotalLine(doc, 'Subtotal', money(invoice.totals.subtotal), y);
  drawTotalLine(doc, `Tax (${invoice.taxRate}%)`, money(invoice.totals.tax), y + 22);
  drawTotalLine(doc, 'Discount', `- ${money(invoice.totals.discount)}`, y + 44);

  doc
    .moveTo(350, y + 72)
    .lineTo(548, y + 72)
    .strokeColor('#e5e7eb')
    .stroke()
    .fillColor('#111827')
    .fontSize(14)
    .text('Total', 350, y + 86, { width: 80 })
    .text(money(invoice.totals.total), 430, y + 86, { width: 118, align: 'right' });

  if (invoice.notes) {
    doc
      .fontSize(10)
      .fillColor('#6b7280')
      .text('Notes', 48, y + 130)
      .fillColor('#374151')
      .text(invoice.notes, 48, y + 148, { width: 500 });
  }
}

function drawParty(doc, title, party, x, y) {
  doc
    .fontSize(10)
    .fillColor('#6b7280')
    .text(title, x, y)
    .fontSize(13)
    .fillColor('#111827')
    .text(party.name || '-', x, y + 18, { width: 220 })
    .fontSize(10)
    .fillColor('#4b5563')
    .text(party.email || '', x, y + 40, { width: 220 })
    .text(party.address || '', x, y + 56, { width: 220 });
}

function drawTotalLine(doc, label, value, y) {
  doc
    .fontSize(10)
    .fillColor('#4b5563')
    .text(label, 350, y, { width: 80 })
    .text(value, 430, y, { width: 118, align: 'right' });
}

module.exports = { buildInvoicePdf };
