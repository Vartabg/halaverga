import type { MetadataRoute } from 'next';
// Installed from Safari's Share › Add to Home Screen, the game opens full screen in either orientation.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Halaverga — Mount Hermon at Dawn', short_name: 'Halaverga',
    description: 'Mount Hermon at dawn in the days of Jared. An aerial battle against the fallen Watchers.',
    start_url: '/', display: 'standalone', orientation: 'any',
    background_color: '#14111d', theme_color: '#14111d',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
