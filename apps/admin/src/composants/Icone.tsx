const TRACES = {
  identites: 'M3 5h18v14H3zM6 16c.6-2 5.4-2 6 0M9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4M15 10h3M15 14h3',
  annonces: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M6 16v2M18 16v2',
  avis: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z',
  marques: 'M4 4h8l8 8-8 8-8-8zM8 8h.01',
  transactions: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6',
  versements: 'M3 7h18v12H3zM3 11h18M7 15h4',
  litiges: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  signalements: 'M5 21V4M5 4h13l-3 4.5 3 4.5H5',
  messages: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  agents:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2 20c0-3.500 3-6 7-6s7 2.500 7 6M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.500c2.400.8 4 2.800 4 5.500',
  parametres:
    'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  cle: 'M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 11h9v4M17 11v3',
  sortie: 'M14 4H5v16h9M10 12h11M18 9l3 3-3 3',
  retour: 'M15 5l-7 7 7 7',
} as const;

export function Icone({ nom }: { nom: keyof typeof TRACES }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}
