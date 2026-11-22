import record from '@/content/arrival.json';
import { nearestTerminal } from '@/game/navigation';
import { persistGame, useGame } from '@/game/store';
import { runtime } from '@/game/runtime';
import Modal from './Modal';
import styles from './Experience.module.css';
import { BUILD_STAMP, DEPLOYMENT_URL } from './buildInfo';

export default function FieldGuide({ onClose }: { onClose: () => void }) {
  const discovered = useGame(s => s.discovered), active = nearestTerminal(runtime.position)?.record ?? record;
  return <Modal title="Field guide" onClose={onClose}>
    <p className={styles.eyebrow}>MOUNT HERMON AT DAWN · INSPIRED BY 1 ENOCH</p>
    <p>Mount Hermon at dawn, inspired by the Book of the Watchers (1 Enoch 6–21). In the days of Jared, two hundred Watchers descended on this summit and swore their oath here (1 Enoch 6:6). First light is on the snow, the stars are still fading overhead, and the plain lies in mist far below. You fly as a winged archangel over the summit against the host of the fallen Watchers. The tablets quote 1 Enoch word for word; the summit terraces, the fight and the flight are game fiction.</p>
    <h3>Controls</h3>
    <p><strong>Desktop:</strong> Move the mouse or trackpad to look 360° (if unlocked, drag or use Arrow keys). <code>W A S D</code> walks on stone or flies where you look. <code>Space</code> takes off and climbs; <code>C</code> descends and lands smoothly on flat stone; hold <code>Shift</code> to surge; <code>B</code> brakes to hover. <code>Left-click</code> or <code>F</code> strikes and chains; hold <code>Right-click</code> or <code>V</code> to raise the shield; <code>1</code> rebukes; <code>E</code> reads a nearby tablet; <code>Esc</code> pauses and releases the cursor.</p>
    <p><strong>Touch:</strong> Left thumb moves and flies, right thumb rotates the 360° camera. Use the thumb cluster for <strong>Strike</strong>, hold <strong>Guard</strong>, <strong>Climb / Take off</strong>, and <strong>Descend / Land</strong>. During play scroll and pinch-zoom are locked; pause first to zoom or select text here.</p>
    <h3>Your battle</h3>
    <p>Take wing and cast down eight of the Watchers’ host. Three cuts cast a Watcher down: an opening cross cut, a rising cut, and a casting blow that binds it. Look toward another Watcher and strike again to chain. When a Watcher gathers white light, hold the shield (<code>Right-click</code> or <code>V</code>) to block the dart, or dodge out of its path. Wardens announce their attacks — blocking or dodging opens them to a counter.</p>
    <h3>Sources and fiction</h3>
    <p>The setting follows the Book of the Watchers (1 Enoch 6–21). The fight is game fiction drawing on Jude 9 (“May the Lord rebuke you!”), Genesis 3:24 (flaming sword), 1 Enoch 10:4, 10:11–12 (binding the Watchers), and Ephesians 6:16 (shield of faith). Regional relief uses <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> (SRTM data courtesy of the U.S. Geological Survey).</p>
    <h3>The Cloven Arch</h3>
    <p>In <a href="/crossing">The Cloven Arch</a>, two fictional shepherds carry a warning down the mountain while a Watcher moves to cut them off. You can also <a href="/crossing/account">follow the chapter through text and read its source</a>.</p>
    <h3>Explore through text</h3>
    <p>Current location: {runtime.location}. You can read the tablet record here without navigating the 3D scene.</p>
    <button className={styles.secondary} onClick={() => { useGame.setState({ discovered: true }); persistGame(); }}>
      {discovered ? 'Record recovered' : 'Recover tablet record'}
    </button>
    {discovered && <article><p className={styles.eyebrow}>{active.kind}</p><h3>{active.title}</h3><p>{active.body}</p><p className={styles.muted}>{active.note}</p></article>}
    <h3>Build</h3>
    <img className={styles.qrHandoff} src="/qr-deployment.svg" width="150" height="150" alt={`QR code that opens ${DEPLOYMENT_URL}`} />
    <p className={styles.muted}>Build {BUILD_STAMP} · <a href={DEPLOYMENT_URL}>{DEPLOYMENT_URL}</a></p>
  </Modal>;
}
