/** Utilidades puras de direccionamiento IPv4 / CIDR para el simulador de red. */

export interface Cidr {
  /** Dirección IP como entero sin signo. */
  ip: number;
  /** Longitud del prefijo (0–32). */
  prefix: number;
  /** Primera dirección del rango. */
  base: number;
  /** Última dirección del rango. */
  broadcast: number;
  /** Número de direcciones del rango. */
  size: number;
}

/** Convierte "10.0.0.1" en entero sin signo; null si no es IPv4 válida. */
export function ipToInt(ip: string): number | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v < 0 || v > 255) return null;
    n = ((n << 8) | v) >>> 0;
  }
  return n;
}

/** Convierte un entero sin signo en "a.b.c.d". */
export function intToIp(n: number): string {
  return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
}

/** Parsea "10.0.0.0/16"; null si es inválido. */
export function parseCidr(input: string): Cidr | null {
  const m = input.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/);
  if (!m) return null;
  const ip = ipToInt(m[1]);
  const prefix = Number(m[2]);
  if (ip === null || prefix < 0 || prefix > 32) return null;

  // Con prefijo 0 la máscara es 0; con 32 el desplazamiento sería 32 (inválido en JS).
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const base = (ip & mask) >>> 0;
  const size = 2 ** (32 - prefix);
  const broadcast = (base + size - 1) >>> 0;
  return { ip, prefix, base, broadcast, size };
}

/** ¿El rango `outer` contiene por completo a `inner`? */
export function containsCidr(outer: Cidr, inner: Cidr): boolean {
  return outer.base <= inner.base && inner.broadcast <= outer.broadcast;
}

/** ¿Se solapan dos rangos? */
export function overlaps(a: Cidr, b: Cidr): boolean {
  return a.base <= b.broadcast && b.base <= a.broadcast;
}

/** ¿La IP está dentro del rango? */
export function ipInCidr(ip: number, cidr: Cidr): boolean {
  return cidr.base <= ip && ip <= cidr.broadcast;
}
