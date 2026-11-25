import { InteractiveLesson, Interaction } from '../services/interactiveApi';

interface ExportLecturePdfOptions {
  lesson: InteractiveLesson;
  interactions: Interaction[];
  studentName?: string;
}

export const exportLecturePdf = ({
  lesson,
  interactions = [],
  studentName
}: ExportLecturePdfOptions) => {
  const formatTime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to generate and download the Lecture PDF Notes.');
    return;
  }

  const currentDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  const quizzes = interactions.filter(i => i.type === 'quiz');

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${lesson.title} - Lecture Study Notes</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #1e293b;
      background-color: #ffffff;
      line-height: 1.5;
      padding: 32px;
    }
    .header {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 20px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      background: #f1f5f9;
      color: #475569;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 8px;
    }
    .title {
      font-size: 22px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 6px;
    }
    .meta {
      font-size: 12px;
      color: #64748b;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 28px;
    }
    .summary-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 16px;
    }
    .summary-val {
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
    }
    .summary-lbl {
      font-size: 11px;
      color: #64748b;
      font-weight: 600;
    }
    .section-title {
      font-size: 14px;
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 8px;
      margin: 24px 0 16px 0;
    }
    .item-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 12px;
      page-break-inside: avoid;
    }
    .item-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 11px;
      font-weight: 700;
      color: #2563eb;
    }
    .item-q {
      font-size: 13px;
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 10px;
    }
    .option-list {
      list-style: none;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-bottom: 8px;
    }
    .option-item {
      font-size: 11px;
      padding: 6px 10px;
      border-radius: 6px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      color: #334155;
    }
    .option-correct {
      background: #ecfdf5;
      border-color: #a7f3d0;
      color: #065f46;
      font-weight: 700;
    }
    .explanation {
      font-size: 11px;
      color: #64748b;
      background: #f1f5f9;
      padding: 8px 12px;
      border-radius: 6px;
      margin-top: 6px;
      font-style: italic;
    }
    @media print {
      body { padding: 12px; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <span class="badge">Campus Active Learning Notes</span>
      <h1 class="title">${lesson.title}</h1>
      <p class="meta">Course: ${lesson.course_title || 'Course'} &bull; Duration: ${Math.round((lesson.duration_seconds || 0) / 60)} mins &bull; Generated on: ${currentDate}</p>
    </div>
    <button class="no-print" onclick="window.print()" style="padding: 8px 16px; background: #2563eb; color: white; border: none; border-radius: 8px; font-weight: 700; cursor: pointer;">Print / Save as PDF</button>
  </div>

  <div class="summary-grid">
    <div class="summary-card">
      <div class="summary-val">${quizzes.length}</div>
      <div class="summary-lbl">Checkpoint Questions in Pool</div>
    </div>
    <div class="summary-card">
      <div class="summary-val">${lesson.questions_per_student || 5}</div>
      <div class="summary-lbl">Delivered Per Student</div>
    </div>
    <div class="summary-card">
      <div class="summary-val">${lesson.randomize_pool ? 'Randomized' : 'Fixed'}</div>
      <div class="summary-lbl">Delivery Mode</div>
    </div>
  </div>

  <h2 class="section-title">Timeline Checkpoint Questions</h2>
  ${quizzes.map((q, idx) => {
    const cfg = q.config_json || {};
    const options = cfg.options || [];
    const correctIdx = cfg.correct_option_idx ?? 0;
    return `
      <div class="item-card">
        <div class="item-header">
          <span>Checkpoint #${idx + 1} (Slot ${q.checkpoint_slot || 1})</span>
          <span>Timeline: ${formatTime(q.timestamp_ms)}</span>
        </div>
        <div class="item-q">${cfg.question || q.title || 'Checkpoint Question'}</div>
        <div class="option-list">
          ${options.map((opt: string, optIdx: number) => `
            <div class="option-item ${optIdx === correctIdx ? 'option-correct' : ''}">
              <strong>${String.fromCharCode(65 + optIdx)}.</strong> ${opt} ${optIdx === correctIdx ? '&#10003;' : ''}
            </div>
          `).join('')}
        </div>
        ${cfg.explanation ? `<div class="explanation"><strong>Explanation:</strong> ${cfg.explanation}</div>` : ''}
      </div>
    `;
  }).join('')}

</body>
</html>
  `;

  printWindow.document.write(htmlContent);
  printWindow.document.close();
};
