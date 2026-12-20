# Dusk Board

Live: https://dusk-board-hazel.vercel.app

Follows a real chess game through your phone camera and shows what Stockfish thinks after every move. The board is read with hand-written computer vision (a homography, per-square brightness thumbnails and a legal-move matcher), with no machine learning involved.

## Run it

```
npm install
npm run dev -- --host
```

Open the address Vite prints from a computer, or try **Try demo board** to watch a simulated camera play a short game.

## On your phone

Browsers only open the camera on `https://` pages (or on `localhost`). A LAN address like `http://192.168.1.20:5173` will load, but the camera will be refused. Pick one of these options:

**1. Self-signed HTTPS on your network (quickest)**

```
# PowerShell
$env:HTTPS = "1"; npm run dev -- --host
# macOS / Linux
HTTPS=1 npm run dev -- --host
```

Open the `https://192.168.x.x:5173` address on the phone. It warns about the certificate the first time: tap Advanced, then Proceed (Chrome), or Show details, then Visit this website (Safari). The phone and the computer must be on the same Wi-Fi.

**2. A free deploy with real HTTPS**

```
npm run build
```

Then upload the `dist` folder:

- Netlify: drag `dist` onto https://app.netlify.com/drop
- Vercel: `npx vercel deploy dist` (or import the repo, with build command `npm run build` and output `dist`)

Stockfish is the single-threaded WASM build, so no COOP/COEP headers or SharedArrayBuffer are needed.

## Using it

1. Prop the phone so it looks down on the board as steeply as you can. A low side angle hides squares behind tall pieces.
2. Drag the four corners onto the board's corners. Use **Rotate** until the a1 and h8 tags sit on the right squares.
3. Set up the starting position and press **Set start**.
4. Play. Each move is read once your hand has left the board and the picture has been still for about half a second. **Scan** forces a read at any time.
5. If a move is not read, tap the piece on the digital board, then its square. **Undo** takes back the last move.

## Tests

```
npm test        # Vitest: geometry, descriptors, and matchMove over thousands of random moves
npm run e2e     # Playwright: the demo board end to end, screenshots in e2e/out/
```

## Layout

```
src/
  App.jsx                  screens: start, align, play
  state/useGame.js         chess.js 0.10 game, undo, selection, loose pieces
  vision/geometry.js       Heckbert homography, cellXY(rot)
  vision/describe.js       12x12 samples per square into a 6x6 thumbnail plus mean colour
  vision/matchMove.js      diffs plus legal moves into the best move
  vision/useCamera.js      getUserMedia, flip camera, permission errors
  vision/useVisionLoop.js  about 8 fps loop in refs, stillness check, baseline
  engine/useStockfish.js   worker, UCI, MultiPV 3, depth 14 or 1.5 s
  components/              board, camera panel, bar, strip, controls, demo camera
public/stockfish/          stockfish.js and stockfish.wasm (Stockfish 19 lite, single-threaded)
```

## Third-party

`public/stockfish/` holds the Stockfish 19 lite single-threaded WebAssembly build from the [stockfish](https://www.npmjs.com/package/stockfish) npm package. Stockfish is free software under the GNU GPL v3; its license is in `public/stockfish/COPYING.txt`, and its source is at https://github.com/official-stockfish/Stockfish and https://github.com/nmrugg/stockfish.js.

