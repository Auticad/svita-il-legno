export function BottomBar() {
  return (
    <div id="bar" className="ui">
      <div className="in">
        <button className="bb" id="bRestart">
          <span className="ic"><svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 0 7.5 5.3l-2.2.9A5.7 5.7 0 1 1 12 6.3V9l5-4-5-4z" fill="#ffd24a" stroke="#a86c08" strokeWidth=".8" /></svg></span>
          Riavvia
        </button>
        <button className="bb" id="bHole">
          <span className="ic"><svg viewBox="0 0 24 24"><circle cx="5" cy="18" r="2.6" fill="#0d2347" /><circle cx="19" cy="6" r="2.6" fill="#0d2347" /><path d="M5 18c0-6 6-3 7-7s3-5 7-5" stroke="#0d2347" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="3 3" /><path d="M16 4l3.5 2-2 3.5" stroke="#0d2347" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          Strada
        </button>
        <button className="bb dis" id="bHint">
          <span className="ic">
            <svg viewBox="0 0 24 24"><path d="M12 2.5a6.7 6.7 0 0 0-3.9 12.2V17h7.8v-2.3A6.7 6.7 0 0 0 12 2.5zM9.3 19h5.4v1.8a1.2 1.2 0 0 1-1.2 1.2h-3a1.2 1.2 0 0 1-1.2-1.2z" fill="#ffd24a" stroke="#a86c08" strokeWidth=".8" /></svg>
            <span className="lockov" id="lockIc"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2.2" fill="#dfe6ef" stroke="#37506f" strokeWidth="1.2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="#dfe6ef" strokeWidth="2.4" fill="none" strokeLinecap="round" /></svg></span>
            <span className="pips" id="pips"><i /><i /><i /></span>
          </span>
          Aiuto
        </button>
        <button className="bb" id="bUndo">
          <span className="ic"><svg viewBox="0 0 24 24"><path d="M9 7 4 12l5 5v-3.2c4.6-.4 7.3 1 9.3 4.2.4-5.6-2.7-9.3-9.3-9.6z" fill="#ffd24a" stroke="#a86c08" strokeWidth=".8" strokeLinejoin="round" /></svg></span>
          Indietro
        </button>
      </div>
    </div>
  );
}
