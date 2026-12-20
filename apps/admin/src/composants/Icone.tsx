const TRACES = {
  identites: 'M3 5h18v14H3zM6 16c.6-2 5.4-2 6 0M9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4M15 10h3M15 14h3',
  annonces: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M6 16v2M18 16v2',
  marques: 'M4 4h8l8 8-8 8-8-8zM8 8h.01',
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
