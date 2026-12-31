# Voice Chess

## Run on Android Chrome
The mic and engine need HTTPS or localhost. Opening index.html as a file will not work.
- Upload the unzipped folder to a static host (GitHub Pages, Netlify, Cloudflare Pages) and open its HTTPS link, or
- In Termux, inside the folder: `python -m http.server 8000`, then open http://localhost:8000

Tap **Start mic** once and allow the microphone.

## Testing report
Run in Node: `node tests.js` passed (parser with a hand-made move list: piece moves, capture, both castles, ambiguity, illegal move, some mishearings, promotion, yes, undo). The Stockfish files loaded and returned a move from the start position.

**Not tested:** anything in a browser or on a phone, including mic restart, self-hearing prevention, speech output, engine replies in the app, checkmate, undo on the board and full games.

Check on your phone: play several turns hands-free; make an illegal and an ambiguous move; promote; undo; switch apps and return; reach checkmate.

## Known limitations
- chess.js 0.10.3 loads from cdnjs (it could not be downloaded here). To self-host, save chess.min.js here and edit the script tag.
- Speech recognition may need internet. Chrome may beep at every mic restart.
- Chrome controls the silence timeout; it is not adjustable.
- The mic is off while the engine thinks or the computer speaks.
- Modules are sections of script.js using direct calls, not an event bus.
- Difficulty levels are not Elo ratings.
- Stockfish.js is GPLv3; keep its notice if you share the app.
