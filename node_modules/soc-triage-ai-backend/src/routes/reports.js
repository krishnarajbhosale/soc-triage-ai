import express from 'express';
import PDFDocument from 'pdfkit';
import Alert from '../models/Alert.js';

const router = express.Router();

/**
 * Compute summary aggregations shared by both report endpoints.
 */
async function buildSummary() {
  const groupCount = (field) =>
    Alert.aggregate([{ $group: { _id: `$${field}`, count: { $sum: 1 } } }]);

  const [total, byClassification, bySeverity, topSources] = await Promise.all([
    Alert.countDocuments(),
    groupCount('triage.classification'),
    groupCount('severity'),
    Alert.aggregate([
      { $match: { source_ip: { $ne: null } } },
      { $group: { _id: '$source_ip', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
  ]);

  const toMap = (arr) =>
    arr.reduce((acc, { _id, count }) => {
      acc[_id ?? 'Unknown'] = count;
      return acc;
    }, {});

  return {
    total,
    byClassification: toMap(byClassification),
    bySeverity: toMap(bySeverity),
    topSources: topSources.map((s) => ({ source_ip: s._id, count: s.count })),
  };
}

/**
 * GET /api/reports/summary
 * JSON summary: total, byClassification, bySeverity, topSources
 */
router.get('/summary', async (req, res) => {
  try {
    const summary = await buildSummary();
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/reports/pdf
 * Generate and stream a PDF report with summary stats and an alert list.
 */
router.get('/pdf', async (req, res) => {
  try {
    const summary = await buildSummary();
    const alerts = await Alert.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const doc = new PDFDocument({ size: 'A4', margin: 50 });

    const filename = `soc-triage-report-${new Date().toISOString().slice(0, 10)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    doc.pipe(res);

    // Title
    doc
      .fontSize(20)
      .fillColor('#0f172a')
      .text('SOC Triage AI — Incident Report', { align: 'center' });
    doc
      .moveDown(0.3)
      .fontSize(10)
      .fillColor('#64748b')
      .text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });

    doc.moveDown(1);

    // Summary section
    doc.fontSize(14).fillColor('#0f172a').text('Summary');
    doc.moveDown(0.3);
    doc.fontSize(11).fillColor('#334155').text(`Total alerts: ${summary.total}`);

    const writeMap = (heading, map) => {
      doc.moveDown(0.5);
      doc.fontSize(12).fillColor('#0f172a').text(heading);
      doc.fontSize(10).fillColor('#334155');
      const entries = Object.entries(map);
      if (entries.length === 0) {
        doc.text('  (none)');
      } else {
        for (const [key, value] of entries) {
          doc.text(`  • ${key}: ${value}`);
        }
      }
    };

    writeMap('By Severity', summary.bySeverity);
    writeMap('By Classification', summary.byClassification);

    doc.moveDown(0.5);
    doc.fontSize(12).fillColor('#0f172a').text('Top Source IPs');
    doc.fontSize(10).fillColor('#334155');
    if (summary.topSources.length === 0) {
      doc.text('  (none)');
    } else {
      for (const s of summary.topSources) {
        doc.text(`  • ${s.source_ip}: ${s.count}`);
      }
    }

    // Alert list section
    doc.moveDown(1);
    doc.fontSize(14).fillColor('#0f172a').text('Recent Alerts');
    doc.moveDown(0.5);

    if (alerts.length === 0) {
      doc.fontSize(10).fillColor('#334155').text('No alerts found.');
    } else {
      alerts.forEach((a, i) => {
        // Page break safety
        if (doc.y > 720) doc.addPage();

        doc
          .fontSize(11)
          .fillColor('#0f172a')
          .text(`${i + 1}. ${a.title || 'Untitled alert'}`);
        doc
          .fontSize(9)
          .fillColor('#475569')
          .text(
            `Severity: ${a.severity || 'N/A'} (${a.severity_score ?? '-'})  |  ` +
              `Status: ${a.status || 'N/A'}  |  ` +
              `Classification: ${a.triage?.classification || 'N/A'}`
          );
        doc
          .fillColor('#64748b')
          .text(
            `Source: ${a.source_ip || 'N/A'} → ${a.destination_ip || 'N/A'}  |  ` +
              `Host: ${a.hostname || 'N/A'}  |  Rule: ${a.rule_id || 'N/A'}`
          );
        if (a.triage?.summary) {
          doc.fillColor('#334155').text(`Summary: ${a.triage.summary}`);
        }
        doc.moveDown(0.6);
      });
    }

    doc.end();
  } catch (err) {
    // If headers are already sent, the stream has started; just destroy it.
    if (res.headersSent) {
      res.end();
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

export default router;
