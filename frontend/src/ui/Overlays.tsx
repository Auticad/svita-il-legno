export function DeadCard() {
  return (
    <div id="dead" className="ui">
      <div className="card">
        <h3>Da qui il livello sembra senza uscita</h3>
        <p id="deadP">Posso riportarti all'ultimo punto da cui si poteva ancora risolvere.</p>
        <div className="row">
          <button className="cta" id="btnRewind" disabled>Calcolo…</button>
          <button className="cta alt" id="btnKeep">Continua</button>
        </div>
      </div>
    </div>
  );
}

export function Menu() {
  return (
    <div id="menu" className="ov show">
      <div className="card2">
        <h1>Svita il Legno</h1>
        <div className="sub">Sposta le viti nei fori liberi, nell'ordine giusto: fai cadere tutte le assi.</div>
        <button className="cta" id="btnPlay" style={{ width: '100%', fontSize: 18, padding: 13 }}>Gioca</button>
        <div id="levels" />
        <div className="menuBtns"><button className="cta alt" id="btnResetProg">Azzera progressi</button></div>
      </div>
    </div>
  );
}

export function WinCard() {
  return (
    <div id="win" className="ov">
      <div className="card2">
        <h1 id="winTitle">Ben fatto!</h1>
        <div className="winStars" id="winStars" aria-label="Stelle ottenute">★★★</div>
        <div className="stars" id="winStarsSub" />
        <div className="big" id="winMoves">0</div>
        <div className="stars" id="winSub">mosse</div>
        <div className="row">
          <button className="cta" id="btnNext">Avanti</button>
          <button className="cta alt" id="btnAgain">Ripeti</button>
          <button className="cta alt" id="btnToMenu">Livelli</button>
        </div>
      </div>
    </div>
  );
}
