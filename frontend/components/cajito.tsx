import Image from "next/image";

// Cabeza de Cajito (logo). La solapa se asoma desde detrás de la caja y sube
// un poco cuando el padre con `group` recibe hover.
export function CajitoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="435 40 1180 1180" className={className} aria-hidden="true">
      <path
        fill="#FF6B35"
        d="M696 480V373L1203 49C1230 37 1252 52 1268 79L1336 180C1362 218 1352 236 1274 295L1152 373V480Z"
        className="transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:group-hover:-translate-y-[60px]"
      />
      <rect x="540" y="374" width="970" height="836" rx="160" className="fill-primary" />
      <rect x="556" y="529" width="964" height="309" rx="154" fill="#18181B" />
      <rect x="721" y="630" width="225" height="90" rx="45" fill="#FFFFFF" />
      <rect x="1105" y="630" width="225" height="90" rx="45" fill="#FFFFFF" />
    </svg>
  );
}

// Cuerpo completo para estados vacíos y 404. El fondo claro en modo oscuro
// evita que los brazos (casi negros) se pierdan.
export function CajitoFigure() {
  return (
    <div className="mx-auto w-fit rounded-full p-4 dark:bg-zinc-100">
      <Image src="/cajito.svg" alt="" width={128} height={128} unoptimized />
    </div>
  );
}
