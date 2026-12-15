// Sílabo extendido AZ-104 para el pipeline de generación con IA.
// Los módulos 201-206 ya tienen contenido escrito a mano (az104.mjs).
// Estas entradas son los módulos "extension" que genera Gemini de forma
// controlada: cada una tiene un `n` determinista para que el seed sea idempotente.
//
// domain: id del dominio (101 identity, 102 storage, 103 compute, 104 network, 105 monitor).

export const OUTLINE = [
  {
    n: 301,
    domain: 101,
    order: 2,
    title: "Acceso condicional, MFA y autoservicio de contraseñas",
    outline_es: [
      "Concepto de Zero Trust y señales del acceso condicional",
      "MFA: métodos, registro y métodos de autenticación",
      "Directivas de acceso condicional: asignaciones y controles",
      "Autoservicio de restablecimiento de contraseña (SSPR)",
      "Identidades externas (B2B) y acceso de invitado",
      "Troubleshooting con registros de inicio de sesión",
    ],
  },
  {
    n: 302,
    domain: 102,
    order: 2,
    title: "Azure Files, Blob Storage y niveles de acceso",
    outline_es: [
      "Azure Files: recurso compartido SMB/NFS y Azure File Sync",
      "Blob Storage: block, append y page blobs",
      "Niveles de acceso: hot, cool, cold, archive",
      "Reglas de ciclo de vida y eliminación temporal",
      "Acceso: SAS, claves y Azure AD con RBAC de datos",
      "Herramientas: Storage Explorer y AzCopy",
    ],
  },
  {
    n: 303,
    domain: 103,
    order: 2,
    title: "App Service, contenedores y escalado de cómputo",
    outline_es: [
      "Planes de App Service y niveles (SKU) de escalado",
      "Despliegue de apps web y ranuras de implementación",
      "Azure Container Instances vs Azure Container Apps vs AKS",
      "Escalado horizontal con Virtual Machine Scale Sets",
      "Azure Functions y planes de hospedaje",
      "Configuración de aplicaciones y secretos",
    ],
  },
  {
    n: 304,
    domain: 104,
    order: 2,
    title: "DNS, VNet Peering y conectividad privada",
    outline_es: [
      "VNet Peering: local, global y transitividad conceptual",
      "DNS en Azure: zonas públicas y privadas",
      "Private Endpoint y Private Link",
      "Service Endpoints frente a Private Endpoints",
      "Enrutamiento: rutas del sistema y rutas definidas por el usuario",
      "Hybrid connectivity: VPN Gateway y ExpressRoute a alto nivel",
    ],
  },
  {
    n: 305,
    domain: 105,
    order: 2,
    title: "Azure Monitor, alertas, Backup y Site Recovery",
    outline_es: [
      "Azure Monitor: métricas, registros y Log Analytics",
      "Consultas KQL esenciales y reglas de alerta",
      "Application Insights y disponibilidad",
      "Azure Backup: almacenes, directivas y retención",
      "Azure Site Recovery: RPO/RTO y failover",
      "Network Watcher y diagnóstico de conectividad",
    ],
  },
];

/** Rangos de IDs para no colisionar con el contenido sembrado a mano. */
export const ID_RANGES = {
  moduleBase: 300, // n del módulo
  blockBase: 40000, // bloque inicial generado
  questionBase: 400, // pregunta inicial generada
};
