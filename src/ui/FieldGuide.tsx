import record from '@/content/arrival.json';
import { persistGame, useGame } from '@/game/store';
import { runtime } from '@/game/runtime';
import Modal from './Modal';
import LazyControls from './LazyControls';
import styles from './Experience.module.css';
import { BUILD_STAMP, DEPLOYMENT_URL } from './buildInfo';
export default function FieldGuide({ onClose }: { onClose: () => void }) {
  const discovered = useGame(s => s.discovered), blaster = useGame(s => s.shooter);
  return <Modal title="Field guide" onClose={onClose}>
    <p className={styles.eyebrow}>MERIDIAN · EARTH · 2113</p>
    <p>A fictional modern hillside city, eighty years after the catastrophe of 2033. Ash has hidden the sun ever since, and the floodwater is poison. A flooded boulevard divides what is left of the district: gutted stumps, burned shells and bare steel on both banks. Beyond the ridges the drowned city runs on into the haze, and you can fly all of it.</p>
    <h3>Your route</h3>
    {blaster && <p>Optional canal run. Take down a drone, then fly through the amber gate at the broken viaduct below 10 m. Climb to 70 m, turn toward the tower and look down to land on the marked square. Your time starts at takeoff or when you down the drone in flight. Pause to leave or replay. Your best time lasts until you reload.</p>}
    <ol><li>Arrival terrace: your starting point, 20 metres above the water.</li><li>Flooded boulevard: fly forward and descend to skim the water.</li><li>Broken viaduct: pass through the opening in the elevated road.</li><li>Upper skyline: rise to the tall tower on your right and find a flat roof.</li></ol>
    <img className={styles.districtMap} src="/district-map.svg" width="450" height="336" alt="District map: 1 arrival terrace, 2 flooded boulevard, 3 viaduct opening, 4 tower roof. The line follows the exterior route; shaded footprints mark building interiors." />
    <p>The suit explores the exteriors of the ruins. Amber clearance markers mean slow down and steer around; a survey frame and faint grids mark the edge of the survey area. The suit eases to a stop before the edge, and the edge hold turns: hold your thumb near the screen side (or move the cursor to a side, or use the arrow keys) to turn. Hands-off, it also turns itself toward open air. The ceiling is 105 metres. Ruined interiors are outside this expedition.</p>
    <h3>Move naturally</h3>
    <p>Cursor is the default desktop control. {blaster
      ? 'Right-click the open scene to take off and cruise. Right-click again to brake and hover. Drag with the right button to look around.'
      : 'Click the open scene to take off and cruise. Click again to brake and hover. While hovering, drag to look around.'} Move the pointer to steer during cruise and scroll to change speed. To land, aim at a nearby flat surface and select Land.</p>
    <LazyControls name="control-guide" />
    <p>Prefer keys? Choose “One finger + keyboard” in Flight settings or <a href="/?trackpad=simple">try it here</a>. It captures the pointer, slides to look and flies with WASD.</p>
    <p>Touch screens, one thumb (the default): hold anywhere in the open scene to lift and cruise. Slide to steer: left and right turn, up and down climb and dive, and dragging farther goes faster. Hold near an edge to keep turning. Let go to hover. A second thumb turns the pair into left to move and right to look. Tap a drone to blast it; a tap on empty ground does nothing. Turn the phone sideways for the most room.</p>
    <p>Two thumbs is the option under Touch controls in Flight settings: the left thumb puts down a joystick where it lands (push to move, farther for speed, straight up to boost, double-tap to cruise), the right thumb drags to look, and Rise, Descend, Fire and Aim buttons sit within reach. Flight stays level there unless you turn on “Fly where I look”. Look speed, left-handed layout, control size and opacity are under the same heading. During play the page does not scroll or zoom, and switching away pauses the game. A back swipe asks before leaving, and your progress is saved. Pause first to pinch zoom, or zoom and select text here in the Field guide.</p>
    <p>Compare Free cursor and Captured steering in Flight settings. Captured steering hides the pointer so you can turn continuously. Click to brake and release it before using the interface. Escape pauses, and the on-screen controls also work without a keyboard. Return to the arrival terrace to compare the same route. Expressive hero poses can be switched off independently.</p>
    <p>Flow trackpad preview: click the scene to lift into hover. Slide one finger to look freely, whether still or moving. Stroke forward with two fingers to build speed; stroke backward to slow all the way to hover. Press once to brake; releasing never restarts flight. Two-finger click releases your pointer for Land and other controls, and Escape pauses. Click the scene again to look, then make a fresh forward stroke to glide. Fine movement, scroll direction and a skippable introduction are in Flight settings.</p>
    <p><a href="/?trackpad=flow">Try Flow</a> · <a href="/?trackpad=free">Compare classic free cursor</a> · <a href="/?trackpad=captured">Compare classic captured steering</a></p>
    <p>Keyboard: W/A/S/D move, arrow keys look, R/F rise and descend, Space lifts or lands, Shift toggles Surge.{blaster ? ' With the blaster on and the free cursor, Space (or W in the air) starts a cruise, Space stops it, and Space lands when a surface is in reach.' : ''} For captured mouse look, choose “Mouse + keyboard” in Flight settings, then click the world. Escape pauses. E opens the terminal when nearby.</p>
    <p>For single-tap movement, enable “Show tap controls”{blaster ? ' under More controls' : ''} in Flight settings. Each directional tap makes a short movement; Stop immediately holds your position. Separate buttons turn your view.</p>
    <h3>Suit blaster</h3>
    <p>Rogue security drones still patrol the district. Aiming (Q) slows you to a precise hover-strafe; firing never changes your speed or your turning. Mouse: once the mouse is captured, hold the left button to fire and the right button to aim. In Cursor mode, point at a drone and left-click to fire. Hold the button for a burst while hovering or cruising. Hold C to fire and Q to aim at any time. Touch, one thumb: tap a drone to blast it (three shots). Two thumbs: hold Fire and drag the same thumb to aim, tap Aim to switch precise aim on or off, and with the auto-fire assist on the suit also fires when the crosshair rests on a drone. Tap controls: Fire and Aim toggles; Fire stops after 3 seconds, and Stop halts movement only. The weapon overheats after long bursts and cools by itself. Aim and tap controls are under More controls in Flight settings. Blaster sound starts off. You can turn the sound on or the blaster off in Flight settings.</p>
    <p className={styles.muted}>Fiction: the drones and the suit blaster are invented for this study.</p>
    <h3>Explore through text</h3>
    <p>Current location: {runtime.location}. You can read the same terminal record here without navigating the 3D scene.</p>
    <button className={styles.secondary} onClick={() => { useGame.setState({ discovered: true }); persistGame(); }}>
      {discovered ? 'Record recovered' : 'Recover municipal record'}</button>
    {discovered && <article><p className={styles.eyebrow}>{record.kind}</p><h3>{record.title}</h3><p>{record.body}</p><p className={styles.muted}>{record.note}</p></article>}
    <h3>Playtest this build</h3>
    <p>Scan with a phone to open the deployed game there. The build stamp identifies this exact code; Flight settings downloads measurements carrying the same stamp.</p>
    <img className={styles.qrHandoff} src="/qr-deployment.svg" width="150" height="150" alt={`QR code that opens ${DEPLOYMENT_URL}`} />
    <p className={styles.muted}>Build {BUILD_STAMP} · <a href={DEPLOYMENT_URL}>{DEPLOYMENT_URL}</a></p>
  </Modal>;
}
