BLUEPRINT.scene('sealed-secrets', {
  title: 'Wie Passwörter ins Git dürfen',
  fig: 2,
  sheet: 'SHEET 2 OF 3',
  size: [640, 320],
  parts: [
    { id: 'zone', kind: 'zone', at: [500, 200], size: [220, 190], label: 'CLUSTER' },
    { id: 'pw', kind: 'key', at: [80, 200], label: 'PASSWORT', n: 1, lead: 'n', name: 'Passwort', note: 'liegt nur im Klartext im Terminal, nie im Repo' },
    { id: 'press', kind: 'press', at: [200, 200], label: 'KUBESEAL', n: 2, lead: 'n', name: 'kubeseal', note: 'verschlüsselt mit dem öffentlichen Schlüssel des Clusters, per SSH auf dem Server' },
    { id: 'git', kind: 'book', at: [320, 200], label: 'GIT', n: 3, lead: 'n', name: 'SealedSecret in Git', note: 'nur Geheimtext, den nur dieser eine Cluster lesen kann' },
    { id: 'ctrl', kind: 'gear', at: [440, 200], label: 'CONTROLLER', n: 4, lead: 'n', name: 'sealed-secrets-controller', note: 'hält den privaten Schlüssel und öffnet SealedSecrets' },
    { id: 'secret', kind: 'lock', at: [540, 200], label: 'SECRET', open: 0, n: 5, lead: 'n', name: 'Secret', note: 'normales Kubernetes-Secret, das der Pod als Passwort liest' }
  ],
  lines: [
    { id: 'l1', from: 'pw.e', to: 'press.w', arrow: true },
    { id: 'l2', from: 'press.e', to: 'git.w', arrow: true },
    { id: 'l3', from: 'git.e', to: 'ctrl.w', arrow: true },
    { id: 'l4', from: 'ctrl.e', to: 'secret.w', arrow: true }
  ],
  steps: [
    {
      say: 'Ein Passwort (1) muss in den Cluster, doch im Git darf es niemand lesen.',
      draw: ['pw'],
      note: { at: 'pw.s', text: 'KLARTEXT', dy: 40 }
    },
    {
      say: 'So verschlüsselt kubeseal (2) es mit dem öffentlichen Schlüssel des Clusters.',
      draw: ['press', 'l1'],
      run: [{ on: 'l1', item: 'chip', text: 'geheim', dur: 1 }],
      set: { press: { down: 1 } },
      then: { set: { press: { down: 0 } } }
    },
    {
      say: 'So kann das Ergebnis (3) gefahrlos ins Git, denn nur der Cluster kann es lesen.',
      draw: ['git', 'l2'],
      run: [{ on: 'l2', item: 'chip', text: 'x7Qz…', dur: 1 }],
      note: { at: 'git.s', text: 'GEHEIMTEXT', dy: 40 }
    },
    {
      say: 'ArgoCD bringt die Datei in den Cluster, wo ein Controller (4) den privaten Schlüssel hält.',
      draw: ['zone', 'ctrl', 'l3'],
      run: [{ on: 'l3', item: 'chip', text: 'x7Qz…', dur: 1.2 }]
    },
    {
      say: 'Er entschlüsselt und legt ein normales Secret (5) an, das der Pod lesen kann.',
      draw: ['secret', 'l4'],
      spin: ['ctrl'],
      run: [{ on: 'l4', item: 'chip', text: 'geheim', dur: 1.2 }],
      then: { set: { secret: { open: 1 } }, ok: ['secret'] },
      note: { at: 'secret.s', text: 'KLARTEXT NUR HIER', dy: 40 }
    }
  ]
});
