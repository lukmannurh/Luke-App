import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/?utm_source=pwa',
    name: 'Luke App',
    short_name: 'Luke',
    description: 'Community giveaway rooms. Pick a number, wait for the draw.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f5f0dc',
    theme_color: '#f5f0dc',
    scope: '/',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
    shortcuts: [
      { name: 'Rooms', url: '/rooms', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Chat', url: '/chat', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
    ],
  }
}
