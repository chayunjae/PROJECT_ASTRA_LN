import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import '@fontsource/barlow-condensed/latin-900.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './ui/base.css'
import './ui/menus.css'
import './ui/panels.css'
import './ui/field.css'
import './ui/hud.css'
import './ui/radio.css'
import './ui/portrait.css'
import './ui/touch.css'
import { Radio } from './ui/radio.tsx'
import { Game } from './platform/controller.ts'
import { Title, ChooseSurvivor, Stages } from './ui/menus.tsx'
import { Hud } from './ui/hud.tsx'
import { Pause, Instructions, Settings, Credits, Files, Restart, Loading, ErrorView, GameOver } from './ui/dialogs.tsx'
import { Construction, Conversation, DistrictMap, Inventory, Level } from './ui/field.tsx'

const canvas = document.querySelector<HTMLCanvasElement>('#world')!
const game = new Game(canvas)
const root = createRoot(document.getElementById('ui')!)
const panels = {
  save:Files, load:Files, instructions:Instructions, settings:Settings, credits:Credits,
  signals:Radio, pause:Pause, restart:Restart, inventory:Inventory, map:DistrictMap, build:Construction, dialog:Conversation, level:Level,
}

function App() {
  useSyncExternalStore(game.subscribe,game.snapshot)
  const screen = game.screen
  const Panel = game.panel && panels[game.panel]
  return <div className={'screen '+screen} data-touch={game.touch} data-screen={screen} data-panel={game.panel ?? 'none'}>
    <div className="screen-body" inert={!!Panel}>
      {screen==='title' && <Title game={game}/>}
      {screen==='select' && <ChooseSurvivor game={game}/>}
      {screen==='stages' && <Stages game={game}/>}
      {screen==='loading' && <Loading/>}
      {screen==='play' && <Hud game={game}/>}
      {screen==='over' && <GameOver game={game}/>}
      {screen==='error' && <ErrorView game={game}/>}
    </div>
    {Panel && <Panel key={game.panel} game={game}/>}
    {game.message && (!game.touch || Panel || screen!=='play') && <div role="status" className="toast">{game.message}</div>}
  </div>
}
root.render(<App/>)

if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) {
  Object.assign(window,{ afterline: game })
}
if (import.meta.hot) import.meta.hot.dispose(()=>{game.dispose();root.unmount()})
