/**
 * Modelo de recursos y motor de validación del "Portal de Azure emulado"
 * (MVP: dominio de Redes virtuales — AZ-104).
 */
import { containsCidr, overlaps, parseCidr } from "@/lib/lab/cidr";

export type Region = "eastus" | "westus2" | "brazilsouth" | "westeurope";

export const REGIONS: { value: Region; label: string }[] = [
  { value: "eastus", label: "East US" },
  { value: "westus2", label: "West US 2" },
  { value: "brazilsouth", label: "Brazil South" },
  { value: "westeurope", label: "West Europe" },
];

export type RuleDirection = "Inbound" | "Outbound";
export type RuleAccess = "Allow" | "Deny";
export type RuleProtocol = "Tcp" | "Udp" | "Any";

export interface NsgRule {
  id: string;
  name: string;
  priority: number;
  direction: RuleDirection;
  access: RuleAccess;
  protocol: RuleProtocol;
  destPort: string;
  source: string;
  destination: string;
}

export interface Nsg {
  id: string;
  rgId: string;
  name: string;
  region: Region;
  rules: NsgRule[];
}

export interface Subnet {
  id: string;
  name: string;
  prefix: string;
  nsgId: string | null;
}

export interface VNet {
  id: string;
  rgId: string;
  name: string;
  region: Region;
  addressSpace: string;
  subnets: Subnet[];
}

export interface ResourceGroup {
  id: string;
  name: string;
  region: Region;
}

export interface LabState {
  resourceGroups: ResourceGroup[];
  vnets: VNet[];
  nsgs: Nsg[];
}

export const EMPTY_STATE: LabState = { resourceGroups: [], vnets: [], nsgs: [] };

/* ============================ Validación ============================ */

export interface Check {
  id: string;
  label_es: string;
  hint_es: string;
  test: (s: LabState) => boolean;
}

export interface Exercise {
  id: string;
  title_es: string;
  context_es: string;
  objectives_es: string[];
  checks: Check[];
}

export interface CheckResult {
  id: string;
  label_es: string;
  hint_es: string;
  passed: boolean;
}

export interface ValidationResult {
  results: CheckResult[];
  passed: number;
  total: number;
  score: number;
  complete: boolean;
}

const allSubnets = (s: LabState): Subnet[] => s.vnets.flatMap((v) => v.subnets);

const cidrEq = (a: string, b: string): boolean => {
  const x = parseCidr(a);
  const y = parseCidr(b);
  return !!x && !!y && x.base === y.base && x.prefix === y.prefix;
};

const hasSubnetPrefix = (s: LabState, prefix: string): boolean =>
  allSubnets(s).some((sub) => cidrEq(sub.prefix, prefix));

const subnetsWithinTheirVnet = (s: LabState): boolean =>
  s.vnets.every((v) => {
    const space = parseCidr(v.addressSpace);
    if (!space) return false;
    return v.subnets.every((sub) => {
      const c = parseCidr(sub.prefix);
      return !!c && containsCidr(space, c);
    });
  });

const noOverlappingSubnets = (s: LabState): boolean => {
  const list = allSubnets(s)
    .map((sub) => parseCidr(sub.prefix))
    .filter((c): c is NonNullable<typeof c> => !!c);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (overlaps(list[i], list[j])) return false;
    }
  }
  return true;
};

/** ¿El valor de puerto coincide con el objetivo 22? (acepta "*", "22", "0-100"). */
const portMatches = (value: string, target: number): boolean => {
  const v = value.trim();
  if (v === "" || v === "*") return true;
  return v.split(",").some((piece) => {
    const p = piece.trim();
    if (p === "*") return true;
    const range = p.match(/^(\d+)-(\d+)$/);
    if (range) return target >= Number(range[1]) && target <= Number(range[2]);
    return /^\d+$/.test(p) && Number(p) === target;
  });
};

const sourceIsInternet = (value: string): boolean => {
  const v = value.trim().toLowerCase();
  return (
    v === "" ||
    v === "*" ||
    v === "any" ||
    v === "internet" ||
    v === "0.0.0.0/0" ||
    v === "0.0.0.0"
  );
};

const nsgAllowsRule = (
  s: LabState,
  predicate: (r: NsgRule) => boolean,
): boolean => s.nsgs.some((n) => n.rules.some(predicate));

const DENY_SSH = (r: NsgRule): boolean =>
  r.direction === "Inbound" &&
  r.access === "Deny" &&
  (r.protocol === "Tcp" || r.protocol === "Any") &&
  portMatches(r.destPort, 22) &&
  sourceIsInternet(r.source);

