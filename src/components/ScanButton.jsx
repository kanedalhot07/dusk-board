export default function ScanButton({ label, onClick, disabled }) {
  return (
    <button type="button" className="scan" onClick={onClick} disabled={disabled} aria-label={label}>
      <span className="scan-core">{label}</span>
    </button>
  );
}
