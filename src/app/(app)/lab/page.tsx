import { AzurePortal } from "@/components/lab/azure-portal";

export default function LabPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">Laboratorio: Portal de Azure emulado</h1>
        <p className="muted text-sm">
          Practica el diseño de redes virtuales como en el portal real: crea recursos,
          configura NSG y valida tu arquitectura contra los objetivos del ejercicio.
        </p>
      </div>
      <AzurePortal />
    </div>
  );
}
