import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from './state/useGame.js';
import { useStockfish, whiteWin } from './engine/useStockfish.js';
import { useCamera } from './vision/useCamera.js';
import { useVisionLoop } from './vision/useVisionLoop.js';
import { matchMove } from './vision/matchMove.js';
import DigitalBoard from './components/DigitalBoard.jsx';
import CameraPanel from './components/CameraPanel.jsx';
import EvalBar from './components/EvalBar.jsx';
import MoveStrip from './components/MoveStrip.jsx';
import StatusPill from './components/StatusPill.jsx';
import Toolbar from './components/Toolbar.jsx';
import ScanButton from './components/ScanButton.jsx';
import PromotionDialog from './components/PromotionDialog.jsx';
import StartScreen from './components/StartScreen.jsx';
import DemoCamera, { DEMO_CORNERS, DEMO_ROT, DEMO_W, DEMO_H } from './components/DemoCamera.jsx';

const DEFAULT_CORNERS = [[0.22, 0.14], [0.78, 0.14], [0.86, 0.88], [0.14, 0.88]];
const ALIGN_TEXT = 'Drag the corners onto the board, then press Set start';
const MISREAD = 'Could not read that move. Tap the piece, then where it went.';
const speed = Number(new URLSearchParams(window.location.search).get('speed')) || 1;

function turnText(game) {
  if (game.checkmate) return game.turn === 'w' ? 'Checkmate, Black wins' : 'Checkmate, White wins';
  if (game.draw) return 'Draw';
  return game.turn === 'w' ? 'White to move' : 'Black to move';
}

