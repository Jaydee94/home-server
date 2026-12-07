BLUEPRINT.scene('gitops', {
  title: 'Von der Änderung zum laufenden Dienst',
  fig: 3,
  sheet: 'SHEET 3 OF 3',
  size: [800, 400],
  parts: [
    { id: 'zone', kind: 'zone', at: [640, 200], size: [240, 320], label: 'CLUSTER · K3S' },
    { id: 'laptop', kind: 'screen', at: [80, 200], label: 'LAPTOP', n: 1, lead: 'nw', name: 'Änderung', note: 'eine Datei unter argocd/apps/ auf einem Branch' },
    { id: 'repo', kind: 'book', at: [220, 200], label: 'GITHUB', n: 2, lead: 'ne', name: 'Repository', note: 'Pull Request, Branch main als einzige Wahrheit' },
    { id: 'ci', kind: 'gear', at: [220, 80], label: 'CI', labelAt: 'w', n: 3, lead: 'n', name: 'CI-Prüfung', note: 'yamllint, helm lint und kubeconform, Trivy meldet nur' },
    { id: 'lamp', kind: 'lamp', at: [340, 80], on: 0, label: 'GRÜN?', n: 4, lead: 'n', name: 'Merge-Schranke', note: 'gemerged wird nur bei grüner CI' },
    { id: 'argo', kind: 'box', at: [400, 200], size: [96, 56], label: 'ARGOCD', n: 5, lead: 'nw', name: 'ArgoCD', note: 'schaut alle ~3 Minuten auf main, ein ApplicationSet macht aus jedem Ordner eine App' },
    { id: 'clock', kind: 'clock', at: [400, 320], label: 'ALLE ~3 MIN' },
    { id: 'junc', kind: 'dot', at: [480, 200] },
    { id: 'app1', kind: 'box', at: [640, 120], size: [100, 50], label: 'JELLYFIN' },
    { id: 'app2', kind: 'box', at: [640, 200], size: [100, 50], label: 'GOTIFY' },
    { id: 'app3', kind: 'box', at: [640, 280], size: [100, 50], label: 'NEUE APP' }
  ],
  lines: [
    { id: 'l1', from: 'laptop.e', to: 'repo.w', arrow: true },
    { id: 'l2', from: 'repo.n', to: 'ci.s', arrow: true },
    { id: 'l3', from: 'ci.e', to: 'lamp.w', arrow: true },
    { id: 'l4', from: 'repo.e', to: 'argo.w', arrow: true },
    { id: 'wclock', from: 'clock.n', to: 'argo.s', kind: 'wire' },
    { id: 'l5', from: 'argo.e', to: 'junc', arrow: true },
    { id: 'l6a', from: 'junc', to: 'app1.w', via: [[540, 200], [540, 120]], arrow: true },
    { id: 'l6b', from: 'junc', to: 'app2.w', arrow: true },
    { id: 'l6c', from: 'junc', to: 'app3.w', via: [[540, 200], [540, 280]], arrow: true }
  ],
  steps: [
    {
      say: 'Du änderst eine Datei in argocd/apps/ (1), doch ein Tippfehler darf nicht direkt auf den Server.',
      draw: ['laptop'],
      note: { at: 'laptop.s', text: 'NEUE APP', dy: 14 }
    },
    {
      say: 'So geht sie als Pull Request zu GitHub (2), nicht direkt auf main.',
      draw: ['repo', 'l1'],
      run: [{ on: 'l1', item: 'chip', text: 'PR #751', dur: 1 }]
    },
    {
      say: 'Die CI (3) prüft jeden Pull Request mit yamllint, helm lint und kubeconform.',
      draw: ['ci', 'l2'],
      spin: ['ci'],
      run: [{ on: 'l2', item: 'chip', text: 'PR #751', dur: 1 }]
    },
    {
      say: 'Erst wenn alles grün ist (4), darf der Pull Request nach main.',
      draw: ['lamp', 'l3'],
      run: [{ on: 'l3', item: 'ball', dur: 1 }],
      then: { set: { lamp: { on: 1 } }, ok: ['lamp'], glow: ['repo'] }
    },
    {
      say: 'Der Server weiß davon noch nichts, also schaut ArgoCD (5) regelmäßig auf main nach.',
      draw: ['argo', 'l4', 'clock', 'wclock'],
      spin: ['clock'],
      run: [
        { on: 'l4', back: true, item: 'chip', text: 'NEU?', dur: 0.9 },
        { on: 'l4', item: 'chip', text: 'JA, #751', dur: 0.9 }
      ],
      note: { at: 'clock.e', text: '~3 MIN', dx: 8, dy: 4, anchor: 'start' }
    },
    {
      say: 'Jeder Ordner unter argocd/apps/ wird zu einer eigenen App im Cluster.',
      view: ['argo', 'zone'],
      draw: ['l5', 'junc', 'zone', 'l6a', 'app1', 'l6b', 'app2'],
      run: [
        { on: 'l5', item: 'chip', text: 'SYNC', dur: 0.8 },
        { on: 'l6a', item: 'chip', text: 'SYNC', dur: 0.8 },
        { on: 'l6b', item: 'chip', text: 'SYNC', dur: 0.8, with: true }
      ]
    },
    {
      say: 'Die neue App bekommt ihren eigenen Namespace, benannt wie ihr Ordner.',
      draw: ['l6c', 'app3'],
      run: [{ on: 'l6c', item: 'chip', text: 'SYNC', dur: 1 }],
      ok: ['app3'],
      note: { at: 'app3.s', text: 'NAMESPACE = ORDNER', dy: 22 }
    },
    {
      say: 'Wer von Hand etwas ändert, wird zurückgesetzt: ArgoCD gleicht ständig mit Git ab.',
      fail: ['app2'],
      note: { at: 'app2.e', text: 'VON HAND', dx: 8, dy: 4, anchor: 'start' },
      run: [{ on: 'l6b', item: 'chip', text: 'SYNC', dur: 1, at: 1 }],
      then: { ok: ['app2'] }
    },
    {
      say: 'Git ist die einzige Wahrheit: Pull Request, grüne CI, Merge, und ArgoCD erledigt den Rest.',
      view: 'all',
      note: { at: [240, 340], text: 'MERGE → ~3 MIN → LIVE' }
    }
  ]
});
