export default function Toolbar({ onRotate, onUndo, onFlip, onNew, canUndo, canFlip }) {
  return (
    <div className="toolbar">
      <button type="button" className="tool" onClick={onRotate}>Rotate</button>
      <button type="button" className="tool" onClick={onUndo} disabled={!canUndo}>Undo</button>
      <button type="button" className="tool" onClick={onFlip} disabled={!canFlip}>Flip cam</button>
      <button type="button" className="tool" onClick={onNew}>New game</button>
    </div>
  );
}
