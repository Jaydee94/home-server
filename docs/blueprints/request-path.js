BLUEPRINT.scene('request-path', {
  title: 'Wie jellyfin.homeserver ankommt',
  fig: 1,
  sheet: 'SHEET 1 OF 3',
  size: [640, 320],
  parts: [
    { id: 'browser', kind: 'screen', at: [100, 200], label: 'BROWSER', n: 1, lead: 'sw', name: 'Browser', note: 'Laptop oder Handy im Heimnetz' },
    { id: 'pihole', kind: 'box', at: [220, 80], size: [96, 44], label: 'PI-HOLE', n: 2, lead: 'n', name: 'Pi-hole', note: 'DNS-Server auf 192.168.178.2, kennt jeden Namen auf .homeserver' },
    { id: 'traefik', kind: 'gate', at: [340, 200], label: 'TRAEFIK', open: 0, n: 3, lead: 'ne', name: 'Traefik', note: 'Eingang des Servers auf Port 80 und 443, sortiert nach Hostnamen' },
    { id: 'jellyfin', kind: 'box', at: [540, 200], size: [96, 56], label: 'JELLYFIN', n: 4, lead: 'ne', name: 'Jellyfin', note: 'die App hinter dem Namen, eine von vielen im Cluster' },
    { id: 'lock', kind: 'lock', at: [340, 100], label: 'HOMESERVER-CA', labelAt: 'e', n: 5, lead: 'n', name: 'Zertifikat', note: 'ein Zertifikat der eigenen CA für alle Hostnamen, gültig bis 2036' }
  ],
  lines: [
    { id: 'dns', from: 'browser.n', to: 'pihole.w', bend: 'vh', arrow: true, label: 'DNS', labelPos: 0.75 },
    { id: 'web1', from: 'browser.e', to: 'traefik.w', arrow: true, label: 'HTTP', labelPos: 0.5 },
    { id: 'web2', from: 'traefik.e', to: 'jellyfin.w', arrow: true },
    { id: 'cert', from: 'lock.s', to: 'traefik.n', kind: 'wire' }
  ],
  steps: [
    {
      say: 'Du tippst jellyfin.homeserver in den Browser (1), doch wo wohnt dieser Name?',
      draw: ['browser'],
      note: { at: 'browser.n', text: 'jellyfin.homeserver', dy: -6 }
    },
    {
      say: 'So fragt der Browser den DNS-Server (2) im Heimnetz.',
      draw: ['pihole', 'dns'],
      run: [{ on: 'dns', item: 'chip', text: 'WO IST ES?', dur: 1 }]
    },
    {
      say: 'Pi-hole antwortet für jeden Namen auf .homeserver mit der Adresse des Servers.',
      run: [{ on: 'dns', back: true, item: 'chip', text: '.127', dur: 1 }],
      note: { at: 'pihole.s', text: '192.168.178.127', dy: 14 }
    },
    {
      say: 'Die Anfrage landet bei Traefik (3), doch hinter dieser Adresse laufen viele Dienste.',
      draw: ['web1', 'traefik'],
      run: [{ on: 'web1', item: 'chip', text: 'GET /', dur: 1 }],
      fail: ['traefik']
    },
    {
      say: 'So liest Traefik den Namen und schickt die Anfrage an Jellyfin (4), noch unverschlüsselt.',
      draw: ['jellyfin', 'web2'],
      set: { traefik: { open: 1 } },
      run: [{ on: 'web2', item: 'chip', text: 'GET /', dur: 1, at: 0.6 }]
    },
    {
      say: 'So bekommt Traefik ein Zertifikat der eigenen CA (5), und HTTPS zeigt keine Warnung mehr.',
      draw: ['lock', 'cert'],
      ok: ['lock'],
      note: [
        { at: 'lock.e', text: 'BIS 2036', dy: 16, anchor: 'start', dx: 8 },
        { at: 'jellyfin.s', text: 'EINE IP · VIELE NAMEN', dy: 26 }
      ]
    }
  ]
});
