import { useEffect, useRef } from 'react';
import { GameController } from './game/controller';
import { Hud } from './ui/Hud';
import { BottomBar } from './ui/BottomBar';
import { Menu, WinCard, DeadCard } from './ui/Overlays';

declare global {
  interface Window { __sp?: ReturnType<GameController['debug']> }
}

/** La struttura dell'interfaccia e' resa da React; il GameController pilota canvas e testi in modo imperativo. */
export function App() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current) return;
    const game = new GameController(root.current);
    window.__sp = game.debug();
    return () => { game.destroy(); delete window.__sp; };
  }, []);

  return (
    <div id="app" ref={root}>
      <canvas id="cv" />
      <Hud />
      <div id="tip" className="ui"><div id="tipT" /></div>
      <DeadCard />
      <div id="toast" className="ui"><div id="toastT" /></div>
      <BottomBar />
      <Menu />
      <WinCard />
    </div>
  );
}