export default function App() {
  const [screen, setScreen] = useState('start'); // start | align | play
  const [mode, setMode] = useState('camera');     // camera | demo
  const [rot, setRot] = useState(0);
  const [status, setStatus] = useState({ text: ALIGN_TEXT, tone: 'info' });
  const [moving, setMoving] = useState(false);
  const [promo, setPromo] = useState(null);
  const [arrow, setArrow] = useState(null);
  const [demoRunning, setDemoRunning] = useState(false);

  const game = useGame();
  const engine = useStockfish();
  const videoRef = useRef(null);
  const demoRef = useRef(null);
  const camera = useCamera(videoRef);
  const cornersRef = useRef(DEFAULT_CORNERS);
  const rotRef = useRef(0);
  rotRef.current = rot;
  const gameRef = useRef(game);
  gameRef.current = game;
  const promoRef = useRef(promo);
  promoRef.current = promo;
  const scanPressed = useRef(false);

  const sourceSize = useCallback(() => {
    if (mode === 'demo') return { width: DEMO_W, height: DEMO_H };
    const v = videoRef.current;
    return v && v.videoWidth ? { width: v.videoWidth, height: v.videoHeight } : null;
  }, [mode]);

  const getSource = useCallback(() => {
    if (mode === 'demo') return demoRef.current ? { el: demoRef.current, width: DEMO_W, height: DEMO_H } : null;
    const v = videoRef.current;
    return v && v.readyState >= 2 ? { el: v, width: v.videoWidth, height: v.videoHeight } : null;
  }, [mode]);

  const onStill = useCallback((diffs) => {
    const g = gameRef.current;
    const pressed = scanPressed.current;
    scanPressed.current = false;
    if (g.over || promoRef.current) return 'none';
    const res = matchMove(diffs, g.legal);
    if (!res.ok) {
      if (res.reason === 'no-change') {
        if (pressed) setStatus({ text: 'Nothing has moved on the board', tone: 'info' });
        return 'none';
      }
      setStatus({ text: MISREAD, tone: 'warn' });
      return 'fail';
    }
    if (res.needsPromotion) {
      setPromo({ from: res.move.from, to: res.move.to, color: res.move.color, fromCamera: true });
      return 'pending';
    }
    g.play(res.move.from, res.move.to);
    setStatus({ text: `Read: ${res.move.san}`, tone: 'info' });
    return 'commit';
  }, []);

  const vision = useVisionLoop({
    getSource,
    cornersRef,
    rotRef,
    active: screen === 'play',
    onStill,
    onMotion: setMoving,
  });

  // Engine follows the position.
  useEffect(() => {
    setArrow(null);
    if (screen === 'start' || !engine.ready) return;
    if (game.over) engine.stop();
    else engine.analyse(game.fen);
  }, [game.fen, game.over, screen, engine.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Test hook for the end-to-end run.
  useEffect(() => {
    window.__dusk = { played: game.sans, fen: game.fen, screen };
  }, [game.sans, game.fen, screen]);

  const fresh = engine.fen === game.fen;
  const lastPct = useRef(50);
  const pct = useMemo(() => {
    if (game.checkmate) return game.turn === 'w' ? 0 : 100;
    if (game.draw) return 50;
    if (fresh && engine.depth > 0) lastPct.current = whiteWin(engine);
    return lastPct.current;
  }, [game.checkmate, game.draw, game.turn, fresh, engine]);

  const targets = useMemo(() => (
    game.selected
      ? game.legal.filter((m) => m.from === game.selected).map((m) => ({ to: m.to, capture: m.flags.includes('c') || m.flags.includes('e') }))
      : []
  ), [game.selected, game.legal]);

  const checkSquare = useMemo(() => {
    if (!game.inCheck) return null;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const p = game.board[r][f];
      if (p && p.type === 'k' && p.color === game.turn) return 'abcdefgh'[f] + (8 - r);
    }
    return null;
  }, [game.inCheck, game.board, game.turn]);

  const playManual = (from, to) => {
    const m = game.legal.find((x) => x.from === from && x.to === to);
    if (!m) return;
    if (m.flags.includes('p')) {
      setPromo({ from, to, color: m.color, fromCamera: false });
      return;
    }
    game.play(from, to);
    vision.rebaseline();
    setStatus({ text: `Played: ${m.san}`, tone: 'info' });
  };

  const onSquare = (sq) => {
    if (screen !== 'play' || game.over) return;
    if (game.selected && targets.some((t) => t.to === sq)) return playManual(game.selected, sq);
    const r = 8 - Number(sq[1]);
    const p = game.board[r]['abcdefgh'.indexOf(sq[0])];
    game.select(p && p.color === game.turn && sq !== game.selected ? sq : null);
  };

  const pickPromotion = (type) => {
    const m = game.legal.find((x) => x.from === promo.from && x.to === promo.to && x.promotion === type);
    game.play(promo.from, promo.to, type);
    vision.rebaseline();
    setStatus({ text: `${promo.fromCamera ? 'Read' : 'Played'}: ${m ? m.san : ''}`, tone: 'info' });
    setPromo(null);
  };

  const startCamera = () => {
    setMode('camera');
    cornersRef.current = DEFAULT_CORNERS;
    setRot(0);
    setStatus({ text: ALIGN_TEXT, tone: 'info' });
    setScreen('align');
  };
  const startDemo = () => {
    setMode('demo');
    cornersRef.current = DEMO_CORNERS;
    setRot(DEMO_ROT);
    setStatus({ text: ALIGN_TEXT, tone: 'info' });
    setScreen('align');
  };

  // Open the camera once its <video> exists.
  useEffect(() => {
    if (screen !== 'start' && mode === 'camera' && !camera.live && !camera.error) camera.start();
  }, [screen, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const setStart = async () => {
    setStatus({ text: 'Hold still, reading the start position', tone: 'info' });
    const ok = await vision.captureBaseline();
    if (!ok) return;
    game.reset();
    setScreen('play');
    setStatus({ text: 'White to move', tone: 'info' });
    if (mode === 'demo') setDemoRunning(true);
  };

  const scan = () => {
    if (screen === 'align') return setStart();
    scanPressed.current = true;
    vision.scanNow();
  };

  const rotate = () => {
    setRot((r) => (r + 1) % 4);
    if (screen === 'play') vision.rebaseline();
  };
  const undo = () => {
    game.undo();
    vision.rebaseline();
    setStatus({ text: 'Move taken back. Put the piece back on the board', tone: 'info' });
  };
  const newGame = () => {
    game.reset();
    vision.clear();
    setDemoRunning(false);
    setStatus({ text: ALIGN_TEXT, tone: 'info' });
    setScreen('align');
  };

  if (screen === 'start') return <StartScreen onCamera={startCamera} onDemo={startDemo} />;

  let pillText = status.text;
  if (screen === 'play') {
    if (moving) pillText = 'Waiting for your hand to leave';
    else if (status.text === 'White to move' || game.over) pillText = turnText(game);
    else if (status.tone !== 'warn' && /^(Read|Played)/.test(status.text)) pillText = `${status.text} · ${turnText(game)}`;
  }

  const media = mode === 'demo'
    ? <DemoCamera canvasRef={demoRef} running={demoRunning} speed={speed} />
    : <video ref={videoRef} className="cam-media" playsInline muted autoPlay />;

  return (
    <main className={`play ${screen === 'align' ? 'is-align' : ''}`}>
      <EvalBar pct={pct} />
      <MoveStrip sans={game.sans} lines={fresh ? engine.lines : []} arrow={arrow} onPick={setArrow} />
      <div className="board-wrap">
        <DigitalBoard
          board={game.board}
          lastMove={game.lastMove}
          selected={game.selected}
          targets={targets}
          check={checkSquare}
          loose={game.loose}
          arrow={arrow}
          onSquare={onSquare}
        />
      </div>
      <CameraPanel media={media} sourceSize={sourceSize} cornersRef={cornersRef} rot={rot} aligning={screen === 'align'}>
        <StatusPill text={pillText} tone={status.tone} thinking={engine.thinking} depth={fresh ? engine.depth : 0} />
        {screen === 'align' && (
          <p className="cam-tip">Tilt the phone to look down on the board as steeply as you can. A low side angle hides squares behind tall pieces.</p>
        )}
        {mode === 'camera' && camera.error && (
          <div className="cam-error" role="alert">
            <p>{camera.error}</p>
            <div className="cam-error-actions">
              <button type="button" className="btn btn-primary btn-small" onClick={() => camera.start()}>Try again</button>
              <button type="button" className="btn btn-secondary btn-small" onClick={startDemo}>Try demo board</button>
            </div>
          </div>
        )}
        {engine.error && <p className="cam-tip">{engine.error}</p>}
      </CameraPanel>
      <Toolbar
        onRotate={rotate}
        onUndo={undo}
        onFlip={camera.flip}
        onNew={newGame}
        canUndo={screen === 'play' && game.sans.length > 0}
        canFlip={mode === 'camera'}
      />
      <ScanButton label={screen === 'align' ? 'Set start' : 'Scan'} onClick={scan} disabled={mode === 'camera' && !camera.live} />
      {promo && <PromotionDialog color={promo.color} onPick={pickPromotion} onCancel={() => { setPromo(null); vision.rebaseline(); }} />}
    </main>
  );
}
