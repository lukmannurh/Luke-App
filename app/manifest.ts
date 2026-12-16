import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/?utm_source=pwa',
    name: 'Giveaway App',
    short_name: 'Giveaway',
    description: 'Fair, transparent giveaways for your community.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#000000',
    icons: [
      { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
    screenshots: [
      {
        src: '/Luke.png',
        sizes: '600x600',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Luke App Mobile Interface'
      },
      {
        src: '/Luke.png',
        sizes: '600x600',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Luke App Desktop Interface'
      }
    ]
  }
}