export const EXERCISES: Exercise[] = [
  {
    id: "net-base",
    title_es: "1 · Diseña la red base",
    context_es:
      "El equipo de la tienda en línea necesita su primera red en Azure. Crea el contenedor lógico de recursos y una Virtual Network con dos subredes separadas para front-end y base de datos, respetando el direccionamiento corporativo.",
    objectives_es: [
      "Crear un Resource Group.",
      "Crear una Virtual Network con espacio de direcciones 10.0.0.0/16.",
      "Crear la subred 10.0.0.0/24 (front-end) y 10.0.1.0/24 (base de datos).",
      "Las subredes deben quedar dentro del espacio de la VNet y sin solaparse.",
    ],
    checks: [
      {
        id: "rg",
        label_es: "Resource Group creado",
        hint_es: "Crea al menos un Resource Group desde la barra de herramientas.",
        test: (s) => s.resourceGroups.length > 0,
      },
      {
        id: "vnet16",
        label_es: "VNet con espacio 10.0.0.0/16",
        hint_es: "Crea una Virtual Network cuyo address space sea exactamente 10.0.0.0/16.",
        test: (s) => s.vnets.some((v) => cidrEq(v.addressSpace, "10.0.0.0/16")),
      },
      {
        id: "sub24a",
        label_es: "Subred 10.0.0.0/24",
        hint_es: "Agrega una subred con prefijo 10.0.0.0/24.",
        test: (s) => hasSubnetPrefix(s, "10.0.0.0/24"),
      },
      {
        id: "sub24b",
        label_es: "Subred 10.0.1.0/24",
        hint_es: "Agrega una subred con prefijo 10.0.1.0/24.",
        test: (s) => hasSubnetPrefix(s, "10.0.1.0/24"),
      },
      {
        id: "inside",
        label_es: "Subredes dentro del espacio de la VNet",
        hint_es: "Cada subred debe estar contenida en el address space de su VNet.",
        test: subnetsWithinTheirVnet,
      },
      {
        id: "nooverlap",
        label_es: "Subredes sin solapamiento",
        hint_es: "Dos subredes no pueden compartir direcciones.",
        test: noOverlappingSubnets,
      },
    ],
  },
  {
    id: "net-nsg",
    title_es: "2 · Bloquea SSH desde Internet",
    context_es:
      "Auditoría de seguridad: el puerto 22 (SSH) no debe ser accesible desde Internet en la subred del front-end. Crea un Network Security Group con una regla que lo deniegue y asócialo a esa subred. (Puedes partir del diseño anterior.)",
    objectives_es: [
      "Crear un Network Security Group (NSG).",
      "Agregar una regla Inbound / Deny para TCP en el puerto 22 desde Internet.",
      "Asociar el NSG a la subred 10.0.0.0/24.",
    ],
    checks: [
      {
        id: "nsg",
        label_es: "NSG creado",
        hint_es: "Crea un Network Security Group desde la barra de herramientas.",
        test: (s) => s.nsgs.length > 0,
      },
      {
        id: "deny-ssh",
        label_es: "Regla Inbound Deny TCP/22 desde Internet",
        hint_es: "La regla debe ser Inbound, acción Deny, protocolo Tcp y puerto destino 22 con origen Internet (*).",
        test: (s) => nsgAllowsRule(s, DENY_SSH),
      },
      {
        id: "assoc",
        label_es: "NSG asociado a la subred 10.0.0.0/24",
        hint_es: "En el lienzo, selecciona el NSG en la subred con prefijo 10.0.0.0/24.",
        test: (s) =>
          s.vnets.some((v) =>
            v.subnets.some((sub) => cidrEq(sub.prefix, "10.0.0.0/24") && !!sub.nsgId),
          ),
      },
    ],
  },
  {
    id: "net-gateway",
    title_es: "3 · Prepara la subred de gateway",
    context_es:
      "Vas a conectar esta VNet con la red on-premises mediante una VPN. Azure exige una subred dedicada para el gateway, con un nombre y un tamaño concretos.",
    objectives_es: [
      "Crear la subred llamada exactamente 'GatewaySubnet'.",
      "Usar un prefijo /27 o mayor (p. ej. /27, /28).",
      "Mantener al menos 3 subredes sin solapamiento.",
    ],
    checks: [
      {
        id: "gw",
        label_es: "Existe la subred 'GatewaySubnet'",
        hint_es: "El nombre debe ser exactamente 'GatewaySubnet' (distingue mayúsculas).",
        test: (s) => allSubnets(s).some((sub) => sub.name === "GatewaySubnet"),
      },
      {
        id: "gwsize",
        label_es: "GatewaySubnet con prefijo /27 o mayor",
        hint_es: "Azure exige /27 como mínimo (es decir, prefijo numérico ≤ 27).",
        test: (s) =>
          allSubnets(s).some((sub) => {
            if (sub.name !== "GatewaySubnet") return false;
            const c = parseCidr(sub.prefix);
            return !!c && c.prefix <= 27;
          }),
      },
      {
        id: "three",
        label_es: "Al menos 3 subredes",
        hint_es: "La VNet debe contener 3 subredes o más.",
        test: (s) => allSubnets(s).length >= 3,
      },
      {
        id: "inside",
        label_es: "Subredes dentro del espacio de la VNet",
        hint_es: "Cada subred debe estar contenida en el address space de su VNet.",
        test: subnetsWithinTheirVnet,
      },
      {
        id: "nooverlap",
        label_es: "Subredes sin solapamiento",
        hint_es: "Dos subredes no pueden compartir direcciones.",
        test: noOverlappingSubnets,
      },
    ],
  },
];

/** Ejecuta todas las comprobaciones del ejercicio y devuelve el resultado. */
export function validate(state: LabState, exercise: Exercise): ValidationResult {
  const results: CheckResult[] = exercise.checks.map((c) => ({
    id: c.id,
    label_es: c.label_es,
    hint_es: c.hint_es,
    passed: c.test(state),
  }));
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  return {
    results,
    passed,
    total,
    score: total ? passed / total : 0,
    complete: passed === total,
  };
}
