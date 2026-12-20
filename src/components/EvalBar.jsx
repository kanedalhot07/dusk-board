// White's share of the 60/40 balance. White fills from the bottom in
// landscape and from the left in portrait; the purple edge is the divider.
export default function EvalBar({ pct }) {
  const w = Math.max(0, Math.min(100, pct));
  const white = Math.round(w);
  return (
    <div className="eval" style={{ '--w': w / 100 }} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={white} aria-label="White's winning chance">
      <div className="eval-white" />
      <span className="eval-label eval-label-black">{100 - white}%</span>
      <span className="eval-label eval-label-white">{white}%</span>
    </div>
  );
}
