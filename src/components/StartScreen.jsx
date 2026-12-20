import { squareToQuad, apply } from '../vision/geometry.js';

// The app's own gesture as the picture: a board seen at an angle, outlined,
// with the four handles you drag and the last move in purple.
const QUAD = [[70, 34], [262, 46], [300, 196], [30, 182]];
const H = squareToQuad(QUAD);
const pt = (c, r) => apply(H, c / 8, r / 8).map((n) => n.toFixed(1)).join(',');
const cell = (c, r) => [pt(c, r), pt(c + 1, r), pt(c + 1, r + 1), pt(c, r + 1)].join(' ');

function Sketch() {
  const lines = [];
  for (let k = 1; k < 8; k++) {
    lines.push(<line key={'v' + k} x1={pt(k, 0).split(',')[0]} y1={pt(k, 0).split(',')[1]} x2={pt(k, 8).split(',')[0]} y2={pt(k, 8).split(',')[1]} />);
    lines.push(<line key={'h' + k} x1={pt(0, k).split(',')[0]} y1={pt(0, k).split(',')[1]} x2={pt(8, k).split(',')[0]} y2={pt(8, k).split(',')[1]} />);
  }
  const darks = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) darks.push(<polygon key={r * 8 + c} points={cell(c, r)} />);
  return (
    <svg className="start-sketch" viewBox="0 0 330 230" aria-hidden="true">
      <g className="sketch-dark">{darks}</g>
      <polygon className="sketch-last" points={cell(4, 6)} />
      <polygon className="sketch-last" points={cell(4, 4)} />
      <g className="sketch-grid">{lines}</g>
      <polygon className="sketch-outline" points={QUAD.map((p) => p.join(',')).join(' ')} />
      {QUAD.map(([x, y], i) => (
        <g key={i} className="sketch-handle">
          <circle cx={x} cy={y} r="9" />
          <circle cx={x} cy={y} r="2" className="sketch-handle-dot" />
        </g>
      ))}
    </svg>
  );
}

export default function StartScreen({ onCamera, onDemo }) {
  return (
    <main className="start">
      <Sketch />
      <h1 className="start-title">Dusk<br />Board</h1>
      <p className="start-lede">Follows a real game through your phone camera and shows what Stockfish thinks after every move</p>
      <ol className="steps">
        <li><span className="step-n">1</span>Drag the four corners onto your board</li>
        <li><span className="step-n">2</span>Press Set start with every piece in place</li>
        <li><span className="step-n">3</span>Play. Each move is read once your hand leaves the board</li>
      </ol>
      <div className="start-actions">
        <button type="button" className="btn btn-primary" onClick={onCamera}>Start camera</button>
        <button type="button" className="btn btn-secondary" onClick={onDemo}>Try demo board</button>
      </div>
    </main>
  );
}
