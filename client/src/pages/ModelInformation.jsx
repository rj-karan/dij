import { Cpu, Film, FlaskConical } from 'lucide-react';
import reports from '../data/checkpoint-evaluation.json';

const percent = value => (value * 100).toFixed(2) + '%';
const splits = [
  ['train', 'Training'], ['validation', 'Validation'],
  ['calibration', 'Calibration'], ['test', 'Held-out test'],
];
const sourceLabels = {
  'fake/sd-3.5-face': 'SD 3.5 Face',
  'fake/stylegan2': 'StyleGAN2',
  'real/so-fake-set': 'Real photos',
  'fake/sora': 'Sora',
  'real/msvd': 'MSVD real clips',
};

function metricsFor(test) {
  const positives = Object.entries(test.by_source)
    .filter(([source]) => source.startsWith('fake/'))
    .reduce((total, [, row]) => total + row.count, 0);
  const truePositive = Math.round(positives * (1 - test.false_negative_rate_at_50));
  const falsePositive = Math.round((test.count - positives) * test.false_positive_rate_at_50);
  const precision = truePositive / (truePositive + falsePositive);
  const recall = truePositive / positives;
  return [
    ['Accuracy', percent(test.accuracy_at_50)],
    ['Precision', percent(precision)],
    ['Recall', percent(recall)],
    ['F1 score', percent(2 * precision * recall / (precision + recall))],
    ['ROC-AUC', test.roc_auc.toFixed(3)],
  ];
}

export default function ModelInformation() {
  return <>
    <section className="card benchmark-intro">
      <div className="section-heading">
        <h2><FlaskConical size={19} /> Training run</h2>
        <a className="text-button" href="https://github.com/rj-karan/dij/releases/tag/colab-checkpoints-v1">Checkpoints and original reports</a>
      </div>
      <p>We trained the classifier heads for up to 3 epochs on a free NVIDIA T4 in Colab. The backbone weights were frozen. Validation selected the checkpoint, calibration set the score mapping, and the held-out set measured final performance.</p>
      <p className="mu">These figures describe the published checkpoints. The app can also run with different weights or a sampled-frame video fallback.</p>
    </section>

    <div className="dashboard-grid model-grid">
      {Object.entries(reports).map(([media, report]) => {
        const Icon = media === 'image' ? Cpu : Film;
        return <section className="card model-card" key={media} aria-labelledby={`model-${media}`}>
          <span className="stat-icon blue"><Icon size={20} /></span>
          <h2 id={`model-${media}`}>{media === 'image' ? 'Image Detection Model' : 'Video Detection Model'}</h2>
          <a href={`https://huggingface.co/${report.base_model}`}>{report.name}</a>
          <p>{media === 'image' ? 'Scores the uploaded image as a whole.' : 'Scores short clips sampled across the video and combines their logits into one score.'}</p>
          <p className="mu"><a href={`https://huggingface.co/datasets/${report.repo}/tree/${report.revision}`}>{report.dataset}</a> · selected epoch {report.best_epoch} of 3</p>
          <dl className="model-facts">
            {splits.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{report.split_sizes[key]}</dd></div>)}
          </dl>
        </section>;
      })}
    </div>

    <section className="card evaluation-card" aria-labelledby="evaluation-heading">
      <h2 id="evaluation-heading">Held-out evaluation</h2>
      <p className="mu">Accuracy, precision, recall, and F1 use a 50% cutoff with AI-generated media as the positive class. The interactive verdict uses a separate inconclusive range.</p>
      <div className="dashboard-grid evaluation-grid">
        {Object.entries(reports).map(([media, report]) => <section key={media}>
          <h3>{report.name} · {report.held_out_test.count} test samples</h3>
          <dl className="metric-tiles">
            {metricsFor(report.held_out_test).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <div className="table-wrap">
            <table aria-label={`${report.name} results by source`}>
              <thead><tr><th scope="col">Test source</th><th scope="col" className="numeric">Samples</th><th scope="col" className="numeric">Accuracy</th></tr></thead>
              <tbody>{Object.entries(report.held_out_test.by_source).map(([source, row]) => (
                <tr key={source}><td>{sourceLabels[source] ?? source}</td><td className="numeric">{row.count}</td><td className="numeric">{percent(row.accuracy_at_50)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>)}
      </div>
      <p className="mu evaluation-note">These results describe the listed test sets. The starting image model already had 1.000 validation AUROC, so the gain from image fine-tuning remains unmeasured.</p>
    </section>
  </>;
}
