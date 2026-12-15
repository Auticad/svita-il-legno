export function Hud() {
  return (
    <div id="hud" className="ui">
      <div><div className="pill"><b id="moves">0</b><small>Mosse</small></div></div>
      <div id="titleBox"><h2 id="title">Livello 1</h2><span id="tier">Facile</span></div>
      <div id="hudR">
        <button className="sq" id="btnSound" aria-label="Suoni" />
        <button className="sq" id="btnMenu" aria-label="Menu">
          <svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></svg>
        </button>
      </div>
    </div>
  );
}
